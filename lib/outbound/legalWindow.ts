import { shiftToZone } from "@/lib/timeZoneMath";
import { getStateTimeZone } from "@/lib/outbound/stateTimeZones";

/** TCPA-style floor — 8am–9pm in the recipient's own local time, every day
 *  of the week — enforced on every outbound send regardless of campaign
 *  settings or message kind. A campaign's own sendStartHour/sendEndHour/
 *  sendDays (narrower, agent-chosen) sit on top of this; an agent can
 *  never configure something that sends outside this floor. */
const LEGAL_START_HOUR = 8;
const LEGAL_END_HOUR = 21;

function localHourAndDay(when: Date, state: string | null | undefined): { hour: number; day: number } {
  const local = shiftToZone(when, getStateTimeZone(state));
  return { hour: local.getHours(), day: local.getDay() };
}

export function isWithinLegalWindow(when: Date, state: string | null | undefined): boolean {
  const { hour } = localHourAndDay(when, state);
  return hour >= LEGAL_START_HOUR && hour < LEGAL_END_HOUR;
}

/** Combines the legal floor with a campaign's own narrower window (hours
 *  + allowed weekdays). The campaign's hours are clamped into the legal
 *  floor rather than trusted outright, so a misconfigured campaign (say,
 *  sendStartHour 6) still can't send before 8am local. */
export function isWithinCampaignWindow(
  when: Date,
  state: string | null | undefined,
  campaign: { sendStartHour: number; sendEndHour: number; sendDays: number[] },
): boolean {
  const { hour, day } = localHourAndDay(when, state);
  if (!campaign.sendDays.includes(day)) return false;
  const startHour = Math.max(campaign.sendStartHour, LEGAL_START_HOUR);
  const endHour = Math.min(campaign.sendEndHour, LEGAL_END_HOUR);
  return hour >= startHour && hour < endHour;
}

/** The next instant (hour granularity) at or after `from` that satisfies
 *  isWithinCampaignWindow — used to push a blocked queue item forward
 *  instead of leaving it stuck at a past scheduledFor. Scans forward up to
 *  8 days so an all-days-disabled campaign doesn't loop forever; such a
 *  campaign is misconfigured and the caller should surface that, not spin. */
export function nextWindowStart(
  from: Date,
  state: string | null | undefined,
  campaign: { sendStartHour: number; sendEndHour: number; sendDays: number[] },
): Date | null {
  const candidate = new Date(from);
  candidate.setMinutes(0, 0, 0);
  for (let i = 0; i < 24 * 8; i++) {
    candidate.setHours(candidate.getHours() + 1);
    if (isWithinCampaignWindow(candidate, state, campaign)) return candidate;
  }
  return null;
}
