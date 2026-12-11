import { db } from "@/lib/db";
import { readSheet } from "@/lib/outbound/googleSheets";
import { ingestRow, type ColumnMap } from "@/lib/outbound/contactIngest";
import type { SyncRun } from "@prisma/client";

/** Pulls the agent's live sheet, creates a Contact (+ ContactPhone rows)
 *  for every row whose content hash hasn't been seen before, and records
 *  a SyncRun either way. Never enrolls/queues/sends anything — per the
 *  spec, "Imports never send texts by themselves"; the morning blast
 *  (lib/outbound/enrollment.ts, Phase 3) is the only thing that enrolls a
 *  freshly-synced contact into the agent's main campaign.
 *
 *  Identity across re-syncs is the row's own content hash (Contact.
 *  sheetRowHash), exactly as specified — not its sheet row number. An
 *  edited row (phone/name/anything changed) therefore reads as a new
 *  contact rather than an update to the old one; the spec calls for
 *  "unchanged vs. edited" detection via this hash specifically, so a
 *  changed row intentionally produces a new Contact row here. */
export async function syncAgentSheet(
  agentUserId: string,
  trigger: string,
): Promise<SyncRun> {
  const settings = await db.outboundAgentSettings.findUnique({
    where: { userId: agentUserId },
  });
  if (!settings?.sheetId || !settings.sheetTab) {
    return db.syncRun.create({
      data: {
        agentId: agentUserId,
        trigger,
        error: "No Google Sheet connected for this agent yet.",
      },
    });
  }

  const columnMap = (settings.columnMap as ColumnMap) ?? {};
  let rowsRead = 0;
  let rowsNew = 0;
  let rowsSkipped = 0;
  let error: string | null = null;

  try {
    const { rows } = await readSheet(settings.sheetId, settings.sheetTab);
    rowsRead = rows.length;

    for (const row of rows) {
      const result = ingestRow(row.values, columnMap);
      if (!result.ok) {
        rowsSkipped++;
        continue;
      }
      const { contact } = result;

      const existing = await db.contact.findUnique({
        where: { agentId_sheetRowHash: { agentId: agentUserId, sheetRowHash: contact.rowHash } },
        select: { id: true },
      });
      if (existing) continue; // unchanged since last sync

      try {
        await db.contact.create({
          data: {
            agentId: agentUserId,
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
            sheetRowHash: contact.rowHash,
            phones: {
              create: contact.phones.map((p) => ({
                phoneE164: p.phoneE164,
                priority: p.priority,
              })),
            },
          },
        });
        rowsNew++;
      } catch (err) {
        // Unique-violation on (agentId, sheetRowHash) means another
        // concurrent sync (a cron tick racing "Sync now") already created
        // this exact row — not a real error, just skip it.
        const isUniqueViolation =
          typeof err === "object" && err !== null && "code" in err && err.code === "P2002";
        if (!isUniqueViolation) throw err;
      }
    }
  } catch (err) {
    error = err instanceof Error ? err.message : String(err);
  }

  return db.syncRun.create({
    data: {
      agentId: agentUserId,
      trigger,
      rowsRead,
      rowsNew,
      rowsUpdated: 0,
      rowsSkipped,
      error,
    },
  });
}
