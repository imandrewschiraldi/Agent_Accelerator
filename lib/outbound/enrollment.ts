import { db } from "@/lib/db";
import { scheduleNextStep } from "@/lib/outbound/queue";
import type { Campaign, Contact } from "@prisma/client";

/** Enrolls one contact into one campaign and queues its first step —
 *  idempotent (the unique (campaignId, contactId) index means a repeat
 *  call is a no-op, caught here rather than left to bubble as a 500). */
export async function enrollContact(contact: Contact, campaign: Campaign, agentName: string): Promise<void> {
  const enrollment = await db.campaignEnrollment
    .create({ data: { campaignId: campaign.id, contactId: contact.id } })
    .catch((err) => {
      const isUniqueViolation =
        typeof err === "object" && err !== null && "code" in err && err.code === "P2002";
      if (!isUniqueViolation) throw err;
      return null;
    });
  if (!enrollment) return;

  await scheduleNextStep(enrollment, campaign, agentName);
}

/** The always-on side of the engine: every freshly-synced, consented,
 *  untexted live-sheet contact (no listId — see Contact's own doc
 *  comment) that isn't opted out on any of its numbers and isn't already
 *  enrolled gets enrolled in the agent's one `isMain` LIVE_SHEET campaign.
 *  Meant to run on a short recurring cron tick (see
 *  app/api/cron/outbound-sync), not on a per-row basis during sync
 *  itself — sheetSync's own job stops at creating the Contact row. */
export async function runLiveSheetEnrollment(agentUserId: string): Promise<{ enrolled: number }> {
  const campaign = await db.campaign.findFirst({
    where: { agentId: agentUserId, sourceType: "LIVE_SHEET", isMain: true, status: "RUNNING" },
  });
  if (!campaign) return { enrolled: 0 };

  const agent = await db.user.findUnique({ where: { id: agentUserId }, select: { name: true } });
  const agentName = agent?.name ?? "";

  const candidates = await db.contact.findMany({
    where: {
      agentId: agentUserId,
      listId: null,
      textingStatus: "UNTEXTED",
      consent: { not: null },
      enrollments: { none: { campaignId: campaign.id } },
      phones: { some: { status: "ACTIVE" } },
    },
  });

  let enrolled = 0;
  for (const contact of candidates) {
    const optOut = await db.optOut.findFirst({
      where: { phoneE164: { in: await phoneNumbersFor(contact.id) } },
    });
    if (optOut) {
      await db.contact.update({ where: { id: contact.id }, data: { textingStatus: "OPTED_OUT" } });
      continue;
    }
    await enrollContact(contact, campaign, agentName);
    enrolled++;
  }
  return { enrolled };
}

async function phoneNumbersFor(contactId: string): Promise<string[]> {
  const phones = await db.contactPhone.findMany({ where: { contactId }, select: { phoneE164: true } });
  return phones.map((p) => p.phoneE164);
}

/** Starts (or schedules) a LIST campaign: enrolls every contact in its
 *  target list, once, in one batch — never auto-enrolls anything added to
 *  the list afterward, matching the "static snapshot" model in
 *  ContactList's own doc comment. The opt-out list and each phone's own
 *  ACTIVE status are still a hard floor here, same as the live sheet; the
 *  sheet's own `consent` column value is NOT required for a LIST campaign
 *  (unlike the always-on live-sheet path above) — this is a manual send
 *  the agent explicitly builds and hits Start on, over data they chose to
 *  upload/select, not an autonomous feed. Flagged to the user as an
 *  assumption, not inferred from an explicit spec line. */
export async function startListCampaign(campaignId: string, startsAt?: Date): Promise<{ enrolled: number }> {
  const campaign = await db.campaign.update({
    where: { id: campaignId },
    data: { status: "RUNNING", startsAt: startsAt ?? new Date() },
  });
  if (!campaign.listId) return { enrolled: 0 };

  const agent = await db.user.findUnique({ where: { id: campaign.agentId }, select: { name: true } });
  const agentName = agent?.name ?? "";

  const candidates = await db.contact.findMany({
    where: {
      listId: campaign.listId,
      enrollments: { none: { campaignId: campaign.id } },
      phones: { some: { status: "ACTIVE" } },
    },
  });

  let enrolled = 0;
  for (const contact of candidates) {
    const optOut = await db.optOut.findFirst({
      where: { phoneE164: { in: await phoneNumbersFor(contact.id) } },
    });
    if (optOut) {
      await db.contact.update({ where: { id: contact.id }, data: { textingStatus: "OPTED_OUT" } });
      continue;
    }
    await enrollContact(contact, campaign, agentName);
    enrolled++;
  }
  return { enrolled };
}
