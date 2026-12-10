"use client";

import { useEffect, useState, type CSSProperties } from "react";
import Image from "next/image";
import { motion } from "motion/react";
import { cn } from "@/lib/cn";
import { optimizableImageUrl } from "@/lib/profileImage";
import { useCountUp } from "@/lib/useCountUp";

const POLL_MS = 20000;

type Ranking = {
  id: string;
  name: string;
  profileImageUrl: string | null;
  issuedAP: number;
  issuedCount: number;
};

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

// The lineup strip's own ring + glow, alternating cyan/pink per slot and
// fading in intensity further down the rank — a plain border would read
// flat next to the rest of this neon treatment.
function lineupRingStyle(index: number): CSSProperties {
  const color = index % 2 === 0 ? CYAN : PINK;
  const glow = index < 2 ? 0.55 : index < 4 ? 0.4 : 0.3;
  return {
    border: `2px solid ${color}`,
    boxShadow: `0 0 ${12 - index}px rgba(${color === CYAN ? "34,211,238" : "247,37,133"},${glow})`,
  };
}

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

  const lineup = rankings.slice(0, 6);
  const leaderAP = rankings[0]?.issuedAP ?? 0;

  return (
    <div
      className="relative overflow-hidden rounded-2xl px-5 py-7 sm:px-10 sm:py-9"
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
          <p className="py-10 text-center text-sm" style={{ color: TEXT }}>
            Loading...
          </p>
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
            <span
              className="font-scoreboard mb-2 block text-[10px] font-bold tracking-[0.18em]"
              style={{ color: "#5b6a82" }}
            >
              SQUAD LINEUP
            </span>
            <div className="mb-5 flex items-end" aria-hidden="true">
              {lineup.map((agent, i) => (
                <div
                  key={agent.id}
                  className={cn(
                    "overflow-hidden rounded-full",
                    i > 0 && "-ml-3.5",
                    i % 2 === 1 && "-translate-y-1.5",
                  )}
                  style={{ ...lineupRingStyle(i), zIndex: lineup.length - i }}
                >
                  <Avatar
                    url={agent.profileImageUrl}
                    name={agent.name}
                    sizeClassName="h-11 w-11 sm:h-[50px] sm:w-[50px]"
                    pixels={100}
                  />
                </div>
              ))}
            </div>

            <div className="mb-6 flex items-baseline gap-2">
              <span
                className="font-scoreboard text-2xl font-black sm:text-3xl"
                style={{
                  backgroundImage: `linear-gradient(90deg, ${CYAN}, ${PINK})`,
                  WebkitBackgroundClip: "text",
                  backgroundClip: "text",
                  WebkitTextFillColor: "transparent",
                }}
              >
                <AnimatedAP value={leaderAP} />
              </span>
              <span className="text-xs font-medium sm:text-sm" style={{ color: "#7c8aa0" }}>
                leading this month
              </span>
            </div>

            <div className="max-h-[560px] space-y-0 overflow-y-auto">
              {rankings.map((agent, i) => {
                const rank = i + 1;
                const badgeColor = rank === 1 ? CYAN : rank === 2 ? PINK : "rgba(255,255,255,0.18)";
                const badgeTextColor = rank === 1 ? CYAN : rank === 2 ? "#f98cc1" : "#aab4c4";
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
                          color: badgeTextColor,
                          background: rank <= 2 ? `${badgeColor}1a` : "rgba(255,255,255,0.05)",
                          border: `1px solid ${badgeColor}`,
                          boxShadow: rank <= 2 ? `0 0 8px ${badgeColor}59` : undefined,
                        }}
                      >
                        {String(rank).padStart(2, "0")}
                      </span>
                      <div
                        className="h-[34px] w-[34px] shrink-0 overflow-hidden rounded-full"
                        style={{ border: `1px solid ${rank <= 2 ? badgeColor + "80" : "rgba(255,255,255,0.18)"}` }}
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
                        style={{ color: rank === 1 ? CYAN : TEXT }}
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
