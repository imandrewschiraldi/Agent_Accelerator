import { db } from "@/lib/db";
import {
  RECURRENCE_RULES,
  type CalendarEventRecord,
  type RecurrenceRule,
} from "@/lib/calendarRecurrence";
import { isPipelineStageColorToken } from "@/lib/pipelineStageColors";
import type { Prisma } from "@prisma/client";

const SELECT = {
  id: true,
  title: true,
  description: true,
  link: true,
  phoneNumber: true,
  location: true,
  startAt: true,
  endAt: true,
  allDay: true,
  color: true,
  scope: true,
  ownerId: true,
  calendarId: true,
  calendar: { select: { name: true } },
  createdBy: { select: { name: true } },
  recurrenceRule: true,
  recurrenceEndAt: true,
  exceptions: {
    select: {
      originalStartAt: true,
      cancelled: true,
      title: true,
      description: true,
      link: true,
      phoneNumber: true,
      location: true,
      startAt: true,
      endAt: true,
      color: true,
    },
  },
} satisfies Prisma.CalendarEventSelect;

type RawCalendarEvent = Prisma.CalendarEventGetPayload<{ select: typeof SELECT }>;

/** AGENCY + a null calendarId means the built-in "Agency" calendar; a
 *  PERSONAL event is always implicitly its owner's own "My Events" — see
 *  the Calendar model's own doc comment for why neither of those is an
 *  actual Calendar row. */
function toRecord(raw: RawCalendarEvent): CalendarEventRecord {
  return {
    ...raw,
    calendarName: raw.scope === "PERSONAL" ? "My Events" : (raw.calendar?.name ?? "Agency"),
    createdByName: raw.createdBy?.name ?? null,
  };
}

// How far back a one-off (non-recurring) event stays visible. Generous on
// purpose — this is a floor against unbounded growth (every Follow Up/
// Annual Review/appointment reminder this agency has ever created, forever),
// not a "recent activity" window — not a date range real browsing needs to
// stay inside. A recurring event is exempt regardless of age, since its own
// `startAt` can be old while it still produces future occurrences.
const EVENT_HISTORY_WINDOW_MS = 1000 * 60 * 60 * 24 * 548; // ~18 months

/** Every event a given user can see on their own calendar — every AGENCY
 *  event (admin-created, agency-wide: training, company events) plus this
 *  user's own PERSONAL ones (their own additions, and anything Book of
 *  Business created for them automatically — an appointment, a policy's
 *  follow-up, an Annual Review). Never another agent's personal events.
 *  No pagination or date-range filter here beyond the history window below;
 *  the client expands a recurring row into visible occurrences itself (see
 *  lib/calendarRecurrence.ts) as the viewer navigates months. */
export async function getCalendarEventsForUser(
  userId: string,
): Promise<CalendarEventRecord[]> {
  const historyFloor = new Date(Date.now() - EVENT_HISTORY_WINDOW_MS);
  const events = await db.calendarEvent.findMany({
    where: {
      AND: [
        { OR: [{ scope: "AGENCY" }, { ownerId: userId }] },
        { OR: [{ recurrenceRule: { not: null } }, { startAt: { gte: historyFloor } }] },
      ],
    },
    orderBy: { startAt: "asc" },
    select: SELECT,
  });
  return events.map(toRecord);
}

export type CalendarEventInput = {
  title: string;
  description: string | null;
  link: string | null;
  phoneNumber: string | null;
  location: string | null;
  startAt: Date;
  endAt: Date;
  allDay: boolean;
  color: string;
  // Only meaningful for an AGENCY event — omitted (or explicitly null) by
  // every internal system-generated PERSONAL event below (an appointment,
  // a follow-up, an Annual Review), none of which has a calendar concept.
  calendarId?: string | null;
  recurrenceRule: RecurrenceRule | null;
  recurrenceEndAt: Date | null;
};

/** An admin-created event — always agency-wide (visible to everyone),
 *  same as this feature's only mode before PERSONAL events existed. */
export async function createAgencyCalendarEvent(
  data: CalendarEventInput,
  createdById: string,
) {
  return db.calendarEvent.create({
    data: { ...data, scope: "AGENCY", createdById },
  });
}

/** An agent's own event — visible only to them. Also how Book of Business
 *  creates an appointment/follow-up/Annual-Review reminder on an agent's
 *  calendar; `leadId`/`policyId` are only ever set by that server-side code,
 *  never accepted from a manual create-event form. */
export async function createPersonalCalendarEvent(
  data: CalendarEventInput,
  ownerId: string,
  links?: { leadId?: string; policyId?: string },
) {
  return db.calendarEvent.create({
    data: {
      ...data,
      calendarId: null,
      scope: "PERSONAL",
      ownerId,
      createdById: ownerId,
      leadId: links?.leadId,
      policyId: links?.policyId,
    },
  });
}

export async function updateCalendarEvent(
  id: string,
  data: CalendarEventInput,
) {
  return db.calendarEvent.update({ where: { id }, data });
}

