import Papa from "papaparse";
import { db } from "@/lib/db";
import { ingestRow, type ColumnMap } from "@/lib/outbound/contactIngest";
import { normalizeToE164 } from "@/lib/outbound/phone";
import type { ContactList } from "@prisma/client";

export type ListIngestResult = { list: ContactList; created: number; skipped: number };

/** Parses a raw CSV file's text into headers + row objects, for Manage's
 *  column-map step to build on — separate from lib/csv.ts's parseLeadsCsv,
 *  which is hard-coded to Lead's own fields rather than Outbound Suite's
 *  configurable column map. */
export function parseCsvRows(csvText: string): { headers: string[]; rows: Record<string, string>[] } {
  const parsed = Papa.parse<Record<string, string>>(csvText, {
    header: true,
    skipEmptyLines: true,
  });
  return { headers: parsed.meta.fields ?? [], rows: parsed.data };
}

/** Creates a CSV-sourced ContactList and its Contacts in one shot. Every
 *  contact's sheetRowHash stays null (see Contact's own doc comment) —
 *  a list is a one-time snapshot, nothing ever re-syncs it. */
export async function createListFromCsv(
  agentId: string,
  name: string,
  csvText: string,
  columnMap: ColumnMap,
): Promise<ListIngestResult> {
  const { rows } = parseCsvRows(csvText);

  return db.$transaction(async (tx) => {
    const list = await tx.contactList.create({
      data: { agentId, name, sourceType: "CSV" },
    });

    let created = 0;
    let skipped = 0;
    for (const row of rows) {
      const result = ingestRow(row, columnMap);
      if (!result.ok) {
        skipped++;
        continue;
      }
      const { contact } = result;
      await tx.contact.create({
        data: {
          agentId,
          listId: list.id,
          firstName: contact.firstName,
          lastName: contact.lastName,
          dob: contact.dob,
          age: contact.age,
          state: contact.state,
          city: contact.city,
          zip: contact.zip,
          address: contact.address,
          email: contact.email,
          productInterest: contact.productInterest,
          coverageAmount: contact.coverageAmount,
          beneficiary: contact.beneficiary,
          leadSource: contact.leadSource,
          leadDate: contact.leadDate,
          consent: contact.consent,
          extra: contact.extra,
          phones: {
            create: contact.phones.map((p) => ({
              phoneE164: p.phoneE164,
              priority: p.priority,
            })),
          },
        },
      });
      created++;
    }
    return { list, created, skipped };
  });
}

/** Pulls a set of the agent's own existing CRM Leads into a new Contact
 *  list, bridging each new Contact back to its source Lead via leadId.
 *  Lead has exactly one phone field (unlike the sheet/CSV's up-to-three),
 *  so every contact here gets a single priority-1 ContactPhone; a Lead
 *  whose phone doesn't normalize to a valid US E.164 number is skipped,
 *  same as any other source. Lead carries no consent field of its own
 *  (see lib/outbound/consent.ts's caller — consent is checked at send
 *  time, not import time), so these contacts' `consent` starts null. */
export async function createListFromExistingLeads(
  agentId: string,
  name: string,
  leadIds: string[],
): Promise<ListIngestResult> {
  const leads = await db.lead.findMany({
    where: { id: { in: leadIds } },
    select: {
      id: true,
      firstName: true,
      lastName: true,
      phone: true,
      dateOfBirth: true,
      age: true,
      state: true,
      city: true,
      zip: true,
      address: true,
      email: true,
      coverageAmountRequested: true,
      beneficiary: true,
    },
  });

  return db.$transaction(async (tx) => {
    const list = await tx.contactList.create({
      data: { agentId, name, sourceType: "EXISTING_CRM" },
    });

    let created = 0;
    let skipped = 0;
    for (const lead of leads) {
      const phoneE164 = normalizeToE164(lead.phone);
      if (!phoneE164) {
        skipped++;
        continue;
      }
      const coverageAmount = lead.coverageAmountRequested
        ? Number(lead.coverageAmountRequested.replace(/[^0-9.]/g, "")) || null
        : null;
      await tx.contact.create({
        data: {
          agentId,
          listId: list.id,
          leadId: lead.id,
          firstName: lead.firstName,
          lastName: lead.lastName,
          dob: lead.dateOfBirth,
          age: lead.age,
          state: lead.state,
          city: lead.city,
          zip: lead.zip,
          address: lead.address,
          email: lead.email,
          coverageAmount,
          beneficiary: lead.beneficiary,
          leadSource: "Existing CRM",
          phones: {
            create: [{ phoneE164, priority: 1 }],
          },
        },
      });
      created++;
    }
    return { list, created, skipped };
  });
}
