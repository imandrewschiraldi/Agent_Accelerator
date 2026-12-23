"use client";

import { useEffect, useState } from "react";
import Image from "next/image";
import { motion } from "motion/react";
import { cn } from "@/lib/cn";
import { optimizableImageUrl } from "@/lib/profileImage";
import { useCountUp } from "@/lib/useCountUp";
import { Skeleton } from "@/components/ui/Skeleton";

const POLL_MS = 20000;

type Ranking = {
  id: string;
  name: string;
  profileImageUrl: string | null;
  issuedAP: number;
  issuedCount: number;
};
type PodiumSlot = Ranking | { id: string; placeholder: true };

// Full dollar figure with thousands separators ("$11,453") rather than a
// rounded "$11.5K" — the agent wants to see their exact annual premium,
// not a compacted approximation.
function formatAP(value: number) {
  return `$${Math.round(value).toLocaleString("en-US")}`;
}

function AnimatedAP({
  value,
  className,
}: {
  value: number;
  className?: string;
}) {
  const animated = useCountUp(value);
  return <span className={className}>{formatAP(animated ?? 0)}</span>;
}

// This whole stage is a fixed dark "arena" by design, regardless of the
// site's light/dark toggle (only the page behind it changes with theme),
// so every color here is a literal value, not a theme token — bare
// Tailwind color names like `white`/`muted`/`border` resolve to this app's
// theme-remapped tokens (app/globals.css redefines them per light/dark),
// which would make text go dark-on-dark here in light mode.
const CYAN = "#22d3ee";
const PINK = "#f72585";
const TEXT = "#eef3fb";

// Two-letter initials (first + last name) rather than just one.
function initials(name: string) {
  const parts = name.trim().split(/\s+/);
  if (parts.length === 1) return parts[0].charAt(0).toUpperCase();
  return (parts[0].charAt(0) + parts[parts.length - 1].charAt(0)).toUpperCase();
}

// `pixels` drives next/image's actual optimized output size (2x the
// biggest on-screen size it's used at, for retina) — a plain <img> here
// would just hand the browser whatever resolution was originally uploaded
// and let it naively scale that, which is what was reading as blurry at
// the lineup's larger avatar sizes. Unstyled/borderless — callers wrap
// this in their own neon ring so the same Avatar works for the lineup
// strip and the list rows.
function Avatar({
  url,
  name,
  sizeClassName,
  pixels = 72,
}: {
  url: string | null;
  name: string;
  sizeClassName: string;
  pixels?: number;
}) {
  // Only for a URL next/image is actually configured to optimize (see
  // lib/profileImage.ts) — anything else throws at render, and this is a
  // shared page everyone views, so one entrant's bad URL would otherwise
  // crash it for the whole agency, not just that one account.
  const src = optimizableImageUrl(url);
  return src ? (
    <Image
      src={src}
      alt=""
      width={pixels}
      height={pixels}
      quality={90}
      className={cn("shrink-0 rounded-full object-cover", sizeClassName)}
    />
  ) : (
    <div
      className={cn(
        "flex shrink-0 items-center justify-center rounded-full text-xs font-bold sm:text-sm",
        sizeClassName,
      )}
      style={{ backgroundColor: "#11131D", color: TEXT }}
    >
      {initials(name)}
    </div>
  );
}

