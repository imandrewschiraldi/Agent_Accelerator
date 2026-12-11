import { db } from "@/lib/db";
import type { InboundMessage } from "@/lib/outbound/telephony/types";
import { isOptOutMessage } from "@/lib/outbound/optOutKeywords";
import { handleOptOut } from "@/lib/outbound/handleOptOut";
import { labelInboundSentiment } from "@/lib/outbound/ai/labeling";
import { generateThreadSummary } from "@/lib/outbound/ai/summary";
import { findOfferedSlots } from "@/lib/outbound/ai/availability";
import { generateAiReply } from "@/lib/outbound/ai/reply";
import { queueAiReply, queueAppointmentConfirmation, queueAppointmentReminder } from "@/lib/outbound/queue";
import { getStateTimeZone } from "@/lib/outbound/stateTimeZones";

const DEFAULT_CONFIRMATION_TEMPLATE =
  "You're all set, {{firstName}}! {{agentName}} will call you at your scheduled time.";
const DEFAULT_REMINDER_TEMPLATE =
  "Hi {{firstName}}, just a reminder — {{agentName}} will be calling you shortly for your scheduled appointment.";

/** The whole inbound side of Phase 4, run from app/api/webhooks/sendblue/
 *  [token]/route.ts's after() callback (fast-200-then-work-after, per the
 *  spec) — opt-out detection, recording the inbound Communication, then
 *  (when nothing above stopped it) the AI labeling + reply + booking
 *  pipeline. */
export async function handleInboundMessage(agentUserId: string, message: InboundMessage): Promise<void> {
  const phone = await db.contactPhone.findFirst({
    where: { phoneE164: message.fromNumber, contact: { agentId: agentUserId } },
    include: { contact: true },
  });
  if (!phone) return; // a stray text to this agent's number from an unknown contact

  const created = await db.communication
    .create({
      data: {
        contactId: phone.contactId,
        phoneId: phone.id,
        direction: "INBOUND",
        body: message.body,
        status: "RECEIVED",
        providerId: message.providerId,
        mediaUrls: message.mediaUrls,
      },
    })
    .catch((err) => {
      const isUniqueViolation =
        typeof err === "object" && err !== null && "code" in err && err.code === "P2002";
      if (!isUniqueViolation) throw err;
      return null; // already processed this exact delivery
    });
  if (!created) return;

  const contact = phone.contact;
  await db.$transaction([
    db.contact.update({
      where: { id: contact.id },
      data: { lastInboundAt: new Date(), textingStatus: contact.textingStatus === "OPTED_OUT" ? "OPTED_OUT" : "REPLIED" },
    }),
    db.contactPhone.update({
      where: { id: phone.id },
      data: { status: phone.status === "ACTIVE" ? "REPLIED" : phone.status },
    }),
    // A reply means the drip stops here — the agent (or the AI below)
    // takes the conversation from here, not the next scripted step.
    db.outboundQueueItem.updateMany({
      where: { contactId: contact.id, status: "PENDING", kind: "CAMPAIGN_STEP" },
      data: { status: "CANCELLED" },
    }),
    db.campaignEnrollment.updateMany({
      where: { contactId: contact.id, status: "ACTIVE" },
      data: { status: "STOPPED", stopReason: "Replied" },
    }),
  ]);

  if (isOptOutMessage(message.body) || message.optedOut) {
    await handleOptOut(contact, phone.phoneE164, "Replied STOP");
    return;
  }

  // Thread summary (the Inbox's own "AI summary" banner) is advisory for a
  // human glancing at the list — regenerated on every inbound message
  // regardless of aiAutoReplyEnabled/aiPaused below, unlike the sentiment
  // label and auto-reply, which only run when the AI is actually working
  // this thread.
  const history = await db.communication.findMany({
    where: { contactId: contact.id },
    orderBy: { createdAt: "asc" },
    take: 40,
  });
  const summary = await generateThreadSummary({
    beneficiary: contact.beneficiary,
    productInterest: contact.productInterest,
    history: history.map((h) => ({ role: h.direction === "OUTBOUND" ? "assistant" : "user", content: h.body })),
  });
  if (summary) {
    await db.contact.update({ where: { id: contact.id }, data: { aiSummary: summary } });
  }

  const settings = await db.outboundAgentSettings.findUnique({ where: { userId: agentUserId } });
  if (!settings?.aiAutoReplyEnabled || contact.aiPaused) return;

  const sentiment = await labelInboundSentiment(message.body);
  await db.contact.update({ where: { id: contact.id }, data: { sentimentTag: sentiment } });

  const agent = await db.user.findUnique({ where: { id: agentUserId }, select: { name: true } });
  const agentName = agent?.name ?? "";
  const timeZone = getStateTimeZone(contact.state);

  const offeredSlots = await findOfferedSlots(agentUserId, timeZone);

  const result = await generateAiReply({
    agentName,
    contactFirstName: contact.firstName,
    customInstructions: settings.aiSystemPrompt,
    qualifyingRules: settings.aiQualifyingRules,
    history: history.map((h) => ({ role: h.direction === "OUTBOUND" ? "assistant" : "user", content: h.body })),
    offeredSlots,
    timeZone,
  });

  if (result.needsHuman) {
    await db.$transaction([
      db.contact.update({ where: { id: contact.id }, data: { aiPaused: true } }),
      db.alert.create({
        data: {
          agentId: agentUserId,
          contactId: contact.id,
          kind: "needs_human",
          message: `${contact.firstName} ${contact.lastName}'s conversation needs you — the AI paused itself.`,
        },
      }),
    ]);
    return;
  }

  if (result.reply) {
    await queueAiReply(contact.id, phone.id, result.reply);
  }

  if (result.bookAppointment?.confirmed) {
    const slot = offeredSlots[result.bookAppointment.slotIndex];
    if (!slot) return; // model referenced a slot that no longer exists — skip booking, reply already queued

    // Re-check the slot is still free right before writing it — the AI's
    // own availability snapshot (offeredSlots, computed earlier in this
    // same request) could have raced against another booking.
    const conflict = await db.calendarEvent.findFirst({
      where: {
        OR: [{ ownerId: agentUserId, scope: "PERSONAL" }, { scope: "AGENCY" }],
        startAt: { lt: slot.end },
        endAt: { gt: slot.start },
      },
    });
    if (conflict) return;

    const event = await db.calendarEvent.create({
      data: {
        title: `Call with ${contact.firstName} ${contact.lastName}`,
        startAt: slot.start,
        endAt: slot.end,
        scope: "PERSONAL",
        ownerId: agentUserId,
        createdById: agentUserId,
        contactId: contact.id,
        color: "copper",
      },
    });
    await db.contact.update({ where: { id: contact.id }, data: { sentimentTag: "BOOKED" } });

    await queueAppointmentConfirmation(
      contact,
      event,
      settings.appointmentConfirmationTemplate ?? DEFAULT_CONFIRMATION_TEMPLATE,
      agentName,
    );
    await queueAppointmentReminder(
      contact,
      event,
      settings.appointmentReminderTemplate ?? DEFAULT_REMINDER_TEMPLATE,
      agentName,
      settings.appointmentReminderLeadHours,
    );
  }
}
