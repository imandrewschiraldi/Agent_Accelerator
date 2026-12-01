// Pure date math only (no `db`/server imports) — the Overview calendar
// widget imports this directly on the client to expand a recurring event
// into the individual occurrences that fall within whatever month/week/day
// is currently being viewed, rather than round-tripping to the server
// every time the admin clicks "next week."

export type RecurrenceRule =
  | "DAILY"
  | "WEEKDAYS"
  | "WEEKLY"
  | "BIWEEKLY"
  | "MONTHLY"
  | "YEARLY";

export const RECURRENCE_RULES: RecurrenceRule[] = [
  "DAILY",
  "WEEKDAYS",
  "WEEKLY",
  "BIWEEKLY",
  "MONTHLY",
  "YEARLY",
];

export const RECURRENCE_RULE_LABELS: Record<RecurrenceRule, string> = {
  DAILY: "Daily",
  WEEKDAYS: "Every weekday",
  WEEKLY: "Weekly",
  BIWEEKLY: "Every other week",
  MONTHLY: "Monthly",
  YEARLY: "Annually",
};

// A single-occurrence override of a recurring event — see the
// CalendarEventException model's own doc comment. `originalStartAt` is the
// occurrence's un-overridden series-math startAt (what expandOccurrences
// would have produced with no exception at all), which is how every
// exception is matched up to the occurrence it overrides even after
// startAt itself has been overridden. `cancelled` means this occurrence
// never renders at all; otherwise every non-null field here replaces the
// series' own for this occurrence only.
export type CalendarEventExceptionRecord = {
  originalStartAt: Date;
  cancelled: boolean;
  title: string | null;
  description: string | null;
  link: string | null;
  phoneNumber: string | null;
  location: string | null;
  startAt: Date | null;
  endAt: Date | null;
  color: string | null;
};

export type CalendarEventRecord = {
  id: string;
  title: string;
  description: string | null;
  link: string | null;
  phoneNumber: string | null;
  location: string | null;
  startAt: Date;
  endAt: Date;
  allDay: boolean;
  color: string;
  scope: "AGENCY" | "PERSONAL";
  ownerId: string | null;
  // Only meaningful for an AGENCY event — which named Calendar it's filed
  // under (see the Calendar model's own doc comment). Null means the
  // built-in "Agency" calendar. Always null for a PERSONAL event.
  calendarId: string | null;
  // Display name of the above — "Agency" when calendarId is null (AGENCY
  // scope) or "My Events" (PERSONAL scope), otherwise the named Calendar's
  // own name. Resolved server-side (see lib/calendarEvents.ts) so neither
  // the widget nor this file needs its own copy of that fallback logic.
  calendarName: string;
  // Who created it, for display in the details modal — null for an event
  // whose creator account no longer exists.
  createdByName: string | null;
  recurrenceRule: RecurrenceRule | null;
  recurrenceEndAt: Date | null;
  // Only ever non-empty for a recurring event — see
  // CalendarEventExceptionRecord above.
  exceptions: CalendarEventExceptionRecord[];
};

export type CalendarOccurrence = CalendarEventRecord & {
  occurrenceStart: Date;
  occurrenceEnd: Date;
  // A recurring event's own `id` repeats across every occurrence — this is
  // what's actually unique per rendered block (React keys, "which block did
  // they click").
  occurrenceKey: string;
  // This occurrence's own series-math startAt, ignoring any override —
  // always equal to occurrenceStart unless this occurrence has been
  // individually edited. Editing or skipping a single occurrence is always
  // keyed off THIS value (see CalendarEventExceptionRecord), never
  // occurrenceStart, so re-editing an already-overridden occurrence finds
  // the same exception row instead of creating a second one.
  originalOccurrenceStart: Date;
  // Whether a per-occurrence override (not a skip — those never reach this
  // far) is currently applied to this specific occurrence.
  isOverridden: boolean;
};

