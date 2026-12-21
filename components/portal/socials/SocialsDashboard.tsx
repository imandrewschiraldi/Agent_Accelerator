"use client";

import { useEffect, useState } from "react";
import Link from "next/link";
import { Users, Calendar, Heart, Scissors, Quote } from "lucide-react";
import { SOCIALS_PLATFORM_META, type SocialsPlatformKey } from "@/components/portal/Sidebar";

type QueueItem = {
  id: string;
  content: string;
  status: string;
  scheduledAt: string | null;
  platforms: string[];
};

type DashboardData = {
  platformsConnected: number;
  postsThisWeek: number;
  clipSegments: number;
  sourceVideos: number;
  quoteQueueRemaining: number;
  queue: QueueItem[];
};

const PLATFORM_ENUM_TO_KEY: Record<string, SocialsPlatformKey> = {
  INSTAGRAM: "instagram",
  LINKEDIN: "linkedin",
  X: "x",
  THREADS: "threads",
  TIKTOK: "tiktok",
};

function greeting() {
  const hour = new Date().getHours();
  if (hour < 12) return "Good morning";
  if (hour < 18) return "Good afternoon";
  return "Good evening";
}

export function SocialsDashboard({ firstName }: { firstName: string }) {
  const [data, setData] = useState<DashboardData | null>(null);

  useEffect(() => {
    fetch("/api/socials/dashboard")
      .then((res) => (res.ok ? res.json() : null))
      .then((json) => json && setData(json));
  }, []);

  const today = new Date().toLocaleDateString(undefined, {
    weekday: "long",
    month: "long",
    day: "numeric",
  });

  return (
    <div>
      <div className="topbar">
        <div>
          <p className="eyebrow">{today}</p>
          <h1 className="h1">
            {greeting()}, {firstName} — let&apos;s grow your personal brand
          </h1>
        </div>
        {data && (
          <span className="pill active" style={{ display: "inline-flex", alignItems: "center", gap: 6 }}>
            {data.platformsConnected} platform{data.platformsConnected === 1 ? "" : "s"} connected
          </span>
        )}
      </div>

      {!data ? (
        <p style={{ fontSize: 13, color: "var(--sm-text-dim)" }}>Loading…</p>
      ) : (
        <>
          <div className="grid-4" style={{ marginBottom: 18 }}>
            <div className="stat-card">
              <div className="stat-top">
                <span className="stat-label">Posts this week</span>
                <div className="stat-icon" style={{ background: "rgba(251,146,60,0.16)", color: "var(--sm-orange)" }}>
                  <Calendar width={15} height={15} />
                </div>
              </div>
              <div className="stat-value">{data.postsThisWeek}</div>
            </div>
            <div className="stat-card">
              <div className="stat-top">
                <span className="stat-label">Platforms connected</span>
                <div className="stat-icon" style={{ background: "rgba(198,109,53,0.16)", color: "var(--sm-copper)" }}>
                  <Users width={15} height={15} />
                </div>
              </div>
              <div className="stat-value">{data.platformsConnected}</div>
            </div>
            <div className="stat-card">
              <div className="stat-top">
                <span className="stat-label">Clips generated</span>
                <div className="stat-icon" style={{ background: "rgba(52,211,153,0.16)", color: "var(--sm-green)" }}>
                  <Scissors width={15} height={15} />
                </div>
              </div>
              <div className="stat-value">{data.clipSegments}</div>
              <span className="delta up">From {data.sourceVideos} source videos</span>
            </div>
            <div className="stat-card">
              <div className="stat-top">
                <span className="stat-label">Quote queue</span>
                <div className="stat-icon" style={{ background: "rgba(34,211,238,0.16)", color: "var(--sm-cyan)" }}>
                  <Quote width={15} height={15} />
                </div>
              </div>
              <div className="stat-value">{data.quoteQueueRemaining}</div>
              <span style={{ fontSize: 11.5, color: "var(--sm-text-faint)" }}>quotes left to post</span>
            </div>
          </div>

          <div className="grid-2" style={{ alignItems: "start" }}>
            <div className="card">
              <div className="card-head">
                <h2 className="h2">Today&apos;s queue</h2>
                <Link href="/socials/composer" className="btn btn-outline btn-sm">
                  View all
                </Link>
              </div>
              {data.queue.length === 0 ? (
                <p style={{ fontSize: 13, color: "var(--sm-text-dim)" }}>Nothing queued yet.</p>
              ) : (
                data.queue.map((item) => (
                  <div key={item.id} className="list-row">
                    <div style={{ display: "flex", gap: 4 }}>
                      {item.platforms.map((p, i) => {
                        const key = PLATFORM_ENUM_TO_KEY[p];
                        const meta = key ? SOCIALS_PLATFORM_META[key] : undefined;
                        const Icon = meta?.icon;
                        return (
                          <span key={i} className="plat-icon" style={{ background: meta?.brandColor ?? "var(--sm-surface-hi)" }}>
                            {Icon && <Icon width={11} height={11} />}
                          </span>
                        );
                      })}
                    </div>
                    <div style={{ flex: 1, minWidth: 0 }}>
                      <div
                        style={{
                          fontSize: 13,
                          fontWeight: 600,
                          overflow: "hidden",
                          textOverflow: "ellipsis",
                          whiteSpace: "nowrap",
                        }}
                      >
                        {item.content}
                      </div>
                      <div style={{ fontSize: 11.5, color: "var(--sm-text-faint)" }}>
                        {item.scheduledAt ? new Date(item.scheduledAt).toLocaleString() : "Not scheduled"}
                      </div>
                    </div>
                    <span
                      className="pill"
                      style={item.status === "PENDING_APPROVAL" ? { color: "var(--sm-orange)", borderColor: "rgba(251,146,60,0.4)" } : undefined}
                    >
                      {item.status === "PENDING_APPROVAL" ? "Needs review" : "Scheduled"}
                    </span>
                  </div>
                ))
              )}
            </div>

            <div className="card">
              <div className="card-head">
                <h2 className="h2">Suggestions</h2>
              </div>
              {data.quoteQueueRemaining > 0 && (
                <div className="list-row">
                  <div className="stat-icon" style={{ background: "rgba(34,211,238,0.16)", color: "var(--sm-cyan)" }}>
                    <Quote width={14} height={14} />
                  </div>
                  <div style={{ flex: 1, minWidth: 0 }}>
                    <div style={{ fontSize: 13, fontWeight: 600 }}>Quote queue has {data.quoteQueueRemaining} quotes left</div>
                    <div style={{ fontSize: 11.5, color: "var(--sm-text-faint)" }}>Posted automatically on the daily schedule — see Quote Bank.</div>
                  </div>
                  <Link href="/socials/quote-bank" className="btn btn-ghost btn-sm">
                    Open
                  </Link>
                </div>
              )}
              {data.platformsConnected < 5 && (
                <div className="list-row">
                  <div className="stat-icon" style={{ background: "rgba(198,109,53,0.16)", color: "var(--sm-copper)" }}>
                    <Heart width={14} height={14} />
                  </div>
                  <div style={{ flex: 1, minWidth: 0 }}>
                    <div style={{ fontSize: 13, fontWeight: 600 }}>Connect more platforms</div>
                    <div style={{ fontSize: 11.5, color: "var(--sm-text-faint)" }}>
                      {data.platformsConnected} of 5 connected — reach more of your audience.
                    </div>
                  </div>
                  <Link href="/socials/connections" className="btn btn-ghost btn-sm">
                    Connect
                  </Link>
                </div>
              )}
              {data.quoteQueueRemaining === 0 && data.platformsConnected >= 5 && (
                <p style={{ fontSize: 13, color: "var(--sm-text-dim)" }}>Nothing new to suggest right now.</p>
              )}
            </div>
          </div>
        </>
      )}
    </div>
  );
}
