// Client-safe constants/types for the personal dashboard — no `db` import,
// so client components can pull these in without bundling Prisma/pg.

export const PERSONAL_KPI_KEYS = [
  "annualPremium",
  "issuedPremium",
  "chargebackPremium",
  "policiesSubmitted",
  "activePolicies",
  "avgCaseSize",
  "goalCompletionPercentage",
  "goalRemaining",
] as const;
export type PersonalKpiKey = (typeof PERSONAL_KPI_KEYS)[number];

export const PERSONAL_KPI_META: Record<PersonalKpiKey, { label: string; format: "currency" | "count" | "percent"; explain: string }> = {
  annualPremium: { label: "Annual Premium", format: "currency", explain: "Annual premium submitted in the selected timeframe." },
  issuedPremium: { label: "Issued Premium", format: "currency", explain: "Of that, annual premium currently marked Issued." },
  chargebackPremium: { label: "Chargeback Premium", format: "currency", explain: "Of that, annual premium currently marked Chargeback." },
  policiesSubmitted: { label: "Policies Submitted", format: "count", explain: "Policies submitted in the selected timeframe." },
  activePolicies: { label: "Active Policies", format: "count", explain: "Submitted in the selected timeframe and not Chargeback." },
  avgCaseSize: { label: "Average Case Size", format: "currency", explain: "Average annual premium of policies issued in the selected timeframe." },
  goalCompletionPercentage: { label: "Goal Completion", format: "percent", explain: "Average progress across your active goals." },
  goalRemaining: { label: "Goal Remaining", format: "currency", explain: "What's left to hit your nearest active goal." },
};

export type PersonalKpiData = Partial<
  Record<PersonalKpiKey, { value: number; previousValue?: number; label?: string; format?: "currency" | "count" | "percent" }>
>;

export const GOAL_CATEGORIES = ["MONTHLY_AP", "ANNUAL_AP", "ISSUED_PREMIUM", "POLICY_COUNT", "INCOME", "RECRUITING"] as const;
export type GoalCategoryKey = (typeof GOAL_CATEGORIES)[number];

export const GOAL_CATEGORY_LABELS: Record<string, string> = {
  MONTHLY_AP: "Monthly Annual Premium",
  ANNUAL_AP: "Annual Premium",
  ISSUED_PREMIUM: "Issued Premium",
  POLICY_COUNT: "Policy Count",
  INCOME: "Income",
  RECRUITING: "Recruiting",
};

export const GOAL_CATEGORY_FORMAT: Record<string, "currency" | "count"> = {
  MONTHLY_AP: "currency",
  ANNUAL_AP: "currency",
  ISSUED_PREMIUM: "currency",
  POLICY_COUNT: "count",
  INCOME: "currency",
  RECRUITING: "count",
};

export type CommissionsPaidCardData = {
  value: number;
  previousValue: number;
  rangeLabel: string;
  agentName: string;
  agentProfileImageUrl: string | null;
  /** Same 6-12-month-cohort persistency rate the Bonus Volume card uses
   *  (lib/persistency.ts) — null means not enough seasoned history yet,
   *  in which case the card falls back to the same flat new-agent rate
   *  Bonus Volume does. */
  persistencyPct: number | null;
  /** Trailing 6 calendar months' commissions paid, oldest first — a fixed
   *  window independent of the range picker above it. */
  trend: { label: string; value: number }[];
};

/** Top carriers by commission earned in the same window as the
 *  Commissions Paid card above it (same range picker, same
 *  non-Chargeback filter) — a second, complementary cut of the exact
 *  same underlying number rather than a different metric. */
export type CommissionsByCarrierCardData = {
  rangeLabel: string;
  /** Sum across every carrier in the window, not just the ones returned
   *  below — lets the card show "X of Y carriers" or a remainder bar
   *  without a second query. */
  totalValue: number;
  carriers: { carrier: string; value: number }[];
};

export type GoalWithProgress = {
  id: string;
  category: string;
  targetValue: number;
  periodStart: string;
  periodEnd: string;
  achievedAt: string | null;
  currentValue: number;
  percent: number;
  remaining: number;
  requiredDailyPace: number;
  requiredWeeklyPace: number;
  projectedCompletionDate: string | null;
};
