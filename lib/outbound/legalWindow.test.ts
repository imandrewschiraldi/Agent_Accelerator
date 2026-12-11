import { describe, expect, it } from "vitest";
import { isWithinCampaignWindow, isWithinLegalWindow, nextWindowStart } from "@/lib/outbound/legalWindow";

// Fixed instants, all 10am/1am/10pm Eastern on the same UTC calendar day
// (no midnight crossing), so a UTC getDay() reads the same as the
// recipient's own local weekday — lets the campaign-window tests below
// derive sendDays from the instant itself rather than hardcoding a
// specific day of the week that could silently drift as "today" changes.
const midday = new Date("2027-01-15T15:00:00Z"); // 10am EST
const earlyMorning = new Date("2027-01-15T06:00:00Z"); // 1am EST
const lateNight = new Date("2027-01-15T03:00:00Z"); // 10pm EST (prev. UTC day)

describe("isWithinLegalWindow", () => {
  it("is true at 10am in the recipient's own local time", () => {
    expect(isWithinLegalWindow(midday, "NY")).toBe(true);
  });

  it("is false before 8am local", () => {
    expect(isWithinLegalWindow(earlyMorning, "NY")).toBe(false);
  });

  it("is false after 9pm local", () => {
    expect(isWithinLegalWindow(lateNight, "NY")).toBe(false);
  });

  it("falls back to America/New_York for an unrecognized/missing state", () => {
    expect(isWithinLegalWindow(midday, null)).toBe(true);
    expect(isWithinLegalWindow(earlyMorning, "??")).toBe(false);
  });
});

describe("isWithinCampaignWindow", () => {
  const todayLocal = midday.getUTCDay();

  it("is true within the campaign's own hours on an allowed day", () => {
    const campaign = { sendStartHour: 9, sendEndHour: 18, sendDays: [todayLocal] };
    expect(isWithinCampaignWindow(midday, "NY", campaign)).toBe(true);
  });

  it("is false on a day not in sendDays", () => {
    const campaign = { sendStartHour: 9, sendEndHour: 18, sendDays: [(todayLocal + 1) % 7] };
    expect(isWithinCampaignWindow(midday, "NY", campaign)).toBe(false);
  });

  it("clamps a campaign's own start hour to the 8am legal floor", () => {
    const sevenAm = new Date("2027-01-15T12:00:00Z"); // 7am EST
    const campaign = { sendStartHour: 6, sendEndHour: 20, sendDays: [sevenAm.getUTCDay()] };
    // The campaign says 6am is fine, but the legal floor still blocks 7am.
    expect(isWithinCampaignWindow(sevenAm, "NY", campaign)).toBe(false);
  });
});

describe("nextWindowStart", () => {
  it("finds a later instant that actually satisfies the window", () => {
    const campaign = { sendStartHour: 9, sendEndHour: 18, sendDays: [0, 1, 2, 3, 4, 5, 6] };
    const next = nextWindowStart(earlyMorning, "NY", campaign);
    expect(next).not.toBeNull();
    expect(isWithinCampaignWindow(next!, "NY", campaign)).toBe(true);
    expect(next!.getTime()).toBeGreaterThan(earlyMorning.getTime());
  });

  it("returns null when no day is ever allowed", () => {
    const campaign = { sendStartHour: 9, sendEndHour: 18, sendDays: [] as number[] };
    expect(nextWindowStart(earlyMorning, "NY", campaign)).toBeNull();
  });
});