export async function deleteCalendarEvent(id: string) {
  return db.calendarEvent.delete({ where: { id } });
}

/** An agent's own PERSONAL event (and never an AGENCY one, nor another
 *  agent's) — the ownership check shared by every agent-facing calendar
 *  route that acts on a specific event, including a single occurrence of
 *  one. Returns null (treat as 404, not 403 — don't reveal whether an id
 *  that isn't the caller's exists) for anything else. */
export async function requireOwnPersonalCalendarEvent(id: string, userId: string) {
  const event = await db.calendarEvent.findUnique({
    where: { id },
    select: { scope: true, ownerId: true },
  });
  if (!event || event.scope !== "PERSONAL" || event.ownerId !== userId) {
    return null;
  }
  return event;
}

export type CalendarEventExceptionInput = {
  title: string | null;
  description: string | null;
  link: string | null;
  phoneNumber: string | null;
  location: string | null;
  startAt: Date | null;
  endAt: Date | null;
  color: string | null;
};

/** Overrides one occurrence of a recurring series — title/time/etc differ
 *  from the series for this date only. Replaces any earlier override
 *  (including a previous skip) for the same occurrence, keyed by its own
 *  original (un-overridden) startAt — see CalendarEventException's own
 *  doc comment. */
export async function overrideCalendarEventOccurrence(
  eventId: string,
  originalStartAt: Date,
  data: CalendarEventExceptionInput,
) {
  return db.calendarEventException.upsert({
    where: { eventId_originalStartAt: { eventId, originalStartAt } },
    create: { eventId, originalStartAt, cancelled: false, ...data },
    update: { cancelled: false, ...data },
  });
}

const CLEARED_EXCEPTION_FIELDS = {
  title: null,
  description: null,
  link: null,
  phoneNumber: null,
  location: null,
  startAt: null,
  endAt: null,
  color: null,
} satisfies CalendarEventExceptionInput;

/** Skips one occurrence of a recurring series entirely — every other
 *  occurrence (past or future) and the series itself is untouched.
 *  Replaces any earlier per-occurrence edit for the same occurrence, since
 *  a skip supersedes whatever this one used to look like. */
export async function cancelCalendarEventOccurrence(
  eventId: string,
  originalStartAt: Date,
) {
  return db.calendarEventException.upsert({
    where: { eventId_originalStartAt: { eventId, originalStartAt } },
    create: { eventId, originalStartAt, cancelled: true, ...CLEARED_EXCEPTION_FIELDS },
    update: { cancelled: true, ...CLEARED_EXCEPTION_FIELDS },
  });
}

/** Upserts the one calendar event linked to a given Lead/Policy by a given
 *  "kind" tag in its own bookkeeping — used so re-saving a follow-up date
 *  or re-booking an appointment updates the existing reminder instead of
 *  piling up duplicates. There's no separate "kind" column (see
 *  lib/calendarEvents.ts' CalendarEvent model note) — a policy only ever
 *  has one follow-up and one Annual Review event, a lead only one
 *  appointment, so (ownerId, leadId/policyId, title-prefix) is enough to
 *  find the right row to replace. */
async function upsertLinkedPersonalEvent(params: {
  ownerId: string;
  leadId?: string;
  policyId?: string;
  titlePrefix: string;
  data: CalendarEventInput;
}) {
  const { ownerId, leadId, policyId, titlePrefix, data } = params;
  const existing = await db.calendarEvent.findFirst({
    where: {
      ownerId,
      ...(leadId ? { leadId } : {}),
      ...(policyId ? { policyId } : {}),
      title: { startsWith: titlePrefix },
    },
    select: { id: true },
  });

  if (existing) {
    return db.calendarEvent.update({ where: { id: existing.id }, data });
  }
  return createPersonalCalendarEvent(data, ownerId, { leadId, policyId });
}

/** Books (or re-books) an appointment on the owning agent's calendar for a
 *  Lead that was just moved to the Appointment Booked stage. */
export async function upsertAppointmentEvent(params: {
  ownerId: string;
  leadId: string;
  contactName: string;
  startAt: Date;
  endAt: Date;
}) {
  return upsertLinkedPersonalEvent({
    ownerId: params.ownerId,
    leadId: params.leadId,
    titlePrefix: "Appointment:",
    data: {
      title: `Appointment: ${params.contactName}`,
      description: null,
      link: null,
      phoneNumber: null,
      location: null,
      startAt: params.startAt,
      endAt: params.endAt,
      allDay: false,
      color: "teal",
      recurrenceRule: null,
      recurrenceEndAt: null,
    },
  });
}

/** Mirrors a Policy's own followUpAt onto the owning agent's calendar as an
 *  all-day reminder — called whenever followUpAt is set via PolicyEditForm.
 *  Clearing followUpAt removes the event instead (see
 *  removeLinkedPolicyEvent). */
