import { PolicyStatus } from "@prisma/client";
import { startOfMonth, subMonths, format as formatDate } from "date-fns";
import { DashboardRange, rangeSince, previousRangeWindow } from "@/lib/dashboardRange";
import { PRODUCTS } from "@/lib/products";
import { windowFor, bucketKey, POLICY_STATUSES } from "@/lib/productionAnalytics";
import { computeCommissionAmount } from "@/lib/commission";
import { PersonalKpiData, CommissionsPaidCardData, CommissionsByCarrierCardData, GoalWithProgress } from "@/lib/personalDashboardShared";
import { RecentActivityItem } from "@/lib/agencyDashboardShared";

/**
 * Demo Mode's entire fake dataset, generated in-memory and never written to
 * the database — every function below reads this instead of Prisma, so a
 * viewer's own Dashboard/Book of Business/Leaderboard/Agency Dashboard swap
 * to fake numbers without ever touching a real row or any other user's view.
 *
 * Deterministic (a fixed PRNG seed): the same 350 policies every time, so
 * numbers don't visibly jump around between the dashboard's 25s polls.
 */

export type DemoPolicy = {
  id: string;
  clientName: string;
  clientPhone: string | null;
  state: string | null;
  carrier: string;
  product: string;
  annualPremium: number;
  status: PolicyStatus;
  submittedAt: Date;
  issuedAt: Date | null;
  commissionAmount: number;
};

const DEMO_POLICY_COUNT = 350;
// Tuned (see generateDemoPolicies) so this viewer's own YTD issued life
// premium — Hall of Fame's "Personal" track — lands around $227K, an
// organic, non-round figure rather than a clean $225K/$230K.
const DEMO_PREMIUM_MIN = 820;
const DEMO_PREMIUM_RANGE = 870;
// Purely for shaping the fake commissionAmount figures — not a real comp
// level or rate, just plausible-looking inputs to the same real formula.
const DEMO_COMP_LEVEL_PERCENT = 0.8;
const DEMO_PAYOUT_MULTIPLIER = 0.9;
// The whole rest of the team's combined all-time issued AP lands in this
// band (see generateDemoAgencyPolicies) — picked so Hall of Fame's
// "Agency" track (this viewer's own production + the team's) reads around
// $473K total, regardless of how many real active agents this account
// actually has.
const DEMO_TEAM_TOTAL_MIN = 170_000;
const DEMO_TEAM_TOTAL_RANGE = 45_000;
const DEMO_TEAM_SEED = 20261125;

const DEMO_CARRIERS = ["Americo", "Aetna", "Foresters", "Mutual of Omaha", "Royal Neighbors", "Transamerica"];
const DEMO_STATES = ["FL", "GA", "TX", "OH", "NC", "TN", "AL", "SC", "MI", "PA"];
const DEMO_FIRST_NAMES = [
  "James", "Mary", "Robert", "Patricia", "John", "Linda", "Michael", "Barbara", "William", "Elizabeth",
  "David", "Susan", "Richard", "Jessica", "Joseph", "Sarah", "Thomas", "Karen", "Charles", "Nancy",
];
const DEMO_LAST_NAMES = [
  "Smith", "Johnson", "Williams", "Brown", "Jones", "Garcia", "Miller", "Davis", "Rodriguez", "Martinez",
  "Wilson", "Anderson", "Taylor", "Thomas", "Moore", "Jackson", "Martin", "Lee", "Perez", "Thompson",
];

/** mulberry32 — small deterministic PRNG, seeded once per generator run. */
function mulberry32(seed: number) {
  let a = seed;
  return function random() {
    a |= 0;
    a = (a + 0x6d2b79f5) | 0;
    let t = Math.imul(a ^ (a >>> 15), 1 | a);
    t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t;
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  };
}

function pick<T>(arr: readonly T[], random: () => number): T {
  return arr[Math.floor(random() * arr.length)];
}

/**
 * 350 fake policies spread evenly (with natural jitter) across the trailing
 * 365 days ending `now` — never future-dated, roughly ~29/month, ~7/week.
 * ~8% end up Chargeback, matching a realistic-looking book; the rest split
 * between Submitted and Issued depending on how long ago they were sold.
 */
