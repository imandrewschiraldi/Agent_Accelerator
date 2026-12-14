import { differenceInCalendarMonths, startOfMonth } from "date-fns";
import { db } from "@/lib/db";
import { sendPushToUser } from "@/lib/push";
import { parseCompLevelNumber } from "@/lib/commission";
import { getFullDownlineIds } from "@/lib/orgTree";
import { notifyAllAdmins } from "@/lib/adminNotify";

// The agency's full Pinnacle promotional chart, Associate through Managing
// Partner, as one ordered ladder — kept in sync by hand with RANK_LADDER
// in lib/promotionRanks.ts (that file's own copy, used by the Promotion
// card; this one's used for threshold alerting). The Personal Volume track
// (Associate through Elite Producer) needs only a monthly personal
// issued-AP threshold. The Team Volume track (Director and up) needs a
// monthly team volume threshold (an agent's own monthly issued AP + their
// FULL downline's, every level) — some rungs also take a personal-volume
// alternative, a downline team-composition quota (counted "at this rank or
// higher," matched as distinct people per slot, never one person filling
// more than one slot), and/or special rules unique to that rung (Director's
// 5-writer minimum and $25K personal-pen cap).
type PersonalVolumeRung = { kind: "PV"; pct: number; label: string; threshold: number };
type TeamVolumeRung = {
  kind: "TV";
  pct: number;
  label: string;
  code: string;
  threshold: number;
  personalVolumeAlt?: number;
  writerMinimum?: number;
  personalPenCap?: number;
  requires: Record<string, number>;
};
type LadderRung = PersonalVolumeRung | TeamVolumeRung;

export const COMP_LADDER: LadderRung[] = [
  { kind: "PV", pct: 70, label: "Associate", threshold: 0 },
  { kind: "PV", pct: 75, label: "Junior Associate", threshold: 10000 },
  { kind: "PV", pct: 80, label: "Senior Associate", threshold: 15000 },
  { kind: "PV", pct: 85, label: "Top Producer", threshold: 20000 },
  { kind: "PV", pct: 90, label: "Elite Producer", threshold: 25000 },
  {
    kind: "TV",
    pct: 95,
    label: "Director",
    code: "D",
    threshold: 50000,
    personalVolumeAlt: 40000,
    writerMinimum: 5,
    personalPenCap: 25000,
    requires: {},
  },
  { kind: "TV", pct: 100, label: "Sales Director", code: "SD", threshold: 100000, personalVolumeAlt: 50000, requires: { D: 2 } },
  { kind: "TV", pct: 105, label: "Regional Sales Director", code: "RSD", threshold: 150000, personalVolumeAlt: 60000, requires: { D: 3 } },
  { kind: "TV", pct: 110, label: "National Sales Director", code: "NSD", threshold: 250000, personalVolumeAlt: 80000, requires: { SD: 1, D: 2 } },
  { kind: "TV", pct: 115, label: "Executive Marketing Director", code: "EMD", threshold: 350000, requires: { RSD: 1, SD: 1, D: 2 } },
  { kind: "TV", pct: 120, label: "Ambassador", code: "AMB", threshold: 500000, requires: { EMD: 1, RSD: 1, SD: 1, D: 1 } },
  { kind: "TV", pct: 125, label: "Presidential Council", code: "PC", threshold: 750000, requires: { EMD: 1, RSD: 1, SD: 1, D: 2 } },
  { kind: "TV", pct: 130, label: "Chairman Council", code: "CH", threshold: 1250000, requires: { AMB: 1, EMD: 1, SD: 1, NSD: 1 } },
  { kind: "TV", pct: 135, label: "Junior Partner", code: "JP", threshold: 2000000, requires: { AMB: 2, EMD: 2, SD: 2, D: 5 } },
  { kind: "TV", pct: 140, label: "Senior Partner", code: "SP", threshold: 2500000, requires: { AMB: 2, EMD: 3, SD: 2, D: 5 } },
  { kind: "TV", pct: 145, label: "Managing Partner", code: "MP", threshold: 3500000, requires: { AMB: 3, EMD: 3, SD: 3, D: 5 } },
];

