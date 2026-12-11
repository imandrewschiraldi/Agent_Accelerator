import { db } from "@/lib/db";
import { renderTemplate } from "@/lib/outbound/templates";
import { isWithinCampaignWindow, nextWindowStart } from "@/lib/outbound/legalWindow";
import type { CampaignEnrollment, Campaign, CalendarEvent, Contact } from "@prisma/client";

/** Picks the ContactPhone for a send: the requested priority if it's
 *  still ACTIVE, else the lowest-priority ACTIVE phone the contact has.
 *  Returns null if the contact has no sendable phone left at all (every
 *  number opted out/invalid) — the caller skips rather than sends. */
async function pickActivePhone(contactId: string, preferredPriority: number) {
  const phones = await db.contactPhone.findMany({
    where: { contactId, status: "ACTIVE" },
    orderBy: { priority: "asc" },
  });
  if (phones.length === 0) return null;
  return phones.find((p) => p.priority === preferredPriority) ?? phones[0];
}

function pickVariantBody(step: { messageTemplate: string; variants: string[] }): {
  variant: number;
  template: string;
} {
  const options = [step.messageTemplate, ...step.variants];
  const variant = Math.floor(Math.random() * options.length);
  return { variant, template: options[variant] };
}

/** Queues the enrollment's next due CampaignStep, or marks it COMPLETED
 *  when there isn't one. Called right after enrolling a contact (for step
 *  1) and again every time a step's send actually goes out (for the step
 *  after it) — never queues more than one step ahead, so a step that
 *  never gets reached (contact opts out, replies, etc.) never leaves a
 *  stray future queue item behind. */
export async function scheduleNextStep(
  enrollment: CampaignEnrollment,
  campaign: Campaign,
  agentName: string,
): Promise<void> {
  const nextStep = await db.campaignStep.findUnique({
    where: { campaignId_stepOrder: { campaignId: campaign.id, stepOrder: enrollment.currentStep + 1 } },
  });
  if (!nextStep) {
    await db.campaignEnrollment.update({
      where: { id: enrollment.id },
      data: { status: "COMPLETED" },
    });
    return;
  }

  const contact = await db.contact.findUnique({ where: { id: enrollment.contactId } });
  if (!contact) return;

  const phone = await pickActivePhone(contact.id, nextStep.phonePriority);
  if (!phone) {
    await db.campaignEnrollment.update({
      where: { id: enrollment.id },
      data: { status: "STOPPED", stopReason: "No active phone left" },
    });
    return;
  }

  const dueAt = new Date(enrollment.enrolledAt);
  dueAt.setDate(dueAt.getDate() + nextStep.dayOffset);
  dueAt.setHours(campaign.sendStartHour, 0, 0, 0);

  // A due time already in the past (always true for step 1, dayOffset 0 —
  // it's due the instant the contact enrolls) means "send as soon as the
  // window allows," starting from now; a future due time just needs to be
  // nudged forward if it happens to land outside the window.
  const now = new Date();
  const from = dueAt <= now ? now : dueAt;
  const scheduledFor = isWithinCampaignWindow(from, contact.state, campaign)
    ? from
    : (nextWindowStart(from, contact.state, campaign) ?? dueAt);

  const { variant, template } = pickVariantBody(nextStep);
  const body = renderTemplate(template, contact, agentName);

  await db.outboundQueueItem.create({
    data: {
      contactId: contact.id,
      phoneId: phone.id,
      enrollmentId: enrollment.id,
      stepId: nextStep.id,
      kind: "CAMPAIGN_STEP",
      scheduledFor,
      variant,
      body,
    },
  });
  await db.contact.update({ where: { id: contact.id }, data: { textingStatus: "QUEUED" } });
}

/** Queues a live AI-generated reply to an inbound text, on the exact
 *  phone the lead just texted from (not a priority pick — replying on a
 *  different number than the one the conversation is happening on would
 *  make no sense). Still goes through the normal dispatch queue (window/
 *  cap/pacing all still apply) rather than sending immediately inline. */
export async function queueAiReply(contactId: string, phoneId: string, body: string): Promise<void> {
  await db.outboundQueueItem.create({
    data: { contactId, phoneId, kind: "AI_REPLY", scheduledFor: new Date(), body },
  });
}

/** Same shape as queueAiReply, for a message the agent typed themselves
 *  in the Inbox — kept as its own kind (MANUAL_REPLY, not AI_REPLY) so
 *  dispatch.ts's aiGenerated flag on the resulting Communication comes
 *  out false, and so campaign/reply stats can tell the two apart later. */
export async function queueManualReply(contactId: string, phoneId: string, body: string): Promise<void> {
  await db.outboundQueueItem.create({
    data: { contactId, phoneId, kind: "MANUAL_REPLY", scheduledFor: new Date(), body },
  });
}

/** Queues a prewritten appointment-confirmation send right when the AI
 *  books a CalendarEvent (Phase 4's job to call this) — not routed
 *  through a campaign/enrollment at all, since it fires once regardless
 *  of whatever campaign (if any) the contact is enrolled in. */
export async function queueAppointmentConfirmation(
  contact: Contact,
  calendarEvent: CalendarEvent,
  template: string,
  agentName: string,
): Promise<void> {
  const phone = await pickActivePhone(contact.id, 1);
  if (!phone) return;
  await db.outboundQueueItem.create({
    data: {
      contactId: contact.id,
      phoneId: phone.id,
      calendarEventId: calendarEvent.id,
      kind: "APPOINTMENT_CONFIRMATION",
      scheduledFor: new Date(),
      body: renderTemplate(template, contact, agentName),
    },
  });
}

/** Queues the prewritten appointment reminder for appointmentReminderLeadHours
 *  before the CalendarEvent's own startAt. */
export async function queueAppointmentReminder(
  contact: Contact,
  calendarEvent: CalendarEvent & { startAt: Date },
  template: string,
  agentName: string,
  leadHours: number,
): Promise<void> {
  const phone = await pickActivePhone(contact.id, 1);
  if (!phone) return;
  const scheduledFor = new Date(calendarEvent.startAt.getTime() - leadHours * 60 * 60 * 1000);
  await db.outboundQueueItem.create({
    data: {
      contactId: contact.id,
      phoneId: phone.id,
      calendarEventId: calendarEvent.id,
      kind: "APPOINTMENT_REMINDER",
      scheduledFor,
      body: renderTemplate(template, contact, agentName),
    },
  });
}