export function generateDemoPolicies(now: Date = new Date()): DemoPolicy[] {
  const random = mulberry32(20260828);
  const policies: DemoPolicy[] = [];
  const msPerDay = 24 * 60 * 60 * 1000;
  const spreadDays = 365;
  const stepDays = spreadDays / DEMO_POLICY_COUNT;

  for (let i = 0; i < DEMO_POLICY_COUNT; i++) {
    const jitterDays = (random() - 0.5) * stepDays * 0.8;
    const offsetDays = Math.min(spreadDays, Math.max(0, i * stepDays + jitterDays));
    const submittedAt = new Date(now.getTime() - offsetDays * msPerDay);

    const roll = random();
    const status: PolicyStatus = roll < 0.08 ? "CHARGEBACK" : roll < 0.7 ? "ISSUED" : "SUBMITTED";
    const daysSinceSubmit = offsetDays;
    const issuedAt =
      status !== "SUBMITTED" && daysSinceSubmit > 10
        ? new Date(Math.min(now.getTime(), submittedAt.getTime() + (5 + random() * 15) * msPerDay))
        : status !== "SUBMITTED"
          ? submittedAt
          : null;

    const annualPremium = Math.round(DEMO_PREMIUM_MIN + random() * DEMO_PREMIUM_RANGE);
    // Computed for every policy regardless of status — demoMetricsForWindow
    // is what excludes Chargebacks from the Commissions Paid total, same as
    // the real aggregation does.
    const commissionAmount = computeCommissionAmount({
      annualPremium,
      compLevelPercent: DEMO_COMP_LEVEL_PERCENT,
      payoutMultiplier: DEMO_PAYOUT_MULTIPLIER,
    });

    policies.push({
      id: `demo-${i}`,
      clientName: `${pick(DEMO_FIRST_NAMES, random)} ${pick(DEMO_LAST_NAMES, random)}`,
      clientPhone: null,
      state: pick(DEMO_STATES, random),
      carrier: pick(DEMO_CARRIERS, random),
      product: pick(PRODUCTS, random),
      annualPremium,
      status,
      submittedAt,
      issuedAt,
      commissionAmount,
    });
  }

  return policies.sort((a, b) => b.submittedAt.getTime() - a.submittedAt.getTime());
}

/** djb2 — turns an agent's cuid into a stable PRNG seed, so each agent gets
 *  its own fixed-but-different fake production every time, not a new random
 *  roll per request. */
function hashToSeed(id: string): number {
  let hash = 5381;
  for (let i = 0; i < id.length; i++) {
    hash = (hash * 33) ^ id.charCodeAt(i);
  }
  return hash >>> 0;
}

export type DemoAgent = { id: string; name: string; profileImageUrl: string | null };
export type DemoAgencyPolicy = DemoPolicy & { agentId: string; agentName: string; agentProfileImageUrl: string | null };

/**
 * Fake production for every OTHER active agent, so Demo Mode shows a whole
 * thriving agency on the Leaderboard and Agency Dashboard — not just the
 * viewer's own numbers next to everyone else's real (near-empty) rows.
 * Deterministic per agent id (hashToSeed), so it's stable across requests
 * and page refreshes rather than reshuffling every poll.
 *
 * The team's combined total (DEMO_TEAM_TOTAL_MIN/RANGE) is rolled ONCE,
 * from its own fixed seed — not per agent — and then split across however
 * many agents actually exist, by a skewed per-agent weight (so a few read
 * as established producers and the rest as newer/ramping, same flavor the
 * old isNewer split gave). Splitting a shared pool instead of giving each
 * agent its own independent $100k-$345k target keeps Hall of Fame's
 * "Agency" total landing in the same organic ballpark regardless of
 * whether this account has 3 active agents or 30 — the old per-agent
 * range let the total balloon into the millions on any account with more
 * than a handful of real users.
 */
