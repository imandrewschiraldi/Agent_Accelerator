"use client";

import { useState } from "react";
import Link from "next/link";
import { ArrowDownRight, ArrowRight, ArrowUpRight } from "lucide-react";
import { useCountUp } from "@/lib/useCountUp";
import { CommissionsPaidCardData } from "@/lib/personalDashboardShared";
import { DashboardRange } from "@/lib/dashboardRange";
import { COMMISSION_ADVANCE_RATE } from "@/lib/commission";
import { persistencyPayoutRate } from "@/lib/persistency";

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
 * The number renders as a dot-matrix LED scoreboard face (radial-gradient
 * dots clipped to Orbitron glyphs) rather than the app's usual copper
 * gradient text.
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
  // trailing 6 months, scaled into a 300x54 box.
  const trendValues = data.trend.map((t) => t.value);
  const maxTrendValue = Math.max(1, ...trendValues);
  const minTrendValue = Math.min(0, ...trendValues);
  const trendRange = Math.max(1, maxTrendValue - minTrendValue);
  const trendCoords = trendValues.map((v, i) => ({
    x: trendValues.length > 1 ? (i / (trendValues.length - 1)) * 300 : 150,
    y: 50 - ((v - minTrendValue) / trendRange) * 46,
  }));
  const linePoints = trendCoords.map((p) => `${p.x},${p.y}`).join(" ");
  const areaPoints = `0,54 ${linePoints} 300,54`;
  const lastPoint = trendCoords[trendCoords.length - 1];

  return (
    <div
      className="relative mb-5 w-full max-w-[680px] overflow-hidden rounded-[20px] border border-border bg-surface"
      style={{ padding: "12px 26px" }}
    >
      <div className="relative">
        <div className="mb-1 flex items-end justify-between gap-2">
          <button
            type="button"
            onClick={() => setShowAdvance((s) => !s)}
            aria-pressed={showAdvance}
            className={`rounded-full border px-2 py-[2px] text-[9px] font-bold tracking-[0.06em] uppercase transition-colors ${
              showAdvance ? "toggle-pill-active" : "border-border text-muted hover:text-foreground"
            }`}
          >
            Advance
          </button>
          {/* eslint-disable-next-line @next/next/no-img-element */}
          <img
            src="/tier1-logo-transparent.png"
            alt="Tier 1 Financial"
            className="h-9 w-auto"
            style={{ filter: "grayscale(1) brightness(0) invert(1)", opacity: 0.65 }}
          />
        </div>

        <div className="flex items-stretch gap-6">
          <div className="flex min-w-0 flex-[3] flex-col justify-center">
            <p className="font-condensed mb-1 text-[10px] font-extrabold tracking-[0.08em] whitespace-nowrap text-foreground uppercase">
              Commissions Paid · {showAdvance ? "75% Advance" : "Total Income"}
            </p>
            {/* Dot-matrix LED scoreboard face: Orbitron glyphs filled with
                the same left-to-right dark-to-light copper gradient as the
                trend line and the Commissions by Carrier bars, then masked
                into dots at the same pitch a real scoreboard's "unlit"
                dots use around its lit segments. */}
            <p
              className="leading-none font-bold tracking-tight"
              style={{
                fontFamily: "var(--font-scoreboard), system-ui, sans-serif",
                fontSize: 56,
                backgroundImage:
                  "linear-gradient(90deg, var(--copper-metal), var(--copper-metal-hi))",
                WebkitBackgroundClip: "text",
                backgroundClip: "text",
                color: "transparent",
                WebkitMaskImage: "radial-gradient(circle, white 1.5px, transparent 1.8px)",
                maskImage: "radial-gradient(circle, white 1.5px, transparent 1.8px)",
                WebkitMaskSize: "4.6px 4.6px",
                maskSize: "4.6px 4.6px",
                filter: "brightness(1.25) drop-shadow(0 0 3px rgba(240,160,90,0.65))",
              }}
            >
              {currency(animated ?? value)}
            </p>
            {showDelta && (
              <span
                className={`font-condensed mt-2 flex items-center gap-1 text-[12px] font-extrabold tracking-[0.04em] uppercase ${
                  isUp ? "text-green-light" : "text-red-light"
                }`}
              >
                <DeltaIcon className="h-3 w-3" />
                {isUp ? "+" : "-"}
                {currency(Math.abs(delta))}
                {percentChange !== null ? ` (${percentChange.toFixed(1)}%)` : ""} {RANGE_DELTA_LABEL[range]}
              </span>
            )}
          </div>

          <div className="flex min-w-0 flex-[2] flex-col justify-between border-l border-border pl-5">
            <div>
              <div className="mb-1 flex items-center justify-between gap-2">
                <span className="text-[10px] font-bold tracking-[0.08em] text-muted uppercase">Last 6 Months</span>
                <div className="flex items-center gap-1 text-[9px] text-muted">
                  {data.trend[0]?.label}
                  <span className="opacity-50">–</span>
                  {data.trend[data.trend.length - 1]?.label}
                </div>
              </div>
              <svg
                viewBox="0 0 300 54"
                preserveAspectRatio="none"
                className="h-[54px] w-full overflow-visible"
                style={{ filter: "brightness(1.25)" }}
              >
                <defs>
                  <linearGradient id="commissionsTrendFill" x1="0" y1="0" x2="0" y2="1">
                    <stop offset="0%" stopColor="var(--copper-metal-hi)" stopOpacity="0.35" />
                    <stop offset="100%" stopColor="var(--copper-metal-hi)" stopOpacity="0" />
                  </linearGradient>
                  {/* Same left-to-right dark-to-light copper gradient as the
                      bars on the Commissions by Carrier card next to this
                      one, so the two cards' copper reads as one treatment. */}
                  <linearGradient id="commissionsTrendStroke" x1="0" y1="0" x2="1" y2="0">
                    <stop offset="0%" stopColor="var(--copper-metal)" />
                    <stop offset="100%" stopColor="var(--copper-metal-hi)" />
                  </linearGradient>
                </defs>
                <polygon points={areaPoints} fill="url(#commissionsTrendFill)" />
                <polyline
                  points={linePoints}
                  fill="none"
                  stroke="url(#commissionsTrendStroke)"
                  strokeWidth="2"
                  strokeLinejoin="round"
                  strokeLinecap="round"
                />
                {lastPoint && <circle cx={lastPoint.x} cy={lastPoint.y} r="3" fill="var(--copper-metal-hi)" />}
              </svg>
              <div className="mt-1.5 flex items-center gap-1">
                {RANGE_TAB_ORDER.map((r) => (
                  <button
                    key={r}
                    type="button"
                    disabled={!onRangeChange}
                    onClick={() => onRangeChange?.(r)}
                    className={`rounded-full px-1.5 py-[2px] text-[9px] font-bold tracking-[0.04em] transition-colors ${
                      r === range ? "toggle-pill-active" : "text-muted hover:text-foreground"
                    }`}
                  >
                    {RANGE_TAB_LABEL[r]}
                  </button>
                ))}
              </div>
            </div>

            <div className="mt-2 flex items-end justify-between gap-2 border-t border-border pt-2">
              <div>
                <p className="text-[10px] font-bold tracking-[0.08em] text-muted uppercase">After Persistency</p>
                <p className="text-sm font-bold" style={{ color: "var(--green-light)" }}>
                  {currency(projectedValue)}{" "}
                  <span className="text-[10px] font-normal text-muted">at {Math.round(payoutRate * 100)}% payout</span>
                </p>
              </div>
              <Link
                href="/book-of-business"
                className="flex items-center gap-1 text-[11px] font-bold text-muted transition-colors hover:text-foreground"
              >
                Book of Business
                <ArrowRight className="h-3 w-3" />
              </Link>
            </div>
          </div>
        </div>
      </div>
    </div>
  );
}
