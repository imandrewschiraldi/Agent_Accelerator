import { db } from "@/lib/db";
import { wallDateTimeToInstant } from "@/lib/timeZoneMath";

const SLOT_MINUTES = 30;
/** Fixed candidate times within each half of day, in the contact's own
 *  local time — not a real scheduling-optimization pass, just the two
 *  concrete times per period the booking script needs to offer. */
const MORNING_HOURS = [10, 11];
const AFTERNOON_HOURS = [13, 14.5];
const MAX_DAYS_AHEAD = 5;

export type OfferedSlot = { start: Date; end: Date; period: "morning" | "afternoon" };

function isBusinessDay(date: Date): boolean {
  const day = date.getDay();
  return day >= 1 && day <= 5;
}

function overlaps(aStart: Date, aEnd: Date, bStart: Date, bEnd: Date): boolean {
  return aStart < bEnd && bStart < aEnd;
}

/** Finds up to 2 morning + 2 afternoon open half-hour slots for the agent,
 *  starting tomorrow and scanning forward up to MAX_DAYS_AHEAD business
 *  days, skipping any slot that conflicts with an existing CalendarEvent
 *  (personal or agency) — the AI never proposes a time without this check
 *  having run first. Times are computed in the contact's own local time
 *  (not the agent's), since that's who's picking a convenient time to
 *  talk; the agent's calendar has no timezone of its own stored anywhere
 *  in this app to use instead. */
export async function findOfferedSlots(agentUserId: string, contactTimeZone: string): Promise<OfferedSlot[]> {
  const windowStart = new Date();
  const windowEnd = new Date();
  windowEnd.setDate(windowEnd.getDate() + MAX_DAYS_AHEAD + 1);

  const existing = await db.calendarEvent.findMany({
    where: {
      OR: [{ ownerId: agentUserId, scope: "PERSONAL" }, { scope: "AGENCY" }],
      startAt: { lt: windowEnd },
      endAt: { gt: windowStart },
    },
    select: { startAt: true, endAt: true },
  });

  const slots: OfferedSlot[] = [];
  for (let dayOffset = 1; dayOffset <= MAX_DAYS_AHEAD && slots.length < 4; dayOffset++) {
    const day = new Date();
    day.setDate(day.getDate() + dayOffset);
    if (!isBusinessDay(day)) continue;

    for (const [period, hours] of [["morning", MORNING_HOURS], ["afternoon", AFTERNOON_HOURS]] as const) {
      for (const hour of hours) {
        const start = wallDateTimeToInstant(
          day.getFullYear(),
          day.getMonth(),
          day.getDate(),
          Math.floor(hour),
          hour % 1 === 0 ? 0 : 30,
          contactTimeZone,
        );
        const end = new Date(start.getTime() + SLOT_MINUTES * 60 * 1000);
        if (start <= new Date()) continue;
        const conflict = existing.some((e) => overlaps(start, end, e.startAt, e.endAt));
        if (!conflict) slots.push({ start, end, period });
      }
    }
  }
  return slots;
}
