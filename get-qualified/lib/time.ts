// Time-zone math without extra dependencies (Intl only).

const STATE_TZ: Record<string, string> = {
  AL: "America/Chicago", AK: "America/Anchorage", AZ: "America/Phoenix", AR: "America/Chicago",
  CA: "America/Los_Angeles", CO: "America/Denver", CT: "America/New_York", DE: "America/New_York",
  DC: "America/New_York", FL: "America/New_York", GA: "America/New_York", HI: "Pacific/Honolulu",
  ID: "America/Boise", IL: "America/Chicago", IN: "America/Indiana/Indianapolis", IA: "America/Chicago",
  KS: "America/Chicago", KY: "America/New_York", LA: "America/Chicago", ME: "America/New_York",
  MD: "America/New_York", MA: "America/New_York", MI: "America/Detroit", MN: "America/Chicago",
  MS: "America/Chicago", MO: "America/Chicago", MT: "America/Denver", NE: "America/Chicago",
  NV: "America/Los_Angeles", NH: "America/New_York", NJ: "America/New_York", NM: "America/Denver",
  NY: "America/New_York", NC: "America/New_York", ND: "America/Chicago", OH: "America/New_York",
  OK: "America/Chicago", OR: "America/Los_Angeles", PA: "America/New_York", RI: "America/New_York",
  SC: "America/New_York", SD: "America/Chicago", TN: "America/Chicago", TX: "America/Chicago",
  UT: "America/Denver", VT: "America/New_York", VA: "America/New_York", WA: "America/Los_Angeles",
  WV: "America/New_York", WI: "America/Chicago", WY: "America/Denver", PR: "America/Puerto_Rico",
};

const STATE_NAMES: Record<string, string> = {
  alabama: "AL", alaska: "AK", arizona: "AZ", arkansas: "AR", california: "CA", colorado: "CO",
  connecticut: "CT", delaware: "DE", "district of columbia": "DC", florida: "FL", georgia: "GA",
  hawaii: "HI", idaho: "ID", illinois: "IL", indiana: "IN", iowa: "IA", kansas: "KS", kentucky: "KY",
  louisiana: "LA", maine: "ME", maryland: "MD", massachusetts: "MA", michigan: "MI", minnesota: "MN",
  mississippi: "MS", missouri: "MO", montana: "MT", nebraska: "NE", nevada: "NV", "new hampshire": "NH",
  "new jersey": "NJ", "new mexico": "NM", "new york": "NY", "north carolina": "NC", "north dakota": "ND",
  ohio: "OH", oklahoma: "OK", oregon: "OR", pennsylvania: "PA", "rhode island": "RI",
  "south carolina": "SC", "south dakota": "SD", tennessee: "TN", texas: "TX", utah: "UT", vermont: "VT",
  virginia: "VA", washington: "WA", "west virginia": "WV", wisconsin: "WI", wyoming: "WY", "puerto rico": "PR",
};

export function normalizeState(input: unknown): string | null {
  if (!input) return null;
  const s = String(input).trim();
  if (/^[A-Za-z]{2}$/.test(s) && STATE_TZ[s.toUpperCase()]) return s.toUpperCase();
  return STATE_NAMES[s.toLowerCase()] ?? null;
}

export function tzForState(state: string | null | undefined, fallback: string): string {
  return (state && STATE_TZ[state]) || fallback;
}

export interface LocalParts {
  year: number;
  month: number;
  day: number;
  hour: number;
  minute: number;
  weekday: number; // 0 = Sunday
}

export function localParts(date: Date, timeZone: string): LocalParts {
  const fmt = new Intl.DateTimeFormat("en-US", {
    timeZone,
    year: "numeric",
    month: "numeric",
    day: "numeric",
    hour: "numeric",
    minute: "numeric",
    weekday: "short",
    hourCycle: "h23",
  });
  const p: Record<string, string> = {};
  for (const part of fmt.formatToParts(date)) p[part.type] = part.value;
  const weekdays = ["Sun", "Mon", "Tue", "Wed", "Thu", "Fri", "Sat"];
  return {
    year: Number(p.year),
    month: Number(p.month),
    day: Number(p.day),
    hour: Number(p.hour),
    minute: Number(p.minute),
    weekday: weekdays.indexOf(p.weekday),
  };
}

