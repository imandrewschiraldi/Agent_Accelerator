import { db } from "@/lib/db";
import type { Contact } from "@prisma/client";

/** Fully stops texting one contact — every phone, not just the one that
 *  replied STOP, since it's the same person regardless of which of their
 *  numbers they answered from. The OptOut table itself is agency-wide
 *  (see its own doc comment), so this also protects every other agent
 *  from texting that number again. */
export async function handleOptOut(contact: Contact, phoneE164: string, reason: string): Promise<void> {
  await db.$transaction([
    db.optOut.upsert({
      where: { phoneE164 },
      update: {},
      create: { phoneE164, reason },
    }),
    db.contact.update({
      where: { id: contact.id },
      data: { textingStatus: "OPTED_OUT" },
    }),
    db.contactPhone.updateMany({
      where: { contactId: contact.id },
      data: { status: "OPTED_OUT" },
    }),
    db.outboundQueueItem.updateMany({
      where: { contactId: contact.id, status: "PENDING" },
      data: { status: "CANCELLED" },
    }),
    db.campaignEnrollment.updateMany({
      where: { contactId: contact.id, status: "ACTIVE" },
      data: { status: "STOPPED", stopReason: "Opted out" },
    }),
    db.alert.create({
      data: {
        agentId: contact.agentId,
        contactId: contact.id,
        kind: "opted_out",
        message: `${contact.firstName} ${contact.lastName} replied to opt out and has been stopped.`,
      },
    }),
  ]);
}
