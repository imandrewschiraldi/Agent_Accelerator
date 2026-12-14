"use client";

import { useState } from "react";
import { ChevronRight } from "lucide-react";
import { Card } from "@/components/ui/Card";
import { SectionLabel } from "@/components/portal/overview/SectionLabel";
import { cn } from "@/lib/cn";
import { formatCurrency } from "@/lib/formatMoney";
import type { PromotionStatus } from "@/lib/promotionTracker";
import { RANK_LADDER, rankByCode, type RankCode, type RankDef } from "@/lib/promotionRanks";

/** One rank's requirements as plain text, for the future-level hover
 *  tooltips below — client-safe (RANK_LADDER has no `db` import), so this
 *  reads the exact same numbers the server's progress bar is judged
 *  against rather than a second hand-copied description. */
function requirementText(rank: RankDef): string {
  if (rank.volumeType === "PERSONAL") {
    return `${formatCurrency(rank.threshold)} personal volume.`;
  }
  const parts = [`${formatCurrency(rank.threshold)} team volume`];
  if (rank.altPersonalThreshold !== undefined) {
    parts[0] += ` (or ${formatCurrency(rank.altPersonalThreshold)} personal)`;
  }
  if (rank.writerMinimum !== undefined) {
    parts.push(`${rank.writerMinimum}+ active writers`);
  }
  if (rank.downlineRequirement) {
    const slots = Object.entries(rank.downlineRequirement).map(
      ([code, count]) => `${count} ${rankByCode(code as RankCode).label}`,
    );
    if (slots.length > 0) parts.push(slots.join(", "));
  }
  return `${parts.join(" + ")}.`;
}

function formatUpdatedAt(date: Date) {
  return date.toLocaleString("en-US", {
    month: "short",
    day: "numeric",
    hour: "numeric",
    minute: "2-digit",
    timeZoneName: "short",
  });
}

/** The rank ladder as a row of filled/unfilled pills — small dots in the
 *  collapsed header, wider segments once "View requirements" is open. Same
 *  idea either way: everything up to (and including) the current level is
 *  lit, the rest stays dim. In the expanded "bars" view, hovering a
 *  not-yet-reached segment shows that rank's own requirements — not just
 *  the single "Next milestone" one below — so an agent can preview what's
 *  coming further up the ladder. */
function LevelStepper({
  level,
  total,
  variant,
  showFutureRequirements,
}: {
  level: number;
  total: number;
  variant: "dots" | "bars";
  showFutureRequirements?: boolean;
}) {
  return (
    <div className={cn("flex items-center", variant === "dots" ? "gap-1" : "gap-1.5")}>
      {Array.from({ length: total }, (_, i) => {
        const idx = i + 1;
        const rank = RANK_LADDER[i];
        const showTooltip = showFutureRequirements && idx > level && rank;
        return (
          <span key={i} className={cn("group relative", variant === "bars" && "flex-1")}>
            <span
              className={cn(
                "block rounded-full",
                variant === "dots" ? "h-1.5 w-1.5" : "h-1.5 w-full",
                idx === level
                  ? "bg-[var(--copper-metal-hi)]"
                  : idx < level
                    ? "bg-[var(--copper-metal)]"
                    : "bg-surface2",
              )}
            />
            {showTooltip && (
              <span
                role="tooltip"
                className="pointer-events-none absolute bottom-full left-1/2 z-50 mb-2 w-48 -translate-x-1/2 rounded-md border border-border bg-surface2 px-2.5 py-1.5 text-xs leading-snug font-normal text-foreground opacity-0 shadow-lg transition-opacity duration-150 group-hover:opacity-100"
              >
                <span className="block font-bold text-white">{rank.label}</span>
                {requirementText(rank)}
              </span>
            )}
          </span>
        );
      })}
    </div>
  );
}

function ProgressRing({ percent, size = 56, strokeWidth = 5 }: { percent: number; size?: number; strokeWidth?: number }) {
  const clamped = Math.min(100, Math.max(0, percent));
  const radius = (size - strokeWidth) / 2;
  const circumference = 2 * Math.PI * radius;
  const offset = circumference * (1 - clamped / 100);
  return (
    <svg width={size} height={size} className="-rotate-90 shrink-0">
      <circle cx={size / 2} cy={size / 2} r={radius} stroke="var(--color-border)" strokeWidth={strokeWidth} fill="none" />
      <circle
        cx={size / 2}
        cy={size / 2}
        r={radius}
        stroke="var(--copper-metal-hi)"
        strokeWidth={strokeWidth}
        strokeLinecap="round"
        fill="none"
        strokeDasharray={circumference}
        strokeDashoffset={offset}
      />
    </svg>
  );
}

/** Production-rank progress — the Pinnacle Promotional Chart's ladder
 *  (Associate through Senior Partner), reviewed monthly but never reset.
 *  Collapsed, it reads like Bonus/Hall of Fame's own cards; "View
 *  requirements" expands a fuller breakdown in place (same card, same
 *  shared grid row as its siblings — see OverviewClient's 3-col grid — so
 *  Bonus and Hall of Fame stretch to match rather than one card towering
 *  over the others). */