// The top-3 podium's own per-rank sizing/color — #1 biggest and elevated,
// #2/#3 smaller on either side, same cyan/pink/neutral scheme the rest of
// the list uses, just scaled up since this trio now sits in its own
// section above everyone else instead of as ordinary rows.
const PODIUM_THEME = [
  {
    rank: 1,
    order: "sm:order-2",
    elevated: true,
    color: CYAN,
    glow: "rgba(34,211,238,0.55)",
    avatarSize: "h-16 w-16 sm:h-24 sm:w-24",
    avatarPixels: 192,
    nameSize: "text-sm sm:text-lg",
    apSize: "text-xl sm:text-3xl",
  },
  {
    rank: 2,
    order: "sm:order-1",
    elevated: false,
    color: PINK,
    glow: "rgba(247,37,133,0.45)",
    avatarSize: "h-14 w-14 sm:h-[76px] sm:w-[76px]",
    avatarPixels: 152,
    nameSize: "text-xs sm:text-base",
    apSize: "text-lg sm:text-2xl",
  },
  {
    rank: 3,
    order: "sm:order-3",
    elevated: false,
    color: "rgba(255,255,255,0.4)",
    glow: "rgba(255,255,255,0.18)",
    avatarSize: "h-14 w-14 sm:h-[76px] sm:w-[76px]",
    avatarPixels: 152,
    nameSize: "text-xs sm:text-base",
    apSize: "text-lg sm:text-2xl",
  },
] as const;