const ALERT_PCTS = [90, 100] as const;
const MIN_MONTHS_ACTIVE = 3;

function yearMonthKey(date: Date) {
  return `${date.getFullYear()}-${String(date.getMonth() + 1).padStart(2, "0")}`;
}

function rankIndexForPct(pct: number | null): number {
  if (pct === null) return -1;
  return COMP_LADDER.findIndex((r) => r.pct === pct);
}

function rankIndexForCode(code: string): number {
  return COMP_LADDER.findIndex((r) => r.kind === "TV" && r.code === code);
}

/** Every level a downline member's rank qualifies at or above also counts
 *  toward a lower quota slot (an SD counts toward a "need 2 Directors"
 *  requirement) — but each quota slot still needs its OWN distinct person,
 *  never the same person filling two slots. Standard greedy bipartite
 *  match: hardest slot first, smallest-sufficient person from the pool. */
function teamRequirementStatus(requires: Record<string, number>, downlineRanks: number[]) {
  const slots = Object.entries(requires)
    .flatMap(([code, count]) => Array(count).fill(rankIndexForCode(code)))
    .sort((a, b) => b - a);
  const pool = [...downlineRanks].sort((a, b) => a - b);
  const missing: number[] = [];
  for (const slotRank of slots) {
    const idx = pool.findIndex((r) => r >= slotRank);
    if (idx === -1) {
      missing.push(slotRank);
    } else {
      pool.splice(idx, 1);
    }
  }
  return {
    met: missing.length === 0,
    missingLabels: missing.map((rank) => COMP_LADDER[rank]?.label ?? "a qualifying leader"),
  };
}

/**
 * Alerts an agent at 90% and 100% of what they need to reach their next
 * Pinnacle comp level — Personal Volume (Associate through Elite Producer)
 * or Team Volume (Director and up) — once they've been active 3+ months
 * (per the agency's own stated rule; skipped for an agent marked not on
 * free leads). This is an alert only; it never changes compLevel itself —
 * an admin/manager still promotes the agent by hand (Hierarchy drill-down
 * or the admin Agents page) once they've actually qualified.
 */
