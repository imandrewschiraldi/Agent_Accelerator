// Client-safe constants/types for the Agency Dashboard — no `db` import,
// so client components can pull these in without bundling Prisma/pg.

export const AGENCY_KPI_KEYS = [
  "totalAnnualPremium",
  "totalIssuedPremium",
  "totalChargebackPremium",
  "totalPoliciesSubmitted",
  "avgCaseSize",
  "activeAgents",
  "activeWritingRatio",
] as const;
export type AgencyKpiKey = (typeof AGENCY_KPI_KEYS)[number];

export const AGENCY_KPI_META: Record<AgencyKpiKey, { label: string; format: "currency" | "count" | "percent"; explain: string }> = {
  totalAnnualPremium: { label: "Annual Premium", format: "currency", explain: "Agency-wide annual premium submitted in the selected timeframe." },
  totalIssuedPremium: { label: "Issued Premium", format: "currency", explain: "Of that, annual premium currently marked Issued." },
  totalChargebackPremium: { label: "Chargeback Premium", format: "currency", explain: "Of that, annual premium currently marked Chargeback." },
  totalPoliciesSubmitted: { label: "Policies Submitted", format: "count", explain: "Policies submitted agency-wide in the selected timeframe." },
  avgCaseSize: { label: "Average Case Size", format: "currency", explain: "Average annual premium of policies issued in the selected timeframe." },
  activeAgents: { label: "Active Agents", format: "count", explain: "Currently active agents and managers." },
  activeWritingRatio: {
    label: "Active Writing Ratio",
    format: "percent",
    explain: "Of your whole roster (active and inactive), the share who actually submitted a policy in the selected timeframe.",
  },
};

export type AgencyKpiData = Partial<Record<AgencyKpiKey, { value: number; previousValue?: number }>>;

export function formatKpiValue(key: AgencyKpiKey, value: number | undefined) {
  if (value === undefined) return "—";
  const format = AGENCY_KPI_META[key].format;
  if (format === "currency") {
    return value.toLocaleString("en-US", { style: "currency", currency: "USD", maximumFractionDigits: 0 });
  }
  if (format === "percent") {
    return `${Math.round(value * 100)}%`;
  }
  return Math.round(value).toLocaleString("en-US");
}

export type TopProducer = { id: string; name: string; profileImageUrl: string | null; issuedAP: number; issuedCount: number };

export type RecentActivityItem = {
  id: string;
  agentName: string | null;
  carrier: string;
  product: string | null;
  annualPremium: number;
  status: string;
  submittedAt: string;
};
