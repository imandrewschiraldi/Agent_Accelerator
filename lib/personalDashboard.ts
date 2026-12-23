import { differenceInCalendarDays, addDays, startOfDay, startOfMonth, subMonths, format as formatDate } from "date-fns";
import { db } from "@/lib/db";
import { sendPushToUser } from "@/lib/push";
import { DashboardRange, rangeSince, previousRangeWindow } from "@/lib/dashboardRange";
import {
  PersonalKpiData,
  GOAL_CATEGORY_LABELS,
  GOAL_CATEGORY_FORMAT,
  CommissionsPaidCardData,
  CommissionsByCarrierCardData,
} from "@/lib/personalDashboardShared";
import { parseCompLevelPercent } from "@/lib/commission";
import { persistencyCohortWindow, computePersistencyPct } from "@/lib/persistency";
import { DemoPolicy, demoGoalValueFor } from "@/lib/demoData";
import { AgentScope, agentScopeWhere } from "@/lib/agentScope";
import { postMilestoneAnnouncement } from "@/lib/chatBot";

export * from "@/lib/personalDashboardShared";

export type WindowMetrics = {
  submittedAP: number;
  submittedCount: number;
  issuedAP: number;
  issuedCount: number;
  chargebackAP: number;
  activeCount: number;
  avgCaseSize: number;
  /** Sum of Policy.commissionAmount across every non-Chargeback policy in
   *  the window — a charged-back policy's frozen commission snapshot stops
   *  counting the moment its status flips, no separate reversal needed. */
  commissionsPaid: number;
};

/** `agentId: null` scopes org-wide instead of to one agent, an array to several
 *  agents at once (a manager's direct reports) — shared by the personal and
 *  organization dashboards. */
export async function metricsForWindow(agentId: AgentScope, window: { gte?: Date; lt?: Date }): Promise<WindowMetrics> {
  const hasBound = window.gte !== undefined || window.lt !== undefined;
  const statusGroups = await db.policy.groupBy({
    by: ["status"],
    where: { ...agentScopeWhere(agentId), ...(hasBound ? { submittedAt: window } : {}) },
    _sum: { annualPremium: true, commissionAmount: true },
    _count: { _all: true },
  });

  const sumFor = (s: string) => Number(statusGroups.find((g) => g.status === s)?._sum.annualPremium ?? 0);
  const countFor = (s: string) => statusGroups.find((g) => g.status === s)?._count._all ?? 0;

  const submittedAP = statusGroups.reduce((sum, g) => sum + Number(g._sum.annualPremium ?? 0), 0);
  const submittedCount = statusGroups.reduce((sum, g) => sum + g._count._all, 0);
  const issuedAP = sumFor("ISSUED");
  const issuedCount = countFor("ISSUED");
  const chargebackAP = sumFor("CHARGEBACK");
  const activeCount = submittedCount - countFor("CHARGEBACK");
  const commissionsPaid = statusGroups
    .filter((g) => g.status !== "CHARGEBACK")
    .reduce((sum, g) => sum + Number(g._sum.commissionAmount ?? 0), 0);

  return {
    submittedAP,
    submittedCount,
    issuedAP,
    issuedCount,
    chargebackAP,
    activeCount,
    avgCaseSize: issuedCount > 0 ? issuedAP / issuedCount : 0,
    commissionsPaid,
  };
}

/** Trailing 6 calendar months' commissions paid, oldest first — a fixed
 *  window independent of whatever range the card's own picker is on. */
async function commissionsTrend(userId: string, now: Date): Promise<{ label: string; value: number }[]> {
  const monthStarts = Array.from({ length: 6 }, (_, i) => startOfMonth(subMonths(now, 5 - i)));
  const metrics = await Promise.all(
    monthStarts.map((start, i) =>
      metricsForWindow(userId, { gte: start, lt: i === 5 ? undefined : monthStarts[i + 1] }),
    ),
  );
  return monthStarts.map((start, i) => ({ label: formatDate(start, "MMM"), value: metrics[i].commissionsPaid }));
}

/** Everything the Commissions Paid hero card needs, in one call — the
 *  current + comparable-prior window totals (net of chargebacks), the same
 *  6-12-month persistency rate the Bonus Volume card uses, a 6-month trend,
 *  and the agent's own display info, so the card never has to join it
 *  client-side. */
