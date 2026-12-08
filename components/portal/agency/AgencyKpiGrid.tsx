"use client";

import { motion } from "motion/react";
import { Wallet, FileCheck2, FileX2, FileText, DollarSign, Users, UserCheck, ArrowUpRight, ArrowDownRight, LucideIcon } from "lucide-react";
import { cn } from "@/lib/cn";
import { PremiumPanel } from "@/components/portal/dashboard/PremiumPanel";
import { useCountUp } from "@/lib/useCountUp";
import { AGENCY_KPI_KEYS, AGENCY_KPI_META, AgencyKpiData, AgencyKpiKey, formatKpiValue } from "@/lib/agencyDashboardShared";
import { KPI_ACCENT_GLOW, KpiAccentColor } from "@/lib/kpiAccent";

const KPI_ICONS: Record<AgencyKpiKey, LucideIcon> = {
  totalAnnualPremium: Wallet,
  totalIssuedPremium: FileCheck2,
  totalChargebackPremium: FileX2,
  totalPoliciesSubmitted: FileText,
  avgCaseSize: DollarSign,
  activeAgents: Users,
  activeWritingRatio: UserCheck,
};

// Same colors as the personal dashboard's KpiGrid for the metrics the two
// share (Annual Premium, Issued, Chargeback, Avg Case Size), so a color
// means the same thing on both dashboards.
const KPI_ACCENT: Record<AgencyKpiKey, KpiAccentColor> = {
  totalAnnualPremium: "copper",
  totalIssuedPremium: "green",
  totalChargebackPremium: "red",
  totalPoliciesSubmitted: "blue",
  avgCaseSize: "gold",
  activeAgents: "teal",
  activeWritingRatio: "amber",
};

function DeltaBadge({ value, previousValue }: { value: number | undefined; previousValue: number | undefined }) {
  if (value === undefined || previousValue === undefined || previousValue === 0) return null;
  const change = ((value - previousValue) / previousValue) * 100;
  if (!Number.isFinite(change) || Math.round(change) === 0) return null;
  const isUp = change > 0;
  const Icon = isUp ? ArrowUpRight : ArrowDownRight;
  return (
    <span className={cn("flex items-center gap-0.5 text-xs font-semibold", isUp ? "text-green-light" : "text-red-light")}>
      <Icon className="h-3.5 w-3.5" />
      {Math.abs(change).toFixed(0)}%
    </span>
  );
}

function AgencyKpiCard({ index, kpiKey, entry }: { index: number; kpiKey: AgencyKpiKey; entry: { value: number; previousValue?: number } | undefined }) {
  const animated = useCountUp(entry?.value);
  const Icon = KPI_ICONS[kpiKey];
  const meta = AGENCY_KPI_META[kpiKey];
  const accent = KPI_ACCENT[kpiKey];

  return (
    <motion.div
      initial={{ opacity: 0, y: 12 }}
      animate={{ opacity: 1, y: 0 }}
      transition={{ duration: 0.35, delay: Math.min(index * 0.035, 0.35), ease: "easeOut" }}
      whileHover={{ y: -2 }}
      title={meta.explain}
    >
      <PremiumPanel className="h-full p-4 transition-colors duration-200 hover:border-copper-dim-gradient">
        <div
          className="pointer-events-none absolute -inset-10 blur-2xl"
          style={{ background: `radial-gradient(circle at 65% 50%, ${KPI_ACCENT_GLOW[accent]} 0%, transparent 70%)`, opacity: 0.45 }}
        />
        <div className="flex items-center justify-between">
          <div className="metal-copper-surface flex h-9 w-9 items-center justify-center rounded-lg">
            <Icon className="h-4.5 w-4.5 text-white drop-shadow-[0_1px_1px_rgba(0,0,0,0.55)]" />
          </div>
          <DeltaBadge value={entry?.value} previousValue={entry?.previousValue} />
        </div>
        <p className="mt-3 truncate text-[13px] text-muted">{meta.label}</p>
        <p className="mt-0.5 text-[26px] leading-tight font-bold text-white">{formatKpiValue(kpiKey, animated)}</p>
      </PremiumPanel>
    </motion.div>
  );
}

export function AgencyKpiGrid({ data }: { data: AgencyKpiData }) {
  return (
    <div className="grid grid-cols-2 gap-3 sm:grid-cols-3 lg:grid-cols-6">
      {AGENCY_KPI_KEYS.map((key, index) => (
        <AgencyKpiCard key={key} index={index} kpiKey={key} entry={data[key]} />
      ))}
    </div>
  );
}
