import { db } from "@/lib/db";
import { sendPushToUser } from "@/lib/push";
import { expandOccurrences, type CalendarEventRecord } from "@/lib/calendarRecurrence";

// How far ahead to look for an event that's about to start — matches a
// typical calendar app's default "15 minutes before" reminder. Not
// per-event configurable (yet); a fixed, sensible default closes the "no
// reminders at all" gap without the extra UI a per-event picker would need.
const LOOKAHEAD_MS = 15 * 60 * 1000;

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
  recurrenceRule: true,
  recurrenceEndAt: true,
  lastReminderSentAt: true,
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
} as const;

/** Finds every event occurrence starting in the next `LOOKAHEAD_MS` and
 *  sends a "starting soon" push to whoever it's for — the event's own owner
 *  for a PERSONAL one, every active user for an AGENCY one (same audience
 *  that already sees it on their own calendar). Run once a minute (see
 *  vercel.json) so the lookahead window always gets checked promptly; a
 *  recurring event's `lastReminderSentAt` is compared against the specific
 *  occurrence actually due, not treated as a one-time flag, so each future
 *  occurrence of the same event still gets its own reminder. All-day
 *  events are skipped — "15 minutes before midnight" isn't a meaningful
 *  reminder for them. */
export async function sendDueCalendarReminders(now: Date = new Date()) {
  const windowEnd = new Date(now.getTime() + LOOKAHEAD_MS);

  const candidates = await db.calendarEvent.findMany({
    where: {
      allDay: false,
      OR: [
        { recurrenceRule: { not: null } },
        { startAt: { gte: now, lte: windowEnd } },
      ],
    },
    select: SELECT,
  });

  const events: (CalendarEventRecord & {
    lastReminderSentAt: Date | null;
  })[] = candidates.map((c) => ({
    ...c,
    calendarId: null,
    calendarName: "",
    createdByName: null,
  }));

  const occurrences = expandOccurrences(events, now, windowEnd);

  let activeUserIds: string[] | null = null;
  async function getActiveUserIds() {
    if (!activeUserIds) {
      const users = await db.user.findMany({
        where: { active: true },
        select: { id: true },
      });
      activeUserIds = users.map((u) => u.id);
    }
    return activeUserIds;
  }

  let sent = 0;
  for (const occ of occurrences) {
    const source = events.find((e) => e.id === occ.id);
    if (
      source?.lastReminderSentAt &&
      source.lastReminderSentAt.getTime() === occ.occurrenceStart.getTime()
    ) {
      continue;
    }

    const recipients =
      occ.scope === "PERSONAL"
        ? occ.ownerId
          ? [occ.ownerId]
          : []
        : await getActiveUserIds();

    await Promise.all(
      recipients.map((userId) =>
        sendPushToUser(userId, {
          title: "Starting soon",
          body: `${occ.title} starts in 15 minutes`,
          url: "/calendar",
        }),
      ),
    );

    await db.calendarEvent.update({
      where: { id: occ.id },
      data: { lastReminderSentAt: occ.occurrenceStart },
    });
    sent += 1;
  }

  return { checked: occurrences.length, sent };
}
