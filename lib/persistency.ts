// Monthly Producer Bonus's "6 Month Persistency" payout multiplier — the
// agency's own official chart gives the bands below and the 85% new-agent
// flat rate verbatim. The persistency PERCENTAGE computation itself (which
// policies count, over what window) is this app's own interpretation of
// standard "6-month persistency" — the share of a seasoned cohort still in
// force — not independently confirmed against whatever method the agency's
// back-office actually uses, so flag it if a number doesn't match their
// records.
import { subMonths } from "date-fns";

export const NEW_AGENT_PERSISTENCY_RATE = 0.85;

export function persistencyPayoutRate(persistencyPct: number | null): number {
  if (persistencyPct === null) return NEW_AGENT_PERSISTENCY_RATE;
  if (persistencyPct <= 70) return 0.5;
  if (persistencyPct < 75) return 0.65;
  if (persistencyPct < 80) return 0.75;
  if (persistencyPct < 85) return 0.85;
  if (persistencyPct < 90) return 0.95;
  return 1;
}

/** Policies issued 6-12 months ago have all had the chance to reach the
 *  6-month mark one way or the other — the cohort the persistency
 *  percentage is computed over. */
export function persistencyCohortWindow(now: Date = new Date()): { start: Date; end: Date } {
  return { start: subMonths(now, 12), end: subMonths(now, 6) };
}

/** null means "not enough seasoned history yet" — the agent is within
 *  their first 6 months, so the caller should fall back to the flat
 *  NEW_AGENT_PERSISTENCY_RATE per the chart's own footnote. Uses each
 *  policy's CURRENT status as a proxy for "still in force at 6 months"
 *  (we don't track exactly when within a policy's life it charged back). */
export function computePersistencyPct(
  cohort: { status: "ISSUED" | "CHARGEBACK" | "SUBMITTED" }[],
): number | null {
  const seasoned = cohort.filter((p) => p.status === "ISSUED" || p.status === "CHARGEBACK");
  if (seasoned.length === 0) return null;
  const retained = seasoned.filter((p) => p.status !== "CHARGEBACK").length;
  return (retained / seasoned.length) * 100;
}
