"use client";

import { motion } from "motion/react";
import { Wallet, FileCheck2, FileX2, FileText, DollarSign, Users, UserCheck, ArrowUpRight, ArrowDownRight, LucideIcon } from "lucide-react";
import { cn } from "@/lib/cn";
import { PremiumPanel } from "@/components/portal/dashboard/PremiumPanel";
import { useCountUp } from "@/lib/useCountUp";
import { AGENCY_KPI_KEYS, AGENCY_KPI_META, AgencyKpiData, AgencyKpiKey, formatKpiValue } from "@/lib/agencyDashboardShared";

const KPI_ICONS: Record<AgencyKpiKey, LucideIcon> = {
  totalAnnualPremium: Wallet,
  totalIssuedPremium: FileCheck2,
  totalChargebackPremium: FileX2,
  totalPoliciesSubmitted: FileText,
  avgCaseSize: DollarSign,
  activeAgents: Users,
  activeWritingRatio: UserCheck,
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

// Shown inline, not as its own tile — see AgencyKpiGrid's doc comment.
const GRID_KEYS = AGENCY_KPI_KEYS.filter((key) => key !== "activeWritingRatio");

function AgencyKpiCard({
  kpiKey,
  entry,
  cornerRatio,
}: {
  kpiKey: AgencyKpiKey;
  entry: { value: number; previousValue?: number } | undefined;
  // Active Agents only — the agency-wide Active Writing Ratio, as a small
  // corner badge instead of its own separate tile (see AgencyKpiGrid).
  cornerRatio?: number;
}) {
  const animated = useCountUp(entry?.value);
  const Icon = KPI_ICONS[kpiKey];
  const meta = AGENCY_KPI_META[kpiKey];

  return (
    <motion.div
      initial={{ opacity: 0, y: 12 }}
      animate={{ opacity: 1, y: 0 }}
      // No per-card stagger — six tiles cascading in one after another
      // reads as glitchy mid-load rather than a single clean entrance.
      transition={{ duration: 0.35, ease: "easeOut" }}
      whileHover={{ y: -2 }}
      title={meta.explain}
    >
      <PremiumPanel className="h-full p-4 transition-colors duration-200 hover:border-copper-dim-gradient">
        {cornerRatio !== undefined && (
          <span
            title={AGENCY_KPI_META.activeWritingRatio.explain}
            className="font-condensed absolute top-2.5 right-2.5 rounded-full border border-amber/40 bg-amber/15 px-1.5 py-0.5 text-[10px] font-bold tracking-wide text-amber"
          >
            {Math.round(cornerRatio * 100)}% writing
          </span>
        )}
        <div className="flex items-center justify-between">
          <div className="flex h-9 w-9 items-center justify-center rounded-lg border border-border">
            <Icon className="h-4.5 w-4.5 text-[var(--copper-metal)]" />
          </div>
          <DeltaBadge value={entry?.value} previousValue={entry?.previousValue} />
        </div>
        <p className="mt-3 truncate text-[13px] text-muted">{meta.label}</p>
        {/* Space Grotesk — matches the Outbound/Social Suite's own stat-tile
            number (suite-mockup.css's .stat-value) instead of the plain
            body font, so the same "big number in a tile" pattern reads as
            one shared component everywhere it appears. */}
        <p
          className="mt-0.5 text-[26px] leading-tight font-bold text-white"
          style={{ fontFamily: "var(--font-space-grotesk), system-ui, sans-serif" }}
        >
          {formatKpiValue(kpiKey, animated)}
        </p>
      </PremiumPanel>
    </motion.div>
  );
}

/** Active Writing Ratio used to be its own tile — now folded into a small
 *  corner badge on Active Agents instead, since it's really a footnote on
 *  that same headcount rather than a KPI that deserves equal billing. */
export function AgencyKpiGrid({ data }: { data: AgencyKpiData }) {
  return (
    <div className="grid grid-cols-2 gap-3 sm:grid-cols-3 lg:grid-cols-6">
      {GRID_KEYS.map((key) => (
        <AgencyKpiCard
          key={key}
          kpiKey={key}
          entry={data[key]}
          cornerRatio={key === "activeAgents" ? data.activeWritingRatio?.value : undefined}
        />
      ))}
    </div>
  );
}