export async function computeCommissionsPaidCard(
  userId: string,
  range: DashboardRange,
  now: Date = new Date(),
): Promise<CommissionsPaidCardData> {
  const since = rangeSince(range, now);
  const prev = previousRangeWindow(range, now);
  const persistencyWindow = persistencyCohortWindow(now);

  const [current, previous, user, persistencyCohort, trend] = await Promise.all([
    metricsForWindow(userId, since ? { gte: since } : {}),
    prev ? metricsForWindow(userId, { gte: prev.start, lt: prev.end }) : Promise.resolve(null),
    db.user.findUnique({ where: { id: userId }, select: { name: true, profileImageUrl: true } }),
    db.policy.findMany({
      where: {
        agentId: userId,
        status: { in: ["ISSUED", "CHARGEBACK"] },
        issuedAt: { gte: persistencyWindow.start, lt: persistencyWindow.end },
      },
      select: { status: true },
    }),
    commissionsTrend(userId, now),
  ]);

  return {
    value: current.commissionsPaid,
    previousValue: previous?.commissionsPaid ?? 0,
    rangeLabel: range,
    agentName: user?.name ?? "Agent",
    agentProfileImageUrl: user?.profileImageUrl ?? null,
    persistencyPct: computePersistencyPct(persistencyCohort),
    trend,
  };
}

/** Top carriers by commission in the same window the main Commissions Paid
 *  card uses for its own headline number (same range, same non-Chargeback
 *  filter) — a second view of the exact same figure, not a different one. */
export async function computeCommissionsByCarrier(
  userId: string,
  range: DashboardRange,
  now: Date = new Date(),
  limit = 5,
): Promise<CommissionsByCarrierCardData> {
  const since = rangeSince(range, now);
  const groups = await db.policy.groupBy({
    by: ["carrier"],
    where: {
      ...agentScopeWhere(userId),
      status: { not: "CHARGEBACK" },
      ...(since ? { submittedAt: { gte: since } } : {}),
    },
    _sum: { commissionAmount: true },
  });

  const rows = groups
    .map((g) => ({ carrier: g.carrier, value: Number(g._sum.commissionAmount ?? 0) }))
    .filter((r) => r.value > 0)
    .sort((a, b) => b.value - a.value);

  return {
    rangeLabel: range,
    totalValue: rows.reduce((sum, r) => sum + r.value, 0),
    carriers: rows.slice(0, limit),
  };
}

/** Batches every Personal KPI card into a small, parallel set of indexed queries, all scoped to the one selected range. */
export async function computePersonalKpis(
  userId: string,
  range: DashboardRange,
  now: Date = new Date(),
  demoPolicies?: DemoPolicy[],
): Promise<PersonalKpiData> {
  const since = rangeSince(range, now);
  const prev = previousRangeWindow(range, now);

  const [current, previous, activeGoals] = await Promise.all([
    metricsForWindow(userId, since ? { gte: since } : {}),
    prev ? metricsForWindow(userId, { gte: prev.start, lt: prev.end }) : Promise.resolve(null),
    activeGoalsFor(userId, now, demoPolicies),
  ]);

  const goalCompletion =
    activeGoals.length === 0
      ? undefined
      : activeGoals.reduce((sum, g) => sum + Math.min(100, g.percent), 0) / activeGoals.length;

  // activeGoalsFor orders by soonest deadline first, so the first entry is
  // the goal a user should be paying attention to right now.
  const primaryGoal = activeGoals[0];

  const withTrend = (value: number, previousValue: number | undefined) =>
    previousValue !== undefined ? { value, previousValue } : { value };

  return {
    annualPremium: withTrend(current.submittedAP, previous?.submittedAP),
    issuedPremium: withTrend(current.issuedAP, previous?.issuedAP),
    chargebackPremium: withTrend(current.chargebackAP, previous?.chargebackAP),
    policiesSubmitted: withTrend(current.submittedCount, previous?.submittedCount),
    activePolicies: withTrend(current.activeCount, previous?.activeCount),
    avgCaseSize: withTrend(current.avgCaseSize, previous?.avgCaseSize),
    ...(goalCompletion !== undefined ? { goalCompletionPercentage: { value: goalCompletion } } : {}),
    ...(primaryGoal
      ? {
          goalRemaining: {
            value: primaryGoal.remaining,
            label: `${GOAL_CATEGORY_LABELS[primaryGoal.category] ?? "Goal"} Remaining`,
            format: GOAL_CATEGORY_FORMAT[primaryGoal.category] ?? "currency",
          },
        }
      : {}),
  };
}