export function generateDemoAgencyPolicies(agents: DemoAgent[], now: Date = new Date()): DemoAgencyPolicy[] {
  if (agents.length === 0) return [];

  const teamRandom = mulberry32(DEMO_TEAM_SEED);
  const teamTotalTarget = DEMO_TEAM_TOTAL_MIN + teamRandom() * DEMO_TEAM_TOTAL_RANGE;

  const agentRandoms = agents.map((agent) => mulberry32(hashToSeed(agent.id)));
  // Squaring skews most weights small with a few large ones, the same
  // "mostly modest, a couple of standouts" shape isNewer used to give
  // directly — floored so no one's target rounds all the way down to $0.
  const weights = agentRandoms.map((random) => Math.pow(random(), 2) + 0.05);
  const totalWeight = weights.reduce((sum, w) => sum + w, 0);

  const policies: DemoAgencyPolicy[] = [];
  const msPerDay = 24 * 60 * 60 * 1000;
  const spreadDays = 365;

  agents.forEach((agent, index) => {
    const random = agentRandoms[index];
    const targetIssuedAP = teamTotalTarget * (weights[index] / totalWeight);

    let issuedAP = 0;
    let guard = 0;
    while (issuedAP < targetIssuedAP && guard < 500) {
      guard++;
      const offsetDays = random() * spreadDays;
      const submittedAt = new Date(now.getTime() - offsetDays * msPerDay);

      const roll = random();
      const status: PolicyStatus = roll < 0.08 ? "CHARGEBACK" : roll < 0.7 ? "ISSUED" : "SUBMITTED";
      const issuedAt =
        status !== "SUBMITTED" && offsetDays > 10
          ? new Date(Math.min(now.getTime(), submittedAt.getTime() + (5 + random() * 15) * msPerDay))
          : status !== "SUBMITTED"
            ? submittedAt
            : null;

      const annualPremium = Math.round(DEMO_PREMIUM_MIN + random() * DEMO_PREMIUM_RANGE);
      const commissionAmount = computeCommissionAmount({
        annualPremium,
        compLevelPercent: DEMO_COMP_LEVEL_PERCENT,
        payoutMultiplier: DEMO_PAYOUT_MULTIPLIER,
      });

      if (status === "ISSUED") issuedAP += annualPremium;

      policies.push({
        id: `demo-agency-${agent.id}-${policies.length}`,
        clientName: `${pick(DEMO_FIRST_NAMES, random)} ${pick(DEMO_LAST_NAMES, random)}`,
        clientPhone: null,
        state: pick(DEMO_STATES, random),
        carrier: pick(DEMO_CARRIERS, random),
        product: pick(PRODUCTS, random),
        annualPremium,
        status,
        submittedAt,
        issuedAt,
        commissionAmount,
        agentId: agent.id,
        agentName: agent.name,
        agentProfileImageUrl: agent.profileImageUrl,
      });
    }
  });

  return policies.sort((a, b) => b.submittedAt.getTime() - a.submittedAt.getTime());
}

/** Issued-only totals for one agent's slice of `generateDemoAgencyPolicies` — what the Leaderboard needs per row. */
export function demoAgencyLeaderboardTotals(policies: DemoAgencyPolicy[]): Map<string, { issuedAP: number; issuedCount: number }> {
  const byAgent = new Map<string, { issuedAP: number; issuedCount: number }>();
  for (const p of policies) {
    if (p.status !== "ISSUED") continue;
    const entry = byAgent.get(p.agentId) ?? { issuedAP: 0, issuedCount: 0 };
    entry.issuedAP += p.annualPremium;
    entry.issuedCount += 1;
    byAgent.set(p.agentId, entry);
  }
  return byAgent;
}

function inWindow(date: Date, window: { gte?: Date; lt?: Date }): boolean {
  if (window.gte && date < window.gte) return false;
  if (window.lt && date >= window.lt) return false;
  return true;
}

type DemoWindowMetrics = {
  submittedAP: number;
  submittedCount: number;
  issuedAP: number;
  issuedCount: number;
  chargebackAP: number;
  activeCount: number;
  avgCaseSize: number;
  commissionsPaid: number;
};