export function LeaderboardPanel() {
  const [rankings, setRankings] = useState<Ranking[]>([]);
  const [loading, setLoading] = useState(true);
  const [loadError, setLoadError] = useState<string | null>(null);

  useEffect(() => {
    let cancelled = false;
    let first = true;

    function load() {
      if (first) {
        setLoading(true);
        first = false;
      }
      // No `period` param — this board is always "live" (the server
      // defaults an absent/invalid period to the current month).
      fetch("/api/portal/leaderboard")
        .then(async (res) => {
          if (!res.ok) {
            const body = await res.json().catch(() => null);
            throw new Error(
              body?.error ?? `Failed to load leaderboard (${res.status})`,
            );
          }
          return res.json();
        })
        .then((data) => {
          if (cancelled) return;
          setRankings(data.rankings ?? []);
          setLoading(false);
          setLoadError(null);
        })
        .catch((err) => {
          if (cancelled) return;
          setLoadError(
            err instanceof Error ? err.message : "Failed to load leaderboard.",
          );
          setLoading(false);
        });
    }

    load();
    const interval = setInterval(load, POLL_MS);
    return () => {
      cancelled = true;
      clearInterval(interval);
    };
  }, []);

  const top3: PodiumSlot[] = Array.from(
    { length: 3 },
    (_, i) => rankings[i] ?? { id: `empty-${i}`, placeholder: true },
  );
  const rest = rankings.slice(3);
  const leaderAP = rankings[0]?.issuedAP ?? 0;

  return (
    <div
      className="relative min-h-[calc(100dvh-74px)] overflow-hidden px-5 py-7 sm:px-10 sm:py-9"
      style={{ backgroundColor: "#07060d" }}
    >
      {/* Faint cyan grid + two corner glows, standing in for the mockup's
          circuit-board texture without a hand-drawn image asset. */}
      <div
        className="pointer-events-none absolute inset-0"
        style={{
          backgroundImage:
            "linear-gradient(rgba(34,211,238,0.05) 1px, transparent 1px), linear-gradient(90deg, rgba(34,211,238,0.05) 1px, transparent 1px)",
          backgroundSize: "28px 28px",
        }}
        aria-hidden="true"
      />
      <div
        className="pointer-events-none absolute -top-16 -left-10 h-64 w-64 rounded-full"
        style={{
          background: "radial-gradient(circle, rgba(247,37,133,0.18), transparent 70%)",
        }}
        aria-hidden="true"
      />
      <div
        className="pointer-events-none absolute -top-10 -right-16 h-64 w-64 rounded-full"
        style={{
          background: "radial-gradient(circle, rgba(34,211,238,0.18), transparent 70%)",
        }}
        aria-hidden="true"
      />

      <div className="relative">
        <div className="mb-3 flex items-center justify-between gap-3">
          <h1
            className="font-scoreboard text-2xl font-black tracking-wide sm:text-3xl"
            style={{
              backgroundImage: `linear-gradient(90deg, ${CYAN}, ${PINK})`,
              WebkitBackgroundClip: "text",
              backgroundClip: "text",
              WebkitTextFillColor: "transparent",
              filter: "drop-shadow(0 0 10px rgba(34,211,238,0.3))",
            }}
          >
            THE ARENA
          </h1>
          <span className="flex shrink-0 items-center gap-1.5">
            <span className="relative flex h-2 w-2 shrink-0" aria-hidden="true">
              <span
                className="absolute inset-0 animate-ping rounded-full"
                style={{ background: PINK, opacity: 0.6 }}
              />
              <span
                className="relative h-2 w-2 rounded-full"
                style={{ background: PINK, boxShadow: `0 0 7px ${PINK}` }}
              />
            </span>
            <span
              className="font-scoreboard text-[10px] font-bold tracking-[0.14em]"
              style={{ color: "#f98cc1" }}
            >
              LIVE
            </span>
          </span>
        </div>

        <p
          className="mb-5 max-w-xl text-xs leading-relaxed italic sm:text-sm"
          style={{ color: "#8b98ad" }}
        >
          &ldquo;Every day the scoreboard starts over at zero. There is no
          goal too big&mdash;only ideas too small. The arena doors are wide
          open. Go after your moonshot.&rdquo;
        </p>

        {loading ? (
          <div className="py-6">
            <Skeleton rows={4} />
          </div>
        ) : loadError ? (
          <p className="py-10 text-center text-sm" style={{ color: "#FF8A8A" }}>
            {loadError}
          </p>
        ) : rankings.length === 0 ? (
          <p className="py-10 text-center text-sm" style={{ color: "rgba(255,255,255,0.45)" }}>
            No production logged yet this month.
          </p>
        ) : (
          <>
            {/* Top 3 — pulled out of the ranked list and sized up, in
                their own section above everyone else, #1 centered and
                elevated on wider screens (stacked in rank order on
                mobile, where there's no room for a side-by-side podium). */}
            <div className="mb-8 flex flex-col items-stretch gap-4 sm:flex-row sm:items-end sm:justify-center sm:gap-6">
              {top3.map((agent, i) => {
                const theme = PODIUM_THEME[i];
                const isPlaceholder = "placeholder" in agent;
                return (
                  <motion.div
                    key={agent.id}
                    initial={{ opacity: 0, y: 16 }}
                    animate={{ opacity: 1, y: 0 }}
                    transition={{ duration: 0.35, delay: i * 0.08 }}
                    className={cn(
                      "flex flex-1 flex-col items-center sm:flex-none sm:basis-[180px]",
                      theme.order,
                      theme.elevated && "sm:-mt-5",
                      isPlaceholder && "opacity-40",
                    )}
                  >
                    <div
                      className={cn(
                        "flex shrink-0 items-center justify-center overflow-hidden rounded-full",
                        theme.avatarSize,
                      )}
                      style={{
                        border: `2.5px solid ${theme.color}`,
                        boxShadow: `0 0 18px ${theme.glow}`,
                      }}
                    >
                      {isPlaceholder ? (
                        <div
                          className="flex h-full w-full items-center justify-center rounded-full border-2 border-dashed text-sm"
                          style={{ borderColor: "rgba(255,255,255,0.2)", color: "rgba(255,255,255,0.35)" }}
                        >
                          &mdash;
                        </div>
                      ) : (
                        <Avatar
                          url={agent.profileImageUrl}
                          name={agent.name}
                          sizeClassName="h-full w-full"
                          pixels={theme.avatarPixels}
                        />
                      )}
                    </div>
                    <span
                      className="font-scoreboard relative z-10 -mt-3 flex h-6 w-6 shrink-0 items-center justify-center rounded-full text-[11px] font-bold sm:h-7 sm:w-7 sm:text-xs"
                      style={{
                        background: theme.color,
                        color: "#07070C",
                        boxShadow: `0 0 10px ${theme.glow}`,
                      }}
                    >
                      {theme.rank}
                    </span>
                    {!isPlaceholder && (
                      <div className="mt-2 text-center">
                        <p
                          className={cn("truncate font-bold", theme.nameSize)}
                          style={{ color: TEXT }}
                        >
                          {agent.name}
                        </p>
                        <p className="text-[10.5px] sm:text-xs" style={{ color: "#7c8aa0" }}>
                          {agent.issuedCount} {agent.issuedCount === 1 ? "Policy" : "Policies"}
                        </p>
                        <p
                          className={cn("font-scoreboard mt-1 font-black", theme.apSize)}
                          style={{ color: theme.color, textShadow: `0 0 14px ${theme.glow}` }}
                        >
                          <AnimatedAP value={agent.issuedAP} />
                        </p>
                      </div>
                    )}
                  </motion.div>
                );
              })}
            </div>

            {rest.length > 0 && (
              <div className="mb-3 flex items-center gap-3" aria-hidden="true">
                <span
                  className="font-scoreboard text-[10px] font-bold tracking-[0.18em]"
                  style={{ color: "#5b6a82" }}
                >
                  THE REST
                </span>
                <div className="h-px flex-1" style={{ background: "rgba(255,255,255,0.08)" }} />
              </div>
            )}

            <div className="max-h-[560px] space-y-0 overflow-y-auto">
              {rest.map((agent, i) => {
                const rank = i + 4;
                const pct = leaderAP > 0 ? Math.max(4, Math.round((agent.issuedAP / leaderAP) * 100)) : 0;
                return (
                  <motion.div
                    key={agent.id}
                    initial={{ opacity: 0, x: -6 }}
                    animate={{ opacity: 1, x: 0 }}
                    transition={{ duration: 0.3, delay: Math.min(i, 10) * 0.03 }}
                    className="border-b py-3"
                    style={{ borderBottomColor: "rgba(255,255,255,0.06)" }}
                  >
                    <div className="mb-1.5 flex items-center gap-3">
                      <span
                        className="font-scoreboard flex h-[26px] w-[26px] shrink-0 items-center justify-center rounded-md text-[11px] font-bold"
                        style={{
                          color: "#aab4c4",
                          background: "rgba(255,255,255,0.05)",
                          border: "1px solid rgba(255,255,255,0.18)",
                        }}
                      >
                        {String(rank).padStart(2, "0")}
                      </span>
                      <div
                        className="h-[34px] w-[34px] shrink-0 overflow-hidden rounded-full"
                        style={{ border: "1px solid rgba(255,255,255,0.18)" }}
                      >
                        <Avatar
                          url={agent.profileImageUrl}
                          name={agent.name}
                          sizeClassName="h-full w-full"
                          pixels={72}
                        />
                      </div>
                      <div className="min-w-0 flex-1">
                        <p className="truncate text-sm font-semibold" style={{ color: TEXT }}>
                          {agent.name}
                        </p>
                        <p className="text-[10.5px]" style={{ color: "#7c8aa0" }}>
                          {agent.issuedCount} {agent.issuedCount === 1 ? "Policy" : "Policies"}
                        </p>
                      </div>
                      <p
                        className="font-scoreboard shrink-0 text-sm font-bold sm:text-base"
                        style={{ color: TEXT }}
                      >
                        <AnimatedAP value={agent.issuedAP} />
                      </p>
                    </div>
                    <div
                      className="ml-[46px] h-[3px] overflow-hidden rounded-full"
                      style={{ backgroundColor: "rgba(255,255,255,0.07)" }}
                    >
                      <div
                        className="h-full rounded-full"
                        style={{
                          width: `${pct}%`,
                          background: `linear-gradient(90deg, ${CYAN}, ${PINK})`,
                        }}
                      />
                    </div>
                  </motion.div>
                );
              })}
            </div>
          </>
        )}
      </div>
    </div>
  );
}
