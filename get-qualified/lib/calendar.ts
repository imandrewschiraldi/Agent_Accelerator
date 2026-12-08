import "server-only";
import { googleCalendar } from "@/lib/sheets/google";
import { localParts, parseHHMM, zonedTime } from "@/lib/time";
import type { OfferedSlot } from "@/lib/ai";
import type { Agent } from "@/lib/types";

// Open call times on an agent's Google Calendar, for the AI to offer and book.
// The agent shares their calendar with the company service account.

type CalAgent = Pick<Agent, "id" | "org_id" | "full_name" | "google_calendar_id" | "meeting_minutes" | "booking_day_start" | "booking_day_end">;

const API = "https://www.googleapis.com/calendar/v3";

interface Busy {
  start: string;
  end: string;
}

async function busyTimes(agent: CalAgent, from: Date, to: Date): Promise<Busy[]> {
  const res = await googleCalendar<{ calendars: Record<string, { busy?: Busy[]; errors?: { reason: string }[] }> }>(
    agent.org_id,
    `${API}/freeBusy`,
    { method: "POST", body: { timeMin: from.toISOString(), timeMax: to.toISOString(), items: [{ id: agent.google_calendar_id }] } },
  );
  const cal = res.calendars[agent.google_calendar_id!];
  if (!cal || cal.errors?.length) {
    throw new Error(`Google Calendar: ${cal?.errors?.[0]?.reason ?? "calendar not found"}. Check the calendar ID and that it's shared with the service account.`);
  }
  return cal.busy ?? [];
}

function label(start: Date, leadTz: string) {
  return new Intl.DateTimeFormat("en-US", {
    timeZone: leadTz, weekday: "short", month: "short", day: "numeric", hour: "numeric", minute: "2-digit", timeZoneName: "short",
  }).format(start);
}

/**
 * Up to `max` open slots over the next few business days, in the agent's
 * booking hours (org time zone), at least two hours out, labeled in the
 * lead's time zone. Spread across days so the AI can offer a choice.
 */
export async function openSlots(agent: CalAgent, orgTz: string, leadTz: string, max = 6): Promise<OfferedSlot[]> {
  if (!agent.google_calendar_id) return [];
  const minutes = agent.meeting_minutes || 15;
  const startHM = parseHHMM(agent.booking_day_start);
  const endHM = parseHHMM(agent.booking_day_end);
  const earliest = Date.now() + 2 * 3600_000;

  // The next 3 business days (today counts if there's time left).
  const days: { y: number; m: number; d: number }[] = [];
  for (let i = 0; days.length < 3 && i < 10; i++) {
    const p = localParts(new Date(Date.now() + i * 86_400_000), orgTz);
    if (p.weekday === 0 || p.weekday === 6) continue;
    days.push({ y: p.year, m: p.month, d: p.day });
  }
  if (!days.length) return [];
  const windowStart = zonedTime(days[0].y, days[0].m, days[0].d, startHM.hour, startHM.minute, orgTz);
  const last = days[days.length - 1];
  const windowEnd = zonedTime(last.y, last.m, last.d, endHM.hour, endHM.minute, orgTz);
  const busy = (await busyTimes(agent, windowStart, windowEnd)).map((b) => [Date.parse(b.start), Date.parse(b.end)] as const);

  const perDay: Date[][] = days.map((day) => {
    const out: Date[] = [];
    let t = zonedTime(day.y, day.m, day.d, startHM.hour, startHM.minute, orgTz).getTime();
    const end = zonedTime(day.y, day.m, day.d, endHM.hour, endHM.minute, orgTz).getTime();
    for (; t + minutes * 60_000 <= end; t += 30 * 60_000) {
      if (t < earliest) continue;
      const slotEnd = t + minutes * 60_000;
      if (busy.some(([bs, be]) => bs < slotEnd && be > t)) continue;
      out.push(new Date(t));
    }
    return out;
  });

  // Take morning and afternoon picks from each day, round-robin, up to max.
  const picks: Date[] = [];
  const spread = perDay.map((list) => {
    if (list.length <= 2) return list;
    const am = list.find((x) => localParts(x, orgTz).hour < 12);
    const pm = list.find((x) => localParts(x, orgTz).hour >= 13);
    return [am ?? list[0], pm ?? list[list.length - 1]].filter((v, i, a) => a.indexOf(v) === i);
  });
  for (let round = 0; picks.length < max && round < 2; round++) {
    for (const list of spread) if (list[round] && picks.length < max) picks.push(list[round]);
  }
  picks.sort((a, b) => a.getTime() - b.getTime());
  return picks.map((start) => ({ id: start.toISOString(), label: label(start, leadTz) }));
}

/** Creates the event on the agent's calendar. Re-checks that the slot is still free. */
export async function bookSlot(
  agent: CalAgent,
  start: Date,
  details: { title: string; description: string },
): Promise<{ eventId: string; end: Date }> {
  const end = new Date(start.getTime() + (agent.meeting_minutes || 15) * 60_000);
  const busy = await busyTimes(agent, start, end);
  if (busy.some((b) => Date.parse(b.start) < end.getTime() && Date.parse(b.end) > start.getTime())) {
    throw new Error("That time was just taken.");
  }
  const event = await googleCalendar<{ id: string }>(
    agent.org_id,
    `${API}/calendars/${encodeURIComponent(agent.google_calendar_id!)}/events`,
    {
      method: "POST",
      body: {
        summary: details.title,
        description: details.description,
        start: { dateTime: start.toISOString() },
        end: { dateTime: end.toISOString() },
        reminders: { useDefault: true },
      },
    },
  );
  return { eventId: event.id, end };
}

/** For the AI Agent page: checks the calendar is shared and readable. */
export async function testCalendar(agent: CalAgent) {
  const now = new Date();
  await busyTimes(agent, now, new Date(now.getTime() + 86_400_000));
}