function demoMetricsForWindow(policies: DemoPolicy[], window: { gte?: Date; lt?: Date }): DemoWindowMetrics {
  const inRange = policies.filter((p) => inWindow(p.submittedAt, window));

  const submittedAP = inRange.reduce((sum, p) => sum + p.annualPremium, 0);
  const submittedCount = inRange.length;
  const issued = inRange.filter((p) => p.status === "ISSUED");
  const issuedAP = issued.reduce((sum, p) => sum + p.annualPremium, 0);
  const issuedCount = issued.length;
  const chargebacks = inRange.filter((p) => p.status === "CHARGEBACK");
  const chargebackAP = chargebacks.reduce((sum, p) => sum + p.annualPremium, 0);
  const activeCount = submittedCount - chargebacks.length;
  const commissionsPaid = inRange
    .filter((p) => p.status !== "CHARGEBACK")
    .reduce((sum, p) => sum + p.commissionAmount, 0);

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

/**
 * The AP/count/case-size KPI tiles, faked. Goal Completion / Goal Remaining
 * are deliberately left out here — they come from the caller's own
 * computePersonalKpis result instead, which (when the caller passes demo
 * policies through) already tracks the viewer's real goals against this
 * same fake production, so there's nothing left for this function to add.
 */
export function demoPersonalKpis(policies: DemoPolicy[], range: DashboardRange, now: Date = new Date()): PersonalKpiData {
  const since = rangeSince(range, now);
  const prev = previousRangeWindow(range, now);

  const current = demoMetricsForWindow(policies, since ? { gte: since } : {});
  const previous = prev ? demoMetricsForWindow(policies, { gte: prev.start, lt: prev.end }) : null;

  const withTrend = (value: number, previousValue: number | undefined) =>
    previousValue !== undefined ? { value, previousValue } : { value };

  return {
    annualPremium: withTrend(current.submittedAP, previous?.submittedAP),
    issuedPremium: withTrend(current.issuedAP, previous?.issuedAP),
    chargebackPremium: withTrend(current.chargebackAP, previous?.chargebackAP),
    policiesSubmitted: withTrend(current.submittedCount, previous?.submittedCount),
    activePolicies: withTrend(current.activeCount, previous?.activeCount),
    avgCaseSize: withTrend(current.avgCaseSize, previous?.avgCaseSize),
  };
}

export function demoCommissionsPaidCard(
  policies: DemoPolicy[],
  range: DashboardRange,
  agentName: string,
  agentProfileImageUrl: string | null,
  now: Date = new Date(),
): CommissionsPaidCardData {
  const since = rangeSince(range, now);
  const prev = previousRangeWindow(range, now);
  const current = demoMetricsForWindow(policies, since ? { gte: since } : {});
  const previous = prev ? demoMetricsForWindow(policies, { gte: prev.start, lt: prev.end }) : null;

  const monthStarts = Array.from({ length: 6 }, (_, i) => startOfMonth(subMonths(now, 5 - i)));
  const trend = monthStarts.map((start, i) => ({
    label: formatDate(start, "MMM"),
    value: demoMetricsForWindow(policies, { gte: start, lt: i === 5 ? undefined : monthStarts[i + 1] }).commissionsPaid,
  }));

  return {
    value: current.commissionsPaid,
    previousValue: previous?.commissionsPaid ?? 0,
    rangeLabel: range,
    agentName,
    agentProfileImageUrl,
    // A representative "doing great" figure rather than modeling a fake
    // 6-12-month cohort — same reasoning as the real overview route's own
    // Demo Mode persistencyPct override.
    persistencyPct: 92,
    trend,
  };
}

export function demoCommissionsByCarrierCard(
  policies: DemoPolicy[],
  range: DashboardRange,
  now: Date = new Date(),
  limit = 5,
): CommissionsByCarrierCardData {
  const since = rangeSince(range, now);
  const inRange = policies.filter((p) => p.status !== "CHARGEBACK" && (!since || p.submittedAt >= since));

  const buckets = new Map<string, number>();
  for (const p of inRange) {
    buckets.set(p.carrier, (buckets.get(p.carrier) ?? 0) + p.commissionAmount);
  }

  const rows = Array.from(buckets.entries())
    .map(([carrier, value]) => ({ carrier, value }))
    .sort((a, b) => b.value - a.value);

  return {
    rangeLabel: range,
    totalValue: rows.reduce((sum, r) => sum + r.value, 0),
    carriers: rows.slice(0, limit),
  };
}

export function demoProductionTimeline(policies: DemoPolicy[], range: DashboardRange, now: Date = new Date()) {
  const { since, bucket } = windowFor(range, now);
  const inRange = policies.filter((p) => !since || p.submittedAt >= since);

  const buckets = new Map<string, { label: string; ap: number; count: number }>();
  for (const p of inRange) {
    const { key, label } = bucketKey(p.submittedAt, bucket);
    const b = buckets.get(key) ?? { label, ap: 0, count: 0 };
    b.ap += p.annualPremium;
    b.count += 1;
    buckets.set(key, b);
  }

  return Array.from(buckets.entries())
    .sort(([a], [b]) => a.localeCompare(b))
    .map(([, v]) => v);
}

export function demoCarrierAnalytics(policies: DemoPolicy[], range: DashboardRange, now: Date = new Date()) {
  const { since } = windowFor(range, now);
  const inRange = policies.filter((p) => !since || p.submittedAt >= since);

  const buckets = new Map<string, { ap: number; count: number }>();
  for (const p of inRange) {
    const b = buckets.get(p.carrier) ?? { ap: 0, count: 0 };
    b.ap += p.annualPremium;
    b.count += 1;
    buckets.set(p.carrier, b);
  }

  return Array.from(buckets.entries())
    .map(([carrier, b]) => ({ carrier, ap: b.ap, count: b.count, avgPremium: b.count > 0 ? b.ap / b.count : 0 }))
    .sort((a, b) => b.ap - a.ap);
}

export function demoProductAnalytics(policies: DemoPolicy[], range: DashboardRange, now: Date = new Date()) {
  const { since } = windowFor(range, now);
  const inRange = policies.filter((p) => !since || p.submittedAt >= since);

  const buckets = new Map<string, { ap: number; count: number }>(PRODUCTS.map((p) => [p, { ap: 0, count: 0 }]));
  for (const p of inRange) {
    const b = buckets.get(p.product);
    if (!b) continue;
    b.ap += p.annualPremium;
    b.count += 1;
  }

  return PRODUCTS.map((product) => {
    const b = buckets.get(product)!;
    return { product, ap: b.ap, count: b.count, avgCaseSize: b.count > 0 ? b.ap / b.count : 0 };
  });
}

export function demoPolicyStatusAnalytics(policies: DemoPolicy[], range: DashboardRange, now: Date = new Date()) {
  const { since } = windowFor(range, now);
  const inRange = policies.filter((p) => !since || p.submittedAt >= since);

  const counts = new Map<string, number>(POLICY_STATUSES.map((s) => [s, 0]));
  for (const p of inRange) counts.set(p.status, (counts.get(p.status) ?? 0) + 1);

  const total = inRange.length;
  const breakdown = POLICY_STATUSES.map((status) => ({
    status,
    count: counts.get(status) ?? 0,
    percent: total > 0 ? ((counts.get(status) ?? 0) / total) * 100 : 0,
  }));

  const conversionRate = total > 0 ? (counts.get("ISSUED") ?? 0) / total : 0;

  return { breakdown, conversionRate, total };
}

/** All-time issued totals — what the Leaderboard cares about. */
export function demoLeaderboardTotals(policies: DemoPolicy[]) {
  const issued = policies.filter((p) => p.status === "ISSUED");
  return {
    issuedAP: issued.reduce((sum, p) => sum + p.annualPremium, 0),
    issuedCount: issued.length,
  };
}

/** Top N demo policies shaped as Agency Dashboard "recent activity" rows — policies are already sorted newest-first. */
export function demoRecentActivity(policies: DemoPolicy[], agentName: string, limit = 8): RecentActivityItem[] {
  return policies.slice(0, limit).map((p) => ({
    id: p.id,
    agentName,
    carrier: p.carrier,
    product: p.product,
    annualPremium: p.annualPremium,
    status: p.status,
    submittedAt: p.submittedAt.toISOString(),
  }));
}

/** Same shape as demoRecentActivity, for the whole-agency overlay — each row already carries its own fake agent's name. */
export function demoAgencyRecentActivity(policies: DemoAgencyPolicy[], limit = 8): RecentActivityItem[] {
  return policies.slice(0, limit).map((p) => ({
    id: p.id,
    agentName: p.agentName,
    carrier: p.carrier,
    product: p.product,
    annualPremium: p.annualPremium,
    status: p.status,
    submittedAt: p.submittedAt.toISOString(),
  }));
}

/** Shapes the fake set as the same rows GET /api/portal/policies returns, for Book of Business. */
export function demoPoliciesAsApiRows(policies: DemoPolicy[], agentName: string) {
  return policies.map((p) => ({
    id: p.id,
    clientName: p.clientName,
    clientPhone: p.clientPhone,
    state: p.state,
    carrier: p.carrier,
    product: p.product,
    annualPremium: p.annualPremium.toFixed(2),
    status: p.status,
    submittedAt: p.submittedAt.toISOString(),
    issuedAt: p.issuedAt ? p.issuedAt.toISOString() : null,
    agent: { name: agentName },
  }));
}

/**
 * Mirrors personalDashboard.ts's `currentGoalValue`, but aggregates an
 * in-memory demo policy array instead of querying Prisma — so a viewer's
 * own real goal (e.g. "15 policies this month") can track Demo Mode's fake
 * production instead of their real, often near-empty, numbers. Same
 * per-category rules as the real version: AP goals count every policy
 * submitted in the window regardless of status, ISSUED_PREMIUM/INCOME only
 * count policies issued within the window, POLICY_COUNT counts all
 * submissions, RECRUITING isn't tracked from policies at all.
 */
export function demoGoalValueFor(policies: DemoPolicy[], category: string, periodStart: Date, periodEnd: Date): number {
  const submittedInWindow = policies.filter((p) => p.submittedAt >= periodStart && p.submittedAt <= periodEnd);
  const issuedInWindow = policies.filter(
    (p) => p.status === "ISSUED" && p.issuedAt && p.issuedAt >= periodStart && p.issuedAt <= periodEnd,
  );

  switch (category) {
    case "MONTHLY_AP":
    case "ANNUAL_AP":
      return submittedInWindow.reduce((sum, p) => sum + p.annualPremium, 0);
    case "ISSUED_PREMIUM":
      return issuedInWindow.reduce((sum, p) => sum + p.annualPremium, 0);
    case "POLICY_COUNT":
      return submittedInWindow.length;
    case "INCOME":
      return issuedInWindow.reduce((sum, p) => sum + p.annualPremium, 0) * DEMO_COMP_LEVEL_PERCENT;
    case "RECRUITING":
    default:
      return 0;
  }
}

/** Goals weren't part of Demo Mode's overlay — a viewer with no goals of
 *  their own set would see the Dashboard's Goals section (and the
 *  Overview's Goals tile) sitting empty while everything else around them
 *  was full of fake production numbers. Three in-progress goals plus one
 *  already-hit one, so both sections demo the same way the rest of the
 *  page does. requiredDailyPace isn't rendered anywhere these flow into,
 *  so it's left at 0 rather than reimplementing withPace's math for a
 *  number nothing shows. */
export function demoGoals(now: Date = new Date()): GoalWithProgress[] {
  const monthStart = new Date(now.getFullYear(), now.getMonth(), 1);
  const monthEnd = new Date(now.getFullYear(), now.getMonth() + 1, 0);
  const goal = (id: string, category: string, targetValue: number, currentValue: number): GoalWithProgress => {
    const percent = Math.round((currentValue / targetValue) * 100);
    return {
      id,
      category,
      targetValue,
      periodStart: monthStart.toISOString(),
      periodEnd: monthEnd.toISOString(),
      achievedAt: null,
      currentValue,
      percent,
      remaining: Math.max(0, targetValue - currentValue),
      requiredDailyPace: 0,
      requiredWeeklyPace: 0,
      projectedCompletionDate: null,
    };
  };
  return [
    // Target kept a clean, human-picked-looking number — only the
    // in-progress current value needs to look organic — and scaled down
    // from the old 50000/34000 pair to track the smaller production scale
    // above (same ~69% progress either way).
    goal("demo-goal-1", "MONTHLY_AP", 35000, 24145),
    goal("demo-goal-2", "POLICY_COUNT", 15, 8),
    goal("demo-goal-3", "RECRUITING", 5, 4),
  ];
}

/** Demo Mode's recentWinsFor equivalent — one goal already hit this month, for the same celebratory trophy chip real wins get. */
export function demoRecentWins(now: Date = new Date()) {
  const achievedAt = new Date(now.getFullYear(), now.getMonth(), Math.max(1, now.getDate() - 6));
  return [{ id: "demo-win-1", category: "ISSUED_PREMIUM", achievedAt: achievedAt.toISOString() }];
}