/** The UTC instant at which the wall-clock time y-m-d h:mi occurs in timeZone. */
export function zonedTime(year: number, month: number, day: number, hour: number, minute: number, timeZone: string): Date {
  const asUtc = Date.UTC(year, month - 1, day, hour, minute);
  let guess = asUtc;
  for (let i = 0; i < 2; i++) {
    const p = localParts(new Date(guess), timeZone);
    const shown = Date.UTC(p.year, p.month - 1, p.day, p.hour, p.minute);
    guess += asUtc - shown;
  }
  return new Date(guess);
}

export function parseHHMM(value: string): { hour: number; minute: number } {
  const [h, m] = value.split(":").map(Number);
  return { hour: Number.isFinite(h) ? h : 10, minute: Number.isFinite(m) ? m : 30 };
}

/** Local calendar date string (YYYY-MM-DD) in timeZone. */
export function localDateKey(date: Date, timeZone: string): string {
  const p = localParts(date, timeZone);
  return `${p.year}-${String(p.month).padStart(2, "0")}-${String(p.day).padStart(2, "0")}`;
}

/**
 * The org's send time `businessDays` business days after `from` (0 = today
 * if it's a business day, otherwise the next one).
 */
export function businessDayAt(from: Date, businessDays: number, hhmm: string, timeZone: string): Date {
  const { hour, minute } = parseHHMM(hhmm);
  const start = localParts(from, timeZone);
  // Walk calendar days at local noon to avoid DST edges.
  let cursor = zonedTime(start.year, start.month, start.day, 12, 0, timeZone);
  let remaining = businessDays;
  const isBusiness = (d: Date) => {
    const wd = localParts(d, timeZone).weekday;
    return wd !== 0 && wd !== 6;
  };
  while (!isBusiness(cursor)) cursor = new Date(cursor.getTime() + 86_400_000);
  while (remaining > 0) {
    cursor = new Date(cursor.getTime() + 86_400_000);
    if (isBusiness(cursor)) remaining--;
  }
  const p = localParts(cursor, timeZone);
  return zonedTime(p.year, p.month, p.day, hour, minute, timeZone);
}

/** True if `date` falls inside the allowed texting window in timeZone. */
export function inSendWindow(date: Date, timeZone: string, quietStart: number, quietEnd: number): boolean {
  const { hour } = localParts(date, timeZone);
  return hour >= quietEnd && hour < quietStart;
}

/** Next instant (>= date) inside the texting window. */
export function nextSendWindow(date: Date, timeZone: string, quietStart: number, quietEnd: number): Date {
  if (inSendWindow(date, timeZone, quietStart, quietEnd)) return date;
  const p = localParts(date, timeZone);
  let target = zonedTime(p.year, p.month, p.day, quietEnd, 0, timeZone);
  if (target.getTime() <= date.getTime()) {
    const tomorrow = localParts(new Date(date.getTime() + 86_400_000), timeZone);
    target = zonedTime(tomorrow.year, tomorrow.month, tomorrow.day, quietEnd, 0, timeZone);
  }
  return target;
}

/** The hours a campaign may text, kept inside the company's legal window. */
export function campaignHours(startHour: number, endHour: number, quietStart: number, quietEnd: number) {
  const start = Math.max(startHour, quietEnd);
  const end = Math.min(endHour, quietStart);
  return end > start ? { start, end } : { start: quietEnd, end: quietStart };
}

/**
 * Next instant (>= date) a campaign may text a lead in timeZone: inside its
 * hours (already clamped by campaignHours) and on one of its days (0 = Sunday).
 */
export function nextCampaignWindow(date: Date, timeZone: string, hours: { start: number; end: number }, days: number[]): Date {
  const allowed = days.length ? new Set(days) : new Set([0, 1, 2, 3, 4, 5, 6]);
  const now = localParts(date, timeZone);
  let noon = zonedTime(now.year, now.month, now.day, 12, 0, timeZone);
  for (let i = 0; i < 8; i++) {
    const p = localParts(noon, timeZone);
    if (allowed.has(p.weekday)) {
      const open = zonedTime(p.year, p.month, p.day, hours.start, 0, timeZone);
      const close = zonedTime(p.year, p.month, p.day, hours.end, 0, timeZone);
      if (date < open) return open;
      if (date < close) return date;
    }
    noon = new Date(noon.getTime() + 86_400_000);
  }
  return date;
}
