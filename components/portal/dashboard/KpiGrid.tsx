"use client";

import { motion } from "motion/react";
import {
  Wallet,
  FileCheck2,
  FileX2,
  FileText,
  ShieldCheck,
  DollarSign,
  Target,
  Flag,
  ArrowUpRight,
  ArrowDownRight,
  LucideIcon,
} from "lucide-react";
import { cn } from "@/lib/cn";
import { PremiumPanel } from "@/components/portal/dashboard/PremiumPanel";
import { useCountUp } from "@/lib/useCountUp";
import { PERSONAL_KPI_KEYS, PERSONAL_KPI_META, PersonalKpiData, PersonalKpiKey } from "@/lib/personalDashboardShared";

const KPI_ICONS: Record<PersonalKpiKey, LucideIcon> = {
  annualPremium: Wallet,
  issuedPremium: FileCheck2,
  chargebackPremium: FileX2,
  policiesSubmitted: FileText,
  activePolicies: ShieldCheck,
  avgCaseSize: DollarSign,
  goalCompletionPercentage: Target,
  goalRemaining: Flag,
};

function formatKpiValue(format: "currency" | "count" | "percent", value: number | undefined) {
  if (value === undefined) return "—";
  if (format === "currency") {
    return value.toLocaleString("en-US", { style: "currency", currency: "USD", maximumFractionDigits: 0 });
  }
  if (format === "percent") return `${value.toFixed(0)}%`;
  return Math.round(value).toLocaleString("en-US");
}

// Lower is the good direction for these two (money paid back out,
// distance left to a goal) — every other tile here is the opposite (more
// premium, more policies, closer to 100% is good).
const LOWER_IS_BETTER: Partial<Record<PersonalKpiKey, true>> = {
  chargebackPremium: true,
  goalRemaining: true,
};

function DeltaBadge({
  value,
  previousValue,
  lowerIsBetter,
}: {
  value: number | undefined;
  previousValue: number | undefined;
  lowerIsBetter?: boolean;
}) {
  if (value === undefined || previousValue === undefined || previousValue === 0) return null;
  const change = ((value - previousValue) / previousValue) * 100;
  if (!Number.isFinite(change) || Math.round(change) === 0) return null;
  const isUp = change > 0;
  const isGood = lowerIsBetter ? !isUp : isUp;
  const Icon = isUp ? ArrowUpRight : ArrowDownRight;
  return (
    <span className={cn("flex items-center gap-0.5 text-xs font-semibold", isGood ? "text-green-light" : "text-red-light")}>
      <Icon className="h-3.5 w-3.5" />
      {Math.abs(change).toFixed(0)}%
    </span>
  );
}

type KpiEntry = { value: number; previousValue?: number; label?: string; format?: "currency" | "count" | "percent" };

// Chargeback Premium is the one tile on this grid where "up" is
// unambiguously bad (money paid out coming back) — so it's the one case
// color is earned rather than decorative. Flags only when it's actually
// worse than the prior period, never as a permanent label color.
function isElevatedChargeback(kpiKey: PersonalKpiKey, entry: KpiEntry | undefined) {
  if (kpiKey !== "chargebackPremium") return false;
  if (entry?.value === undefined || entry?.previousValue === undefined) return false;
  if (entry.previousValue <= 0) return false;
  return entry.value > entry.previousValue;
}

function KpiCard({ kpiKey, entry }: { kpiKey: PersonalKpiKey; entry: KpiEntry | undefined }) {
  const animated = useCountUp(entry?.value);
  const Icon = KPI_ICONS[kpiKey];
  const meta = PERSONAL_KPI_META[kpiKey];
  const label = entry?.label ?? meta.label;
  const format = entry?.format ?? meta.format;
  const elevated = isElevatedChargeback(kpiKey, entry);

  return (
    <motion.div
      initial={{ opacity: 0, y: 12 }}
      animate={{ opacity: 1, y: 0 }}
      // No per-card stagger (used to be index * 0.035s) — with 6+ tiles that
      // cascades long enough to catch mid-fade in a screenshot or a quick
      // glance, reading as broken/glitchy rather than a single clean
      // entrance. All tiles now fade up together instead.
      transition={{ duration: 0.35, ease: "easeOut" }}
      whileHover={{ y: -2 }}
      title={meta.explain}
    >
      <PremiumPanel className="h-full p-4 transition-colors duration-200 hover:border-copper-dim-gradient">
        <div className="flex items-center justify-between">
          <div
            className={cn(
              "flex h-9 w-9 items-center justify-center rounded-lg border",
              elevated ? "border-red/40 bg-red/15" : "border-border",
            )}
          >
            <Icon className={cn("h-4.5 w-4.5", elevated ? "text-red-light" : "text-[var(--copper-metal)]")} />
          </div>
          <DeltaBadge
            value={entry?.value}
            previousValue={entry?.previousValue}
            lowerIsBetter={LOWER_IS_BETTER[kpiKey]}
          />
        </div>
        <p className="mt-3 truncate text-[13px] text-muted">{label}</p>
        {/* Space Grotesk — matches the Outbound/Social Suite's own stat-tile
            number (suite-mockup.css's .stat-value) instead of the plain
            body font, so the same "big number in a tile" pattern reads as
            one shared component everywhere it appears. */}
        <p
          className="mt-0.5 text-[26px] leading-tight font-bold text-white"
          style={{ fontFamily: "var(--font-space-grotesk), system-ui, sans-serif" }}
        >
          {formatKpiValue(format, animated)}
        </p>
      </PremiumPanel>
    </motion.div>
  );
}

export function KpiGrid({ data }: { data: PersonalKpiData }) {
  return (
    <div className="grid grid-cols-2 gap-3 sm:grid-cols-3 lg:grid-cols-4">
      {PERSONAL_KPI_KEYS.map((key) => (
        <KpiCard key={key} kpiKey={key} entry={data[key]} />
      ))}
    </div>
  );
}