export async function upsertFollowUpEvent(params: {
  ownerId: string;
  policyId: string;
  clientName: string;
  followUpAt: Date;
}) {
  const start = new Date(params.followUpAt);
  start.setHours(0, 0, 0, 0);
  const end = new Date(start);
  end.setDate(end.getDate() + 1);

  return upsertLinkedPersonalEvent({
    ownerId: params.ownerId,
    policyId: params.policyId,
    titlePrefix: "Follow Up:",
    data: {
      title: `Follow Up: ${params.clientName}`,
      description: null,
      link: null,
      phoneNumber: null,
      location: null,
      startAt: start,
      endAt: end,
      allDay: true,
      color: "gold",
      recurrenceRule: null,
      recurrenceEndAt: null,
    },
  });
}

/** Creates the one-year-out Annual Review reminder when a policy is first
 *  submitted — a flat +365 days from submittedAt, all-day. */
export async function createAnnualReviewEvent(params: {
  ownerId: string;
  policyId: string;
  clientName: string;
  submittedAt: Date;
}) {
  const start = new Date(params.submittedAt);
  start.setFullYear(start.getFullYear() + 1);
  start.setHours(0, 0, 0, 0);
  const end = new Date(start);
  end.setDate(end.getDate() + 1);

  return createPersonalCalendarEvent(
    {
      title: `Annual Review: ${params.clientName}`,
      description: null,
      link: null,
      phoneNumber: null,
      location: null,
      startAt: start,
      endAt: end,
      allDay: true,
      color: "amber",
      recurrenceRule: null,
      recurrenceEndAt: null,
    },
    params.ownerId,
    { policyId: params.policyId },
  );
}

/** Deletes whatever follow-up reminder is linked to a policy — called when
 *  followUpAt is cleared, so the calendar doesn't keep a stale reminder
 *  around for a date the agent no longer cares about. */
export async function removeFollowUpEvent(policyId: string) {
  await db.calendarEvent.deleteMany({
    where: { policyId, title: { startsWith: "Follow Up:" } },
  });
}

const MAX_TITLE = 200;
const MAX_DESCRIPTION = 2000;
const MAX_LINK = 500;
const MAX_PHONE = 40;
const MAX_LOCATION = 200;

function trimmedOrNull(value: unknown, max: number): string | null {
  if (typeof value !== "string") return null;
  const trimmed = value.trim().slice(0, max);
  return trimmed || null;
}

/** Shared by every create/edit form (admin's agency events, an agent's own
 *  personal ones) — same fields, same rules either way. */
export function parseCalendarEventInput(
  body: unknown,
): { data: CalendarEventInput } | { error: string } {
  const b = body as Record<string, unknown> | null;
  const title =
    typeof b?.title === "string" ? b.title.trim().slice(0, MAX_TITLE) : "";
  if (!title) return { error: "A title is required." };

  const allDay = b?.allDay === true;
  const startAt = typeof b?.startAt === "string" ? new Date(b.startAt) : null;
  const endAt = typeof b?.endAt === "string" ? new Date(b.endAt) : null;
  if (!startAt || Number.isNaN(startAt.getTime())) {
    return { error: "A valid start time is required." };
  }
  if (!endAt || Number.isNaN(endAt.getTime())) {
    return { error: "A valid end time is required." };
  }
  if (endAt <= startAt) {
    return { error: "End time must be after the start time." };
  }

  const color =
    typeof b?.color === "string" && isPipelineStageColorToken(b.color)
      ? b.color
      : "copper";

  let recurrenceRule: RecurrenceRule | null = null;
  if (
    typeof b?.recurrenceRule === "string" &&
    (RECURRENCE_RULES as string[]).includes(b.recurrenceRule)
  ) {
    recurrenceRule = b.recurrenceRule as RecurrenceRule;
  }

  let recurrenceEndAt: Date | null = null;
  if (
    recurrenceRule &&
    typeof b?.recurrenceEndAt === "string" &&
    b.recurrenceEndAt
  ) {
    const parsed = new Date(b.recurrenceEndAt);
    if (Number.isNaN(parsed.getTime())) {
      return { error: "Recurrence end date isn't valid." };
    }
    recurrenceEndAt = parsed;
  }

  return {
    data: {
      title,
      description: trimmedOrNull(b?.description, MAX_DESCRIPTION),
      link: trimmedOrNull(b?.link, MAX_LINK),
      phoneNumber: trimmedOrNull(b?.phoneNumber, MAX_PHONE),
      location: trimmedOrNull(b?.location, MAX_LOCATION),
      startAt,
      endAt,
      allDay,
      color,
      // Null means the built-in "Agency" calendar — only read by the
      // AGENCY (admin) create/update routes; the PERSONAL ones force it
      // back to null regardless (see createPersonalCalendarEvent).
      calendarId: trimmedOrNull(b?.calendarId, 40),
      recurrenceRule,
      recurrenceEndAt,
    },
  };
}