/** One step forward along `rule` from `date`, keeping its time-of-day.
 *  `anchorDay` is the series' own original day-of-month (from its very
 *  first occurrence) — Monthly/Yearly always clamp back to that day, not
 *  whatever day the previous (possibly already-clamped) occurrence landed
 *  on, so "the 31st of every month" is Jan 31 -> Feb 28 -> Mar 31, not
 *  Jan 31 -> Feb 28 -> Mar 28. A month with no such day (Feb 30th) lands on
 *  that month's last day instead of being skipped — simplest reasonable
 *  behavior, no universal right answer for this case. */
function stepDate(date: Date, rule: RecurrenceRule, anchorDay: number): Date {
  const d = new Date(date);
  switch (rule) {
    case "DAILY":
      d.setDate(d.getDate() + 1);
      return d;
    case "WEEKDAYS":
      do {
        d.setDate(d.getDate() + 1);
      } while (d.getDay() === 0 || d.getDay() === 6);
      return d;
    case "WEEKLY":
      d.setDate(d.getDate() + 7);
      return d;
    case "BIWEEKLY":
      d.setDate(d.getDate() + 14);
      return d;
    case "MONTHLY": {
      d.setDate(1);
      d.setMonth(d.getMonth() + 1);
      const daysInTarget = new Date(
        d.getFullYear(),
        d.getMonth() + 1,
        0,
      ).getDate();
      d.setDate(Math.min(anchorDay, daysInTarget));
      return d;
    }
    case "YEARLY": {
      d.setDate(1);
      d.setFullYear(d.getFullYear() + 1);
      const daysInTarget = new Date(
        d.getFullYear(),
        d.getMonth() + 1,
        0,
      ).getDate();
      d.setDate(Math.min(anchorDay, daysInTarget));
      return d;
    }
  }
}

/** Expands every event into the occurrence(s) of it that overlap
 *  [rangeStart, rangeEnd) — a non-recurring event is either in range or it
 *  isn't; a recurring one repeats on its own rule from `startAt` (same
 *  time of day, and day-of-week/month where the rule cares) until
 *  `recurrenceEndAt`, or forever if that's null. Steps with the viewer's
 *  own local calendar (setDate/setMonth/setFullYear), not fixed millisecond
 *  jumps, so Monthly/Yearly land on the right calendar date and Daily/
 *  Weekly/Biweekly stay on their original time-of-day across a DST change
 *  instead of drifting an hour. */
export function expandOccurrences(
  events: CalendarEventRecord[],
  rangeStart: Date,
  rangeEnd: Date,
): CalendarOccurrence[] {
  const result: CalendarOccurrence[] = [];

  for (const event of events) {
    const duration = event.endAt.getTime() - event.startAt.getTime();

    if (!event.recurrenceRule) {
      if (event.startAt < rangeEnd && event.endAt > rangeStart) {
        result.push({
          ...event,
          occurrenceStart: event.startAt,
          occurrenceEnd: event.endAt,
          occurrenceKey: event.id,
          originalOccurrenceStart: event.startAt,
          isOverridden: false,
        });
      }
      continue;
    }

    // Keyed by the series-math startAt each exception overrides (its own
    // ms timestamp) — exactly what this loop computes for `occurrenceStart`
    // below before any override is applied.
    const exceptionsByOriginalStart = new Map(
      event.exceptions.map((ex) => [ex.originalStartAt.getTime(), ex]),
    );

    const anchorDay = event.startAt.getDate();
    const seriesEndMs = event.recurrenceEndAt?.getTime() ?? Infinity;

    // Fast-forward to the first candidate occurrence that could still
    // overlap rangeStart (never before the series' own start, even if
    // rangeStart precedes it) — bounded by realistic calendar spans, so a
    // plain step loop (rather than a closed-form jump, which Monthly/
    // Yearly can't express as a fixed millisecond stride anyway) stays
    // cheap enough to run on every month/week navigation.
    let occurrenceStart = event.startAt;
    while (
      occurrenceStart.getTime() + duration <= rangeStart.getTime() &&
      occurrenceStart.getTime() <= seriesEndMs
    ) {
      occurrenceStart = stepDate(
        occurrenceStart,
        event.recurrenceRule,
        anchorDay,
      );
    }

    while (
      occurrenceStart.getTime() < rangeEnd.getTime() &&
      occurrenceStart.getTime() <= seriesEndMs
    ) {
      const originalOccurrenceStart = occurrenceStart;
      const exception = exceptionsByOriginalStart.get(occurrenceStart.getTime());

      if (exception?.cancelled) {
        occurrenceStart = stepDate(occurrenceStart, event.recurrenceRule, anchorDay);
        continue;
      }

      const effectiveStart = exception?.startAt ?? occurrenceStart;
      const effectiveEnd =
        exception?.endAt ?? new Date(effectiveStart.getTime() + duration);

      if (effectiveStart < rangeEnd && effectiveEnd > rangeStart) {
        result.push({
          ...event,
          ...(exception
            ? {
                title: exception.title ?? event.title,
                description: exception.description ?? event.description,
                link: exception.link ?? event.link,
                phoneNumber: exception.phoneNumber ?? event.phoneNumber,
                location: exception.location ?? event.location,
                color: exception.color ?? event.color,
              }
            : null),
          occurrenceStart: effectiveStart,
          occurrenceEnd: effectiveEnd,
          occurrenceKey: `${event.id}:${originalOccurrenceStart.toISOString()}`,
          originalOccurrenceStart,
          isOverridden: !!exception,
        });
      }
      occurrenceStart = stepDate(
        occurrenceStart,
        event.recurrenceRule,
        anchorDay,
      );
    }
  }

  return result.sort(
    (a, b) => a.occurrenceStart.getTime() - b.occurrenceStart.getTime(),
  );
}