// --- Goal progress + pace math ---
// (Internal Date-based shape — the shared `GoalWithProgress` type used by
// client components has string dates, since that's what survives the API's
// JSON.stringify boundary.)

type GoalProgressInternal = {
  id: string;
  category: string;
  targetValue: number;
  periodStart: Date;
  periodEnd: Date;
  achievedAt: Date | null;
  currentValue: number;
  percent: number;
  remaining: number;
  requiredDailyPace: number;
  requiredWeeklyPace: number;
  projectedCompletionDate: Date | null;
};

async function currentGoalValue(
  userId: string,
  category: string,
  periodStart: Date,
  periodEnd: Date,
): Promise<{ value: number; incomeApproximate: boolean }> {
  const window = { gte: periodStart, lte: periodEnd };

  switch (category) {
    case "MONTHLY_AP":
    case "ANNUAL_AP": {
      const agg = await db.policy.aggregate({
        where: { agentId: userId, submittedAt: window },
        _sum: { annualPremium: true },
      });
      return { value: Number(agg._sum.annualPremium ?? 0), incomeApproximate: false };
    }
    case "ISSUED_PREMIUM": {
      const agg = await db.policy.aggregate({
        where: { agentId: userId, status: "ISSUED", issuedAt: window },
        _sum: { annualPremium: true },
      });
      return { value: Number(agg._sum.annualPremium ?? 0), incomeApproximate: false };
    }
    case "POLICY_COUNT": {
      const count = await db.policy.count({ where: { agentId: userId, submittedAt: window } });
      return { value: count, incomeApproximate: false };
    }
    case "INCOME": {
      const [agg, user] = await Promise.all([
        db.policy.aggregate({
          where: { agentId: userId, status: "ISSUED", issuedAt: window },
          _sum: { annualPremium: true },
        }),
        db.user.findUnique({ where: { id: userId }, select: { compLevel: true } }),
      ]);
      const issuedAP = Number(agg._sum.annualPremium ?? 0);
      const pct = parseCompLevelPercent(user?.compLevel ?? null);
      return { value: issuedAP * (pct ?? 1), incomeApproximate: pct === null };
    }
    case "RECRUITING":
    default:
      return { value: 0, incomeApproximate: false };
  }
}

function withPace(goal: {
  id: string;
  category: string;
  targetValue: number;
  periodStart: Date;
  periodEnd: Date;
  achievedAt: Date | null;
  currentValue: number;
}, now: Date): GoalProgressInternal {
  const percent = goal.targetValue > 0 ? Math.min(100, (goal.currentValue / goal.targetValue) * 100) : 0;
  const remaining = Math.max(0, goal.targetValue - goal.currentValue);
  const daysRemaining = Math.max(0, differenceInCalendarDays(goal.periodEnd, now));
  const daysElapsed = Math.max(1, differenceInCalendarDays(now, goal.periodStart) + 1);

  const requiredDailyPace = daysRemaining > 0 ? remaining / daysRemaining : remaining;
  const requiredWeeklyPace = requiredDailyPace * 7;

  const runRate = goal.currentValue / daysElapsed;
  let projectedCompletionDate: Date | null = null;
  if (runRate > 0 && remaining > 0) {
    const daysNeeded = goal.targetValue / runRate;
    projectedCompletionDate = addDays(startOfDay(goal.periodStart), Math.ceil(daysNeeded));
  } else if (remaining <= 0) {
    projectedCompletionDate = now;
  }

  return { ...goal, percent, remaining, requiredDailyPace, requiredWeeklyPace, projectedCompletionDate };
}

/**
 * `demoPolicies`, when passed, is Demo Mode's fake production set — each
 * goal's progress is then aggregated from that in-memory array instead of
 * this user's real policies, while the goals themselves (category, target,
 * period) stay the viewer's own, exactly as created. Omitted for every
 * caller outside Demo Mode.
 */
