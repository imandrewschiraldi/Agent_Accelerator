import { differenceInCalendarMonths, startOfMonth } from "date-fns";
import { db } from "@/lib/db";
import { sendPushToUser } from "@/lib/push";
import { parseCompLevelNumber } from "@/lib/commission";

// The Pinnacle Personal Volume track (individual producers, before the
// Director+ Team Volume leadership track) — straight off the agency's own
// promotional chart. Each level's `nextThreshold` is the monthly issued AP
// required to reach the NEXT level up; Elite Producer (90%) has none here
// since everything above it (Director and up) requires a team-volume
// threshold AND specific downline team composition (e.g. "2 Directors",
// "1 AMB + 1 EMD + 1 SD + 5 D") — tracking that needs each agent's own
// current title, which this app doesn't store yet, so that half of the
// chart is deliberately out of scope for this alert until that exists.
export const PERSONAL_VOLUME_LADDER = [
  { pct: 70, label: "Associate", nextLabel: "Junior Associate", nextThreshold: 10000 },
  { pct: 75, label: "Junior Associate", nextLabel: "Senior Associate", nextThreshold: 15000 },
  { pct: 80, label: "Senior Associate", nextLabel: "Top Producer", nextThreshold: 20000 },
  { pct: 85, label: "Top Producer", nextLabel: "Elite Producer", nextThreshold: 25000 },
  { pct: 90, label: "Elite Producer", nextLabel: null, nextThreshold: null },
] as const;

const ALERT_PCTS = [90, 100] as const;
const MIN_MONTHS_ACTIVE = 3;

function yearMonthKey(date: Date) {
  return `${date.getFullYear()}-${String(date.getMonth() + 1).padStart(2, "0")}`;
}

/**
 * Alerts an agent at 90% and 100% of the monthly issued AP needed to reach
 * their next Personal Volume comp level, once they've been active 3+
 * months (per the agency's own stated rule — a brand-new agent's
 * low/partial first months shouldn't trigger this). This is an alert only;
 * it never changes compLevel itself — an admin/manager still promotes the
 * agent by hand (Hierarchy drill-down or the admin Agents page) once
 * they've actually qualified.
 */
export async function checkAndAlertPromotionThreshold(userId: string, now: Date = new Date()) {
  const user = await db.user.findUnique({
    where: { id: userId },
    select: { compLevel: true, createdAt: true, onFreeLeads: true },
  });
  if (!user) return;
  // The 3-month hold only applies to agents working the agency's free
  // Vault-assigned leads — someone buying/sourcing their own (started at a
  // higher comp level already) has no minimum tenure at all.
  if (user.onFreeLeads && differenceInCalendarMonths(now, user.createdAt) < MIN_MONTHS_ACTIVE) return;

  const currentPct = parseCompLevelNumber(user.compLevel);
  const rung = PERSONAL_VOLUME_LADDER.find((r) => r.pct === currentPct);
  if (!rung || !rung.nextThreshold) return; // unknown level, or already at/above Elite Producer

  const monthStart = startOfMonth(now);
  const { _sum } = await db.policy.aggregate({
    where: { agentId: userId, status: "ISSUED", issuedAt: { gte: monthStart } },
    _sum: { annualPremium: true },
  });
  const monthlyIssuedAP = Number(_sum.annualPremium ?? 0);
  const progress = monthlyIssuedAP / rung.nextThreshold;

  const yearMonth = yearMonthKey(now);
  for (const alertPct of ALERT_PCTS) {
    if (progress < alertPct / 100) continue;

    const alreadySent = await db.promotionThresholdAlert.findUnique({
      where: { userId_yearMonth_pct: { userId, yearMonth, pct: alertPct } },
    });
    if (alreadySent) continue;

    await db.promotionThresholdAlert.create({ data: { userId, yearMonth, pct: alertPct } });
    await db.notification.create({
      data: {
        userId,
        type: "PROMOTION_THRESHOLD",
        payload: { count: alertPct, moduleName: rung.nextLabel ?? undefined, milestone: rung.nextThreshold },
      },
    });
    const body =
      alertPct >= 100
        ? `You've hit $${rung.nextThreshold.toLocaleString()} in issued AP this month — you qualify for ${rung.nextLabel}!`
        : `You're at ${Math.round(progress * 100)}% of the $${rung.nextThreshold.toLocaleString()} needed for ${rung.nextLabel} this month.`;
    await sendPushToUser(userId, { title: "Promotion Pace Check", body, url: "/dashboard" });
  }
}