export function PromotionCard({ promotion }: { promotion: PromotionStatus }) {
  const [expanded, setExpanded] = useState(false);
  const {
    level,
    totalLevels,
    rankLabel,
    overrideLabel,
    nextRankLabel,
    nextOverrideLabel,
    nextVolumeType,
    progressVolume,
    progressTarget,
    progressPct,
    amountToGo,
  } = promotion;

  const volumeLabel = nextVolumeType === "TEAM" ? "Team volume" : "Personal volume";
  const volumeShortLabel = nextVolumeType === "TEAM" ? "Team IP" : "Personal IP";
  const volumeShortLabelLower = nextVolumeType === "TEAM" ? "team IP" : "personal IP";

  return (
    <Card data-tour="promotion-card" className="flex h-full flex-col p-5">
      <div className="mb-4 flex items-center justify-between border-b border-border pb-4">
        <SectionLabel explain="Your progress toward the next level on the Tier 1 Financial Promotional Chart, based on this calendar year's Life production. Personal volume is your own production; team volume requires downline roles to be filled by different people (someone at a higher level can fill a lower role), and your upline can set an admin floor. Reaching a rank raises your override percentage and sticks going forward.">
          <h3 className="font-condensed text-[15.5px] font-extrabold tracking-wide text-white uppercase">Promotion</h3>
        </SectionLabel>
        <span className="text-xs text-muted">
          Level {level} of {totalLevels}
        </span>
      </div>

      <div className="flex items-center justify-between gap-4">
        <div>
          <LevelStepper level={level} total={totalLevels} variant="dots" />
          <p className="mt-1.5 text-lg font-extrabold text-white">{rankLabel}</p>
          <p className="text-xs text-muted">Current Rank</p>
        </div>
        <div className="flex items-center gap-3">
          <ProgressRing percent={progressPct} />
          <div>
            <p className="text-lg font-extrabold text-white">{progressPct}%</p>
            <p className="text-xs text-muted">{volumeShortLabel}</p>
          </div>
        </div>
      </div>

      <div className="mt-4">
        {nextRankLabel ? (
          <>
            <p className="text-sm font-bold text-white">Next: {nextRankLabel}</p>
            <p className="mt-1 text-sm text-muted">
              Comp rises from {overrideLabel} to {nextOverrideLabel}.
            </p>
            <p className="mt-1 text-sm text-muted">
              {formatCurrency(amountToGo)} {volumeShortLabelLower} to go
            </p>
          </>
        ) : (
          <p className="text-sm text-muted">
            You&apos;ve reached the top of the ladder — {rankLabel}.
          </p>
        )}
      </div>

      <div className="flex-1" />

      <button
        type="button"
        onClick={() => setExpanded((e) => !e)}
        className="mt-4 flex w-full items-center justify-between border-t border-border pt-3 text-xs text-muted hover:text-foreground"
      >
        <span>Reviewed monthly</span>
        <span className="inline-flex items-center gap-1 font-condensed text-[11px] font-bold tracking-wide text-white uppercase">
          View requirements
          <ChevronRight className={cn("h-3.5 w-3.5 transition-transform", expanded && "rotate-90")} />
        </span>
      </button>

      {expanded && (
        <div className="mt-4 space-y-4 border-t border-border pt-4">
          <p className="text-xs text-muted">Life data updated {formatUpdatedAt(new Date())}</p>

          <div>
            <LevelStepper level={level} total={totalLevels} variant="bars" showFutureRequirements />
            <p className="mt-2 text-xs text-muted">
              Level {level} of {totalLevels}
            </p>
          </div>

          <div className="border-t border-border pt-4">
            <div className="flex items-center justify-between">
              <span className="text-sm font-bold text-white">Next milestone</span>
              <SectionLabel explain="What's required overall to reach this rank — team volume (or personal volume, for the lower ranks) plus any downline composition requirement. This card's progress bar only tracks the volume piece.">
                {nextRankLabel ?? "Top rank reached"}
              </SectionLabel>
            </div>

            {nextRankLabel && (
              <>
                <div className="mt-3 flex items-center justify-between text-sm">
                  <span className="text-foreground">{volumeLabel}</span>
                  <span>
                    <span className="font-bold" style={{ color: "var(--green-light)" }}>
                      {formatCurrency(progressVolume)}
                    </span>
                    <span className="text-muted"> / {formatCurrency(progressTarget)}</span>
                  </span>
                </div>
                <div className="mt-2 h-2 w-full overflow-hidden rounded-full bg-surface2">
                  <div
                    className="h-full rounded-full transition-[width] duration-700"
                    style={{
                      width: `${progressPct}%`,
                      background: "linear-gradient(90deg, var(--copper-metal-dk), var(--copper-metal-hi))",
                    }}
                  />
                </div>
                <div className="mt-2 flex items-center justify-between text-xs text-foreground">
                  <span>{progressPct}%</span>
                  <span>{formatCurrency(amountToGo)} to go</span>
                </div>
              </>
            )}
          </div>
        </div>
      )}
    </Card>
  );
}
