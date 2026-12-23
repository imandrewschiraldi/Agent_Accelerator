"use client";

import { useState } from "react";
import Link from "next/link";
import { ArrowDownRight, ArrowRight, ArrowUpRight, Sparkles } from "lucide-react";
import { useCountUp } from "@/lib/useCountUp";
import { CommissionsPaidCardData } from "@/lib/personalDashboardShared";
import { DashboardRange } from "@/lib/dashboardRange";
import { COMMISSION_ADVANCE_RATE } from "@/lib/commission";
import { persistencyPayoutRate } from "@/lib/persistency";

const RANGE_PILL_LABEL: Record<DashboardRange, string> = {
  daily: "Today",
  weekly: "This Week",
  monthly: "This Month",
  ytd: "This Year",
  all: "All Time",
};

const RANGE_DELTA_LABEL: Record<DashboardRange, string> = {
  daily: "vs yesterday",
  weekly: "vs last week",
  monthly: "vs last month",
  ytd: "vs last year",
  all: "",
};

const RANGE_TAB_LABEL: Record<DashboardRange, string> = {
  daily: "1D",
  weekly: "1W",
  monthly: "1M",
  ytd: "1Y",
  all: "ALL",
};
const RANGE_TAB_ORDER: DashboardRange[] = ["daily", "weekly", "monthly", "ytd", "all"];

const currency = (n: number) =>
  n.toLocaleString("en-US", { style: "currency", currency: "USD", maximumFractionDigits: 0 });

/**
 * The dashboard's hero stat — deliberately its own card, not a KpiGrid
 * tile, since it's meant to be photogenic enough to screenshot on its own.
 * The number uses the shared .metal-copper-text gradient (app/globals.css,
 * sampled from the real logo) so it reads as the exact same copper the
 * rest of the app uses.
 */