export async function activeGoalsFor(
  userId: string,
  now: Date = new Date(),
  demoPolicies?: DemoPolicy[],
): Promise<GoalProgressInternal[]> {
  const goals = await db.goal.findMany({
    where: { userId, achievedAt: null, periodEnd: { gte: startOfDay(now) } },
    orderBy: { periodEnd: "asc" },
  });

  return Promise.all(
    goals.map(async (g) => {
      const value = demoPolicies
        ? demoGoalValueFor(demoPolicies, g.category, g.periodStart, g.periodEnd)
        : (await currentGoalValue(userId, g.category, g.periodStart, g.periodEnd)).value;
      return withPace(
        {
          id: g.id,
          category: g.category,
          targetValue: Number(g.targetValue),
          periodStart: g.periodStart,
          periodEnd: g.periodEnd,
          achievedAt: g.achievedAt,
          currentValue: value,
        },
        now,
      );
    }),
  );
}

export async function recentWinsFor(userId: string, limit = 6) {
  return db.goal.findMany({
    where: { userId, achievedAt: { not: null } },
    orderBy: { achievedAt: "desc" },
    take: limit,
  });
}

// Fixed, shared-across-every-agent milestones (not an agent-configurable
// Goal) — a career achievement badge, same list for everyone.
export const PREMIUM_MILESTONES = [5000, 10000, 20000, 30000];

export async function recentPremiumMilestonesFor(userId: string, limit = 6) {
  return db.issuedPremiumMilestoneAward.findMany({
    where: { userId },
    orderBy: { achievedAt: "desc" },
    take: limit,
  });
}

/**
 * Re-checks an agent's all-time issued premium against PREMIUM_MILESTONES
 * and awards (+ celebrates) any newly-crossed one. Called alongside
 * checkAndAwardGoals at every policy create/status-change call site —
 * cheap and idempotent (IssuedPremiumMilestoneAward's unique constraint
 * means a milestone is only ever awarded once).
 */
export async function checkAndAwardIssuedPremiumMilestones(userId: string, now: Date = new Date()) {
  const [{ _sum }, already, user] = await Promise.all([
    db.policy.aggregate({ where: { agentId: userId, status: "ISSUED" }, _sum: { annualPremium: true } }),
    db.issuedPremiumMilestoneAward.findMany({ where: { userId }, select: { milestone: true } }),
    db.user.findUnique({ where: { id: userId }, select: { name: true } }),
  ]);
  const totalIssued = Number(_sum.annualPremium ?? 0);
  const alreadyAwarded = new Set(already.map((a) => a.milestone));
  const newlyCrossed = PREMIUM_MILESTONES.filter((m) => totalIssued >= m && !alreadyAwarded.has(m));

  for (const milestone of newlyCrossed) {
    await db.$transaction([
      db.issuedPremiumMilestoneAward.create({ data: { userId, milestone, achievedAt: now } }),
      db.notification.create({ data: { userId, type: "PREMIUM_MILESTONE", payload: { milestone } } }),
    ]);
    await sendPushToUser(userId, {
      title: "Premium Milestone!",
      body: `You've crossed $${milestone.toLocaleString()} in issued premium!`,
      url: "/dashboard",
    });
    // Broadcast agency-wide to Team Chat for social proof — not just a
    // private notification to the agent who hit it.
    if (user) await postMilestoneAnnouncement({ agentName: user.name, milestone });
  }
}

/**
 * Re-checks every active goal for a user and marks any that have crossed
 * 100% as achieved, firing a GOAL_ACHIEVED notification the first time.
 * Called after any policy create/status-change that could move progress —
 * there's no cron/scheduler in this app, so this is the goal-completion
 * trigger point.
 */
export async function checkAndAwardGoals(userId: string, now: Date = new Date()) {
  const goals = await db.goal.findMany({
    where: { userId, achievedAt: null, periodEnd: { gte: startOfDay(now) } },
  });

  // Each goal's check/award is independent of every other goal (its own
  // row, its own notification) — safe to run concurrently rather than one
  // goal at a time.
  await Promise.all(
    goals.map(async (g) => {
      const { value } = await currentGoalValue(userId, g.category, g.periodStart, g.periodEnd);
      if (value >= Number(g.targetValue)) {
        await db.$transaction([
          db.goal.update({ where: { id: g.id }, data: { achievedAt: now } }),
          db.notification.create({
            data: {
              userId,
              type: "GOAL_ACHIEVED",
              payload: { goalId: g.id, category: g.category, targetValue: Number(g.targetValue) },
            },
          }),
        ]);
        await sendPushToUser(userId, {
          title: "Goal Reached!",
          body: `${GOAL_CATEGORY_LABELS[g.category] ?? "Goal"} goal reached`,
          url: "/dashboard",
        });
      }
    }),
  );
}