/** Midnight (local) on the Monday on/before `date` — matches the reference
 *  Google Calendar screenshots this widget's layout is modeled on (both the
 *  week view and the month grid headers run Mon-Sun there). */
export function startOfWeek(date: Date): Date {
  const d = new Date(date.getFullYear(), date.getMonth(), date.getDate());
  d.setDate(d.getDate() - ((d.getDay() + 6) % 7));
  return d;
}

export function addDays(date: Date, days: number): Date {
  const d = new Date(date);
  d.setDate(d.getDate() + days);
  return d;
}

export function startOfDay(date: Date): Date {
  return new Date(date.getFullYear(), date.getMonth(), date.getDate());
}

export function isSameDay(a: Date, b: Date): boolean {
  return (
    a.getFullYear() === b.getFullYear() &&
    a.getMonth() === b.getMonth() &&
    a.getDate() === b.getDate()
  );
}

// No timeZone parameter here on purpose — every Date this module's
// functions ever receive has already been shifted into the viewer's
// chosen zone once, at the one point real instants enter the Calendar
// (see lib/timeZoneMath.ts's shiftToZone, used in CalendarWidget).
// Reading `date`'s own local fields, same as always, is what's actually
// correct post-shift; threading a second timeZone through here would
// double-convert it.
export function formatTime(date: Date): string {
  return date.toLocaleTimeString("en-US", {
    hour: "numeric",
    minute: "2-digit",
  });
}

export function formatEventRange(start: Date, end: Date): string {
  return `${formatTime(start)} – ${formatTime(end)}`;
}

// A 31-day month starting on a Friday, Saturday, or Sunday needs a full 6
// rows to show its last day or two (e.g. the 1st on a Sunday puts the 30th
// and 31st in the 6th row's Mon/Tue) — 5 isn't enough to guarantee the
// whole month is ever visible, so this stays at 6 despite the extra row of
// scrolling that costs on months that don't need it.
export const MONTH_GRID_WEEKS = 6;

/** The 6-row grid a month view actually renders — Monday of the week
 *  containing the 1st, padded to a full 6*7 days so every month renders
 *  the same fixed-height grid regardless of how many weeks it spans. */
export function monthGridRange(monthAnchor: Date): { start: Date; end: Date } {
  const firstOfMonth = new Date(
    monthAnchor.getFullYear(),
    monthAnchor.getMonth(),
    1,
  );
  const start = startOfWeek(firstOfMonth);
  const end = addDays(start, MONTH_GRID_WEEKS * 7);
  return { start, end };
}