export function CommissionsPaidCard({
  data,
  range,
  onRangeChange,
}: {
  data: CommissionsPaidCardData;
  range: DashboardRange;
  onRangeChange?: (range: DashboardRange) => void;
}) {
  // Off by default: the headline number is the full commission the
  // business written is worth. Toggling Advance shows what's actually
  // been advanced so far — the same figure × the 9-month advance rate.
  const [showAdvance, setShowAdvance] = useState(false);
  const multiplier = showAdvance ? COMMISSION_ADVANCE_RATE : 1;
  const value = data.value * multiplier;
  const previousValue = data.previousValue * multiplier;
  const animated = useCountUp(value);
  const delta = value - previousValue;
  const showDelta = range !== "all" && previousValue > 0;
  const isUp = delta >= 0;
  const DeltaIcon = isUp ? ArrowUpRight : ArrowDownRight;
  const percentChange = showDelta ? (Math.abs(delta) / previousValue) * 100 : null;

  // Same persistency rate Bonus Volume projects its own payout with —
  // applied to whatever's currently on screen (full value, or the
  // Advance-toggled figure) so the two numbers stay on the same basis
  // instead of one including the advance haircut and the other not.
  const payoutRate = persistencyPayoutRate(data.persistencyPct);
  const projectedValue = value * payoutRate;

  // A compact SVG area/line chart (no charting library needed) tracing the
  // trailing 6 months, scaled into a 300x72 box.
  const trendValues = data.trend.map((t) => t.value);
  const maxTrendValue = Math.max(1, ...trendValues);
  const minTrendValue = Math.min(0, ...trendValues);
  const trendRange = Math.max(1, maxTrendValue - minTrendValue);
  const trendCoords = trendValues.map((v, i) => ({
    x: trendValues.length > 1 ? (i / (trendValues.length - 1)) * 300 : 150,
    y: 68 - ((v - minTrendValue) / trendRange) * 64,
  }));
  const linePoints = trendCoords.map((p) => `${p.x},${p.y}`).join(" ");
  const areaPoints = `0,72 ${linePoints} 300,72`;
  const lastPoint = trendCoords[trendCoords.length - 1];

  return (
    <div className="relative mb-5 overflow-hidden rounded-[20px] border border-border bg-surface p-[18px_28px]">
      <div className="relative">
        <div className="mb-2.5 flex items-center justify-between gap-2">
          <button
            type="button"
            onClick={() => setShowAdvance((s) => !s)}
            aria-pressed={showAdvance}
            className={`rounded-full border px-3 py-[5px] text-[11px] font-bold tracking-[0.08em] uppercase transition-colors ${
              showAdvance ? "toggle-pill-active" : "border-border text-muted hover:text-foreground"
            }`}
          >
            Advance
          </button>
          <div className="flex items-center gap-2">
            <span className="rounded-full border border-border px-3 py-[5px] text-[11px] font-bold tracking-[0.08em] text-muted uppercase">
              {RANGE_PILL_LABEL[range]}
            </span>
            {/* eslint-disable-next-line @next/next/no-img-element */}
            <img
              src="/tier1-logo-transparent.png"
              alt="Tier 1 Financial"
              className="h-7 w-auto"
              style={{ filter: "grayscale(1) brightness(0) invert(1)", opacity: 0.65 }}
            />
          </div>
        </div>

        <p className="font-condensed mb-1.5 flex items-center gap-1.5 text-base font-extrabold tracking-[0.18em] uppercase">
          <Sparkles className="h-3.5 w-3.5 text-[var(--copper-metal)]" />
          <span className="metal-copper-text">
            Commissions Paid{showAdvance ? " · 75% Advance" : ""}
          </span>
        </p>
        {/* Montserrat — not the old digital-scoreboard face (Orbitron),
            and not plain Inter either (rejected) — a clean geometric sans
            closer to the look of real fintech balance cards. */}
        <p
          className="text-[68px] leading-none font-bold tracking-tight"
          style={{ fontFamily: "var(--font-montserrat), system-ui, sans-serif" }}
        >
          <span className="metal-copper-text">{currency(animated ?? value)}</span>
        </p>

        {showDelta && (
          <div className="mt-3 border-t border-border pt-3">
            <span
              className={`font-condensed flex items-center gap-1 text-[13px] font-extrabold tracking-[0.04em] uppercase ${
                isUp ? "text-green-light" : "text-red-light"
              }`}
            >
              <DeltaIcon className="h-3.5 w-3.5" />
              {isUp ? "+" : "-"}
              {currency(Math.abs(delta))}
              {percentChange !== null ? ` (${percentChange.toFixed(1)}%)` : ""} {RANGE_DELTA_LABEL[range]}
            </span>
          </div>
        )}

        <div className="mt-4 flex items-stretch gap-4 border-t border-border pt-4">
          <div className="min-w-0 flex-[3]">
            <div className="mb-1 flex items-center justify-between gap-2">
              <span className="text-[11px] font-bold tracking-[0.08em] text-muted uppercase">Last 6 Months</span>
              <div className="flex items-center gap-1.5 text-[9px] text-muted">
                {data.trend[0]?.label}
                <span className="opacity-50">–</span>
                {data.trend[data.trend.length - 1]?.label}
              </div>
            </div>
            <svg viewBox="0 0 300 72" preserveAspectRatio="none" className="h-[72px] w-full overflow-visible">
              <defs>
                <linearGradient id="commissionsTrendFill" x1="0" y1="0" x2="0" y2="1">
                  <stop offset="0%" stopColor="var(--copper-metal-hi)" stopOpacity="0.35" />
                  <stop offset="100%" stopColor="var(--copper-metal-hi)" stopOpacity="0" />
                </linearGradient>
              </defs>
              <polygon points={areaPoints} fill="url(#commissionsTrendFill)" />
              <polyline
                points={linePoints}
                fill="none"
                stroke="var(--copper-metal-hi)"
                strokeWidth="2"
                strokeLinejoin="round"
                strokeLinecap="round"
              />
              {lastPoint && <circle cx={lastPoint.x} cy={lastPoint.y} r="3.5" fill="var(--copper-metal-hi)" />}
            </svg>
            <div className="mt-2 flex items-center gap-1">
              {RANGE_TAB_ORDER.map((r) => (
                <button
                  key={r}
                  type="button"
                  disabled={!onRangeChange}
                  onClick={() => onRangeChange?.(r)}
                  className={`rounded-full px-2 py-[3px] text-[10px] font-bold tracking-[0.04em] transition-colors ${
                    r === range ? "toggle-pill-active" : "text-muted hover:text-foreground"
                  }`}
                >
                  {RANGE_TAB_LABEL[r]}
                </button>
              ))}
            </div>
          </div>

          <div className="flex min-w-0 flex-[2] flex-col justify-between border-l border-border pl-4">
            <div>
              <p className="text-[11px] font-bold tracking-[0.08em] text-muted uppercase">After Persistency</p>
              <p className="mt-1 text-lg font-bold" style={{ color: "var(--green-light)" }}>
                {currency(projectedValue)}
              </p>
              <p className="text-[11px] text-muted">
                {data.persistencyPct !== null ? `${Math.round(data.persistencyPct)}% persistency` : "new-agent rate"} ·{" "}
                {Math.round(payoutRate * 100)}% payout
              </p>
            </div>
            <Link
              href="/book-of-business"
              className="flex items-center gap-1 text-xs font-bold text-muted transition-colors hover:text-foreground"
            >
              Book of Business
              <ArrowRight className="h-3 w-3" />
            </Link>
          </div>
        </div>
      </div>
    </div>
  );
}
