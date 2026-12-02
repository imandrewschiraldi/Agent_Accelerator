import { getCalendarEventsForUser } from "@/lib/calendarEvents";
import { expandOccurrences } from "@/lib/calendarRecurrence";
import { computeNextBestActions, type NextBestActionKind } from "@/lib/nextBestAction";

const UPCOMING_WINDOW_MS = 90 * 24 * 60 * 60 * 1000;

// The two reminder kinds Book of Business auto-creates on an agent's own
// calendar (see lib/calendarEvents.ts) — excluded when looking for the
// "next meeting" fallback below, since a top-ranked Next Best Action is
// already its own, more specific case before this one ever runs.
const REMINDER_TITLE_PREFIXES = ["Follow Up:", "Annual Review:"];

export type OverviewTodo =
  | { kind: NextBestActionKind; text: string; href: string }
  // startAt is the real instant (ISO) of the next occurrence — left
  // unformatted so the client can render it in the viewer's own chosen
  // time zone, same as the Calendar widget does.
  | { kind: "meeting"; text: string; href: string; startAt: string };

/** What shows under "Welcome back" in place of the agency's own subtitle,
 *  whenever this agent has something more specifically theirs to act on
 *  right now: the single top-ranked item from lib/nextBestAction.ts's
 *  merged priority queue (an overdue task, an overdue follow-up, an
 *  annual review ready, or a stale lead), or — when the queue is empty —
 *  whatever's next on their own calendar. Returns null when neither
 *  applies, so the client falls back to the agency's own subtitle. */
export async function getOverviewTodo(
  userId: string,
): Promise<OverviewTodo | null> {
  const now = new Date();

  const [topAction] = await computeNextBestActions(userId, now, 1);
  if (topAction) {
    return { kind: topAction.kind, text: `${topAction.name} — ${topAction.reason}`, href: topAction.href };
  }

  const events = await getCalendarEventsForUser(userId);
  const [upcoming] = expandOccurrences(
    events.filter(
      (e) => !REMINDER_TITLE_PREFIXES.some((p) => e.title.startsWith(p)),
    ),
    now,
    new Date(now.getTime() + UPCOMING_WINDOW_MS),
  );

  if (upcoming) {
    return {
      kind: "meeting",
      text: `Next up: ${upcoming.title}`,
      href: "/calendar",
      startAt: upcoming.occurrenceStart.toISOString(),
    };
  }

  return null;
}
