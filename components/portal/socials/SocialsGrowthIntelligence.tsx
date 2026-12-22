"use client";

import { useEffect, useState } from "react";
import { TrendingUp, Users, Eye, Percent, Loader2 } from "lucide-react";
import { SOCIALS_PLATFORM_META, type SocialsPlatformKey } from "@/components/portal/Sidebar";

type AnalyticsResponse = {
  connected: boolean;
  followers: number;
  reach: number;
  reachDeltaPct: number;
  engagementRatePct: number;
  engagementRateDeltaPts: number;
  newFollowers: number;
  newFollowersDelta: number;
  weeklyViews: { week: string; views: number }[];
  byPlatform: { label: string; views: number; reach: number }[];
};

/** Real data — see /api/socials/analytics and lib/socials/analytics.ts.
 * The one thing kept honest about what it isn't: "by platform" stands in
 * for the mockup's own "by content type" breakdown, since this app has
 * no real content-type field to group by yet. */
export function SocialsGrowthIntelligence() {
  const [data, setData] = useState<AnalyticsResponse | null>(null);

  useEffect(() => {
    fetch("/api/socials/analytics?platform=all&range=30d")
      .then((res) => (res.ok ? res.json() : null))
      .then((json: AnalyticsResponse | null) => setData(json));
  }, []);

  if (data === null) {
    return (
      <p style={{ display: "flex", alignItems: "center", gap: 6, fontSize: 13, color: "var(--sm-text-dim)" }}>
        <Loader2 width={14} height={14} className="animate-spin" /> Loading…
      </p>
    );
  }

  if (!data.connected) {
    return (
      <div className="card" style={{ maxWidth: 560 }}>
        <h2 className="h2" style={{ fontSize: 16, marginBottom: 8 }}>
          Connect a platform to see real growth
        </h2>
        <p style={{ fontSize: 13, color: "var(--sm-text-dim)", margin: 0 }}>
          Once an account is connected, these numbers come straight from that platform&apos;s own API — see{" "}
          <a href="/socials/connections" style={{ color: "var(--sm-copper)", textDecoration: "underline" }}>
            Connections
          </a>
          .
        </p>
      </div>
    );
  }

  const maxWeek = Math.max(1, ...data.weeklyViews.map((w) => w.views));

  return (
    <div>
      <div className="grid-4" style={{ marginBottom: 18 }}>
        <div className="stat-card">
          <div className="stat-top">
            <span className="stat-label">Follower growth</span>
            <div className="stat-icon" style={{ background: "rgba(52,211,153,0.16)", color: "var(--sm-green)" }}>
              <TrendingUp width={15} height={15} />
            </div>
          </div>
          <div className="stat-value">{data.newFollowers >= 0 ? "+" : ""}{data.newFollowers.toLocaleString()}</div>
          <span className={data.newFollowersDelta >= 0 ? "delta up" : "delta down"}>Last 30 days</span>
        </div>
        <div className="stat-card">
          <div className="stat-top">
            <span className="stat-label">Reach growth</span>
            <div className="stat-icon" style={{ background: "rgba(198,109,53,0.16)", color: "var(--sm-copper)" }}>
              <Eye width={15} height={15} />
            </div>
          </div>
          <div className="stat-value">{data.reachDeltaPct >= 0 ? "+" : ""}{data.reachDeltaPct}%</div>
          <span className={data.reachDeltaPct >= 0 ? "delta up" : "delta down"}>vs. prior 30 days</span>
        </div>
        <div className="stat-card">
          <div className="stat-top">
            <span className="stat-label">Total followers</span>
            <div className="stat-icon" style={{ background: "rgba(34,211,238,0.16)", color: "var(--sm-cyan)" }}>
              <Users width={15} height={15} />
            </div>
          </div>
          <div className="stat-value">{data.followers.toLocaleString()}</div>
          <span className="delta up">Across connected platforms</span>
        </div>
        <div className="stat-card">
          <div className="stat-top">
            <span className="stat-label">Engagement rate</span>
            <div className="stat-icon" style={{ background: "rgba(251,146,60,0.16)", color: "var(--sm-orange)" }}>
              <Percent width={15} height={15} />
            </div>
          </div>
          <div className="stat-value">{data.engagementRatePct}%</div>
          <span className={data.engagementRateDeltaPts >= 0 ? "delta up" : "delta down"}>
            {data.engagementRateDeltaPts >= 0 ? "↑" : "↓"} {Math.abs(data.engagementRateDeltaPts)}pt vs. prior
          </span>
        </div>
      </div>

      <div className="card" style={{ marginBottom: 18 }}>
        <div className="card-head">
          <h2 className="h2">Reach, last 30 days</h2>
        </div>
        {data.weeklyViews.length === 0 ? (
          <p style={{ fontSize: 13, color: "var(--sm-text-dim)" }}>
            Still accumulating — this fills in as your published posts get synced.
          </p>
        ) : (
          <div className="bars">
            {data.weeklyViews.map((w, i) => (
              <div key={w.week} className={i === data.weeklyViews.length - 1 ? "bar" : "bar alt"} style={{ height: `${(w.views / maxWeek) * 100}%` }} />
            ))}
          </div>
        )}
      </div>

      <div className="card-head">
        <h2 className="h2">Reach by platform</h2>
      </div>
      <div className="card" style={{ padding: 0, marginTop: 14 }}>
        {data.byPlatform.length === 0 ? (
          <p style={{ padding: 16, fontSize: 13, color: "var(--sm-text-dim)" }}>No synced posts yet.</p>
        ) : (
          data.byPlatform.map((row) => {
            const meta = SOCIALS_PLATFORM_META[row.label.toLowerCase() as SocialsPlatformKey];
            return (
              <div key={row.label} className="list-row" style={{ padding: "14px 16px" }}>
                {meta && (
                  <span className="plat-icon" style={{ background: meta.brandColor }}>
                    <meta.icon width={11} height={11} />
                  </span>
                )}
                <div style={{ flex: 1, minWidth: 0, fontSize: 13, fontWeight: 600 }}>{meta?.label ?? row.label}</div>
                <div style={{ fontSize: 12, color: "var(--sm-text-dim)" }}>{row.reach.toLocaleString()} reach</div>
              </div>
            );
          })
        )}
      </div>
    </div>
  );
}
