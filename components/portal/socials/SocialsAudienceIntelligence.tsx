"use client";

import { useEffect, useState } from "react";
import { Users, Smartphone, Loader2, Info } from "lucide-react";
import { SOCIALS_PLATFORM_META, type SocialsPlatformKey } from "@/components/portal/Sidebar";

type AnalyticsResponse = {
  connected: boolean;
  followers: number;
  byPlatform: { label: string; views: number; reach: number }[];
};

/** Real data for the two things these platforms can actually tell this
 * app — total audience size and which platform is doing the most. The
 * mockup's own age/location/active-hours breakdown isn't something
 * Instagram, Threads, X, or TikTok expose consistently (and some not at
 * all) through their public APIs for a single-account connection, so it's
 * left out rather than faked — see the note below instead of those
 * sections. */
export function SocialsAudienceIntelligence() {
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
          Connect a platform to see your real audience
        </h2>
        <p style={{ fontSize: 13, color: "var(--sm-text-dim)", margin: 0 }}>
          Once an account is connected, this comes straight from that platform&apos;s own API — see{" "}
          <a href="/socials/connections" style={{ color: "var(--sm-copper)", textDecoration: "underline" }}>
            Connections
          </a>
          .
        </p>
      </div>
    );
  }

  const topPlatform = [...data.byPlatform].sort((a, b) => b.reach - a.reach)[0];
  const topMeta = topPlatform ? SOCIALS_PLATFORM_META[topPlatform.label.toLowerCase() as SocialsPlatformKey] : undefined;

  return (
    <div>
      <div className="grid-2" style={{ marginBottom: 18 }}>
        <div className="stat-card">
          <div className="stat-top">
            <span className="stat-label">Total audience</span>
            <div className="stat-icon" style={{ background: "rgba(198,109,53,0.16)", color: "var(--sm-copper)" }}>
              <Users width={15} height={15} />
            </div>
          </div>
          <div className="stat-value">{data.followers.toLocaleString()}</div>
          <span className="delta up">Across connected platforms</span>
        </div>
        <div className="stat-card">
          <div className="stat-top">
            <span className="stat-label">Most active platform (by reach)</span>
            <div className="stat-icon" style={{ background: "rgba(34,211,238,0.16)", color: "var(--sm-cyan)" }}>
              <Smartphone width={15} height={15} />
            </div>
          </div>
          <div className="stat-value">{topMeta?.label ?? "—"}</div>
          <span className="delta up">{topPlatform ? `${topPlatform.reach.toLocaleString()} reach, last 30 days` : "Not enough data yet"}</span>
        </div>
      </div>

      <div className="card-head">
        <h2 className="h2">Audience by platform</h2>
      </div>
      <div className="card" style={{ padding: 0, marginTop: 14, marginBottom: 18 }}>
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

      <div className="card" style={{ display: "flex", gap: 10, alignItems: "flex-start" }}>
        <Info width={15} height={15} style={{ color: "var(--sm-text-faint)", flex: "none", marginTop: 1 }} />
        <p style={{ fontSize: 12.5, color: "var(--sm-text-faint)", margin: 0 }}>
          Age, location, and active-hours breakdowns aren&apos;t shown here — Instagram, Threads, X, and TikTok don&apos;t
          expose those consistently (or at all) through their public APIs for a single connected account.
        </p>
      </div>
    </div>
  );
}