export async function checkAndAlertPromotionThreshold(userId: string, now: Date = new Date()) {
  const user = await db.user.findUnique({
    where: { id: userId },
    select: { name: true, compLevel: true, createdAt: true, onFreeLeads: true },
  });
  if (!user) return;
  if (user.onFreeLeads && differenceInCalendarMonths(now, user.createdAt) < MIN_MONTHS_ACTIVE) return;

  const currentIdx = rankIndexForPct(parseCompLevelNumber(user.compLevel));
  if (currentIdx === -1 || currentIdx === COMP_LADDER.length - 1) return; // unknown level, or already Managing Partner
  const nextRung = COMP_LADDER[currentIdx + 1];

  const monthStart = startOfMonth(now);
  let progress: number;
  let qualified: boolean;
  let extraStatus = "";

  if (nextRung.kind === "PV") {
    const { _sum } = await db.policy.aggregate({
      where: { agentId: userId, status: "ISSUED", issuedAt: { gte: monthStart } },
      _sum: { annualPremium: true },
    });
    const monthlyIssuedAP = Number(_sum.annualPremium ?? 0);
    progress = nextRung.threshold > 0 ? monthlyIssuedAP / nextRung.threshold : 1;
    qualified = progress >= 1;
  } else {
    const downlineIds = await getFullDownlineIds(userId);

    const [ownSum, downlineSum, downlineUsers, writerRows] = await Promise.all([
      db.policy.aggregate({
        where: { agentId: userId, status: "ISSUED", issuedAt: { gte: monthStart } },
        _sum: { annualPremium: true },
      }),
      downlineIds.length > 0
        ? db.policy.aggregate({
            where: { agentId: { in: downlineIds }, status: "ISSUED", issuedAt: { gte: monthStart } },
            _sum: { annualPremium: true },
          })
        : Promise.resolve({ _sum: { annualPremium: null } }),
      downlineIds.length > 0
        ? db.user.findMany({ where: { id: { in: downlineIds } }, select: { compLevel: true } })
        : Promise.resolve([]),
      nextRung.writerMinimum && downlineIds.length > 0
        ? db.policy.findMany({ where: { agentId: { in: downlineIds } }, select: { agentId: true }, distinct: ["agentId"] })
        : Promise.resolve([]),
    ]);

    const ownAP = Number(ownSum._sum.annualPremium ?? 0);
    const downlineAP = Number(downlineSum._sum.annualPremium ?? 0);
    const ownContribution = nextRung.personalPenCap !== undefined ? Math.min(ownAP, nextRung.personalPenCap) : ownAP;
    const teamVolume = ownContribution + downlineAP;

    const tvProgress = teamVolume / nextRung.threshold;
    const pvProgress = nextRung.personalVolumeAlt ? ownAP / nextRung.personalVolumeAlt : 0;
    progress = Math.max(tvProgress, pvProgress);

    const downlineRanks = downlineUsers
      .map((u) => rankIndexForPct(parseCompLevelNumber(u.compLevel)))
      .filter((idx) => idx !== -1);
    const hasTeamRequirement = Object.keys(nextRung.requires).length > 0;
    const teamStatus = hasTeamRequirement
      ? teamRequirementStatus(nextRung.requires, downlineRanks)
      : { met: true, missingLabels: [] as string[] };

    const writerOk = nextRung.writerMinimum ? writerRows.length >= nextRung.writerMinimum : true;

    qualified = progress >= 1 && teamStatus.met && writerOk;

    const notes: string[] = [];
    if (hasTeamRequirement) {
      notes.push(teamStatus.met ? "team requirement met" : `still need: ${teamStatus.missingLabels.join(", ")}`);
    }
    if (nextRung.writerMinimum && !writerOk) {
      notes.push(`needs ${nextRung.writerMinimum}+ active writers on the team (has ${writerRows.length})`);
    }
    if (notes.length > 0) extraStatus = ` (${notes.join("; ")})`;
  }

  const yearMonth = yearMonthKey(now);
  for (const alertPct of ALERT_PCTS) {
    if (alertPct >= 100 ? !qualified : progress < alertPct / 100) continue;

    const alreadySent = await db.promotionThresholdAlert.findUnique({
      where: { userId_yearMonth_targetPct_pct: { userId, yearMonth, targetPct: nextRung.pct, pct: alertPct } },
    });
    if (alreadySent) continue;

    await db.promotionThresholdAlert.create({ data: { userId, yearMonth, targetPct: nextRung.pct, pct: alertPct } });

    const thresholdLabel =
      nextRung.kind === "TV" && nextRung.personalVolumeAlt
        ? `$${nextRung.threshold.toLocaleString()} team volume (or $${nextRung.personalVolumeAlt.toLocaleString()} personal)`
        : `$${nextRung.threshold.toLocaleString()}`;
    const message =
      alertPct >= 100
        ? `You've qualified for ${nextRung.label}!${extraStatus}`
        : `You're at ${Math.round(progress * 100)}% of the ${thresholdLabel} needed for ${nextRung.label} this month.${extraStatus}`;

    await db.notification.create({
      data: { userId, type: "PROMOTION_THRESHOLD", payload: { count: alertPct, moduleName: nextRung.label, message } },
    });
    await sendPushToUser(userId, { title: "Promotion Pace Check", body: message, url: "/dashboard" });

    // Only the 100% "qualified" alert goes to admin too — so the promotion
    // paperwork to Pinnacle can go out right away, not the 90% pacing one.
    if (alertPct >= 100) {
      const adminMessage = `${user.name} has qualified for ${nextRung.label}!${extraStatus}`;
      await notifyAllAdmins(
        "PROMOTION_THRESHOLD",
        { count: alertPct, moduleName: nextRung.label, message: adminMessage, agentName: user.name },
        { title: "Agent Qualified for Promotion", body: adminMessage, url: "/hierarchy" },
      );
    }
  }
}
