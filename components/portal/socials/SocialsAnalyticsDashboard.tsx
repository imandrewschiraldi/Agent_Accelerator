"use client";

import { useEffect, useMemo, useState } from "react";
import { useRouter, useSearchParams } from "next/navigation";
import { AreaChart, Area, XAxis, YAxis, CartesianGrid, Tooltip, ResponsiveContainer } from "recharts";
import { Loader2 } from "lucide-react";
import { SOCIALS_PLATFORM_KEYS, SOCIALS_PLATFORM_META, type SocialsPlatformKey } from "@/components/portal/Sidebar";
import { SocialsTabs } from "@/components/portal/socials/SocialsTabs";
import { SocialsAudienceIntelligence } from "@/components/portal/socials/SocialsAudienceIntelligence";
import { SocialsGrowthIntelligence } from "@/components/portal/socials/SocialsGrowthIntelligence";
import { SocialsCompetitors } from "@/components/portal/socials/SocialsCompetitors";
import { PreviewPill } from "@/components/portal/socials/PreviewPill";

const RANGES = ["7d", "30d", "90d"] as const;
type Range = (typeof RANGES)[number];
type Tab = "overview" | "audience" | "growth" | "competitors";
const TABS: { key: Tab; label: string }[] = [
  { key: "overview", label: "Overview" },
  { key: "audience", label: "Audience" },
  { key: "growth", label: "Growth" },
  { key: "competitors", label: "Competitors" },
];

type Post = {
  id: string;
  caption: string;
  publishedAt: string | null;
  views: number;
  likes: number;
  comments: number;
  platform: string;
};

type AnalyticsResponse = {
  connected: boolean;
  unavailablePlatform: string | null;
  followers: number;
  syncedMinutesAgo: number | null;
  reach: number;
  reachDeltaPct: number;
  engagementRatePct: number;
  engagementRateDeltaPts: number;
  newFollowers: number;
  newFollowersDelta: number;
  profileVisits: number;
  profileVisitsDeltaPct: number;
  weeklyViews: { week: string; views: number }[];
  byPlatform: { label: string; views: number; reach: number }[];
  topPosts: Post[];
  mostRecent: Post[];
};

function formatCompact(n: number): string {
  return new Intl.NumberFormat("en-US", { notation: "compact", maximumFractionDigits: 1 }).format(n);
}

function PillButton({ active, onClick, children }: { active: boolean; onClick: () => void; children: React.ReactNode }) {
  return (
    <span className={active ? "pill active" : "pill"} onClick={onClick} style={{ cursor: "pointer" }}>
      {children}
    </span>
  );
}

function StatCard({
  label,
  value,
  deltaLabel,
  deltaUp,
  showDelta,
}: {
  label: string;
  value: string;
  deltaLabel: string;
  deltaUp: boolean;
  showDelta: boolean;
}) {
  return (
    <div className="stat-card">
      <span className="stat-label">{label}</span>
      <div className="stat-value">{value}</div>
      {showDelta && (
        <span className={deltaUp ? "delta up" : "delta down"}>
          {deltaUp ? "↑" : "↓"} {deltaLabel}
        </span>
      )}
    </div>
  );
}

function platformIcon(key: string) {
  const meta = SOCIALS_PLATFORM_META[key as SocialsPlatformKey];
  return meta ? { Icon: meta.icon, color: meta.brandColor, label: meta.label } : null;
}

function PostRow({ post }: { post: Post }) {
  const meta = platformIcon(post.platform);
  return (
    <div className="list-row">
      {meta && (
        <span className="plat-icon" style={{ background: meta.color }}>
          <meta.Icon width={11} height={11} />
        </span>
      )}
      <div style={{ flex: 1, minWidth: 0, fontSize: 13, overflow: "hidden", textOverflow: "ellipsis", whiteSpace: "nowrap" }}>
        &ldquo;{post.caption}&rdquo;
      </div>
      <div style={{ fontSize: 11.5, color: "var(--sm-text-faint)", width: 110 }}>
        {post.publishedAt ? new Date(post.publishedAt).toLocaleDateString() : "—"}
      </div>
      <div style={{ fontSize: 11.5, color: "var(--sm-text-dim)", width: 70, textAlign: "right" }}>{formatCompact(post.views)} views</div>
      <div style={{ fontSize: 11.5, color: "var(--sm-text-faint)", width: 90, textAlign: "right" }}>
        {post.likes.toLocaleString()} likes · {post.comments.toLocaleString()} comm.
      </div>
    </div>
  );
}

export function SocialsAnalyticsDashboard({ platform }: { platform: "all" | SocialsPlatformKey }) {
  const router = useRouter();
  const tabParam = useSearchParams().get("tab");
  const initialTab: Tab = tabParam === "audience" || tabParam === "growth" || tabParam === "competitors" ? tabParam : "overview";
  const [tab, setTab] = useState<Tab>(initialTab);
  const [range, setRange] = useState<Range>("30d");
  const [vsPrevious, setVsPrevious] = useState(true);
  const [data, setData] = useState<AnalyticsResponse | null>(null);

  useEffect(() => {
    // eslint-disable-next-line react-hooks/set-state-in-effect
    setData(null);
    fetch(`/api/socials/analytics?platform=${platform}&range=${range}`)
      .then((res) => (res.ok ? res.json() : null))
      .then((json: AnalyticsResponse | null) => setData(json));
  }, [platform, range]);

  const chartData = useMemo(() => {
    if (!data) return [];
    return data.weeklyViews.map((w) => ({ ...w, priorViews: Math.round(w.views / (1 + (data.reachDeltaPct || 0) / 100)) }));
  }, [data]);

  const brandColor = platform === "all" ? "#c66d35" : SOCIALS_PLATFORM_META[platform].brandColor;

  return (
    <div>
      <SocialsTabs tabs={TABS} active={tab} onChange={setTab} />

      {tab === "audience" ? (
        <SocialsAudienceIntelligence />
      ) : tab === "growth" ? (
        <SocialsGrowthIntelligence />
      ) : tab === "competitors" ? (
        <>
          <div style={{ marginBottom: 14 }}>
            <PreviewPill />
          </div>
          <SocialsCompetitors />
        </>
      ) : (
        <>
      <div style={{ display: "flex", flexWrap: "wrap", alignItems: "center", justifyContent: "space-between", gap: 12, marginBottom: 18 }}>
        <div style={{ display: "flex", flexWrap: "wrap", alignItems: "center", gap: 8 }}>
          <PillButton active={platform === "all"} onClick={() => router.push("/socials/platforms/all")}>
            All platforms
          </PillButton>
          {SOCIALS_PLATFORM_KEYS.map((key) => {
            const meta = SOCIALS_PLATFORM_META[key];
            const Icon = meta.icon;
            return (
              <PillButton key={key} active={platform === key} onClick={() => router.push(`/socials/platforms/${key}`)}>
                <span className="plat-icon" style={{ width: 16, height: 16, background: meta.brandColor, display: "inline-flex" }}>
                  <Icon width={10} height={10} />
                </span>
                {meta.label}
              </PillButton>
            );
          })}
        </div>
        <div style={{ display: "flex", alignItems: "center", gap: 6 }}>
          {RANGES.map((r) => (
            <PillButton key={r} active={range === r} onClick={() => setRange(r)}>
              {r.toUpperCase()}
            </PillButton>
          ))}
        </div>
      </div>

      {data === null ? (
        <p style={{ display: "flex", alignItems: "center", gap: 6, fontSize: 13, color: "var(--sm-text-dim)" }}>
          <Loader2 width={14} height={14} className="animate-spin" /> Loading…
        </p>
      ) : data.unavailablePlatform ? (
        <div className="card" style={{ maxWidth: 560 }}>
          <h2 className="h2" style={{ fontSize: 16, marginBottom: 8 }}>
            Not available for {SOCIALS_PLATFORM_META[platform as SocialsPlatformKey]?.label ?? "this platform"}
          </h2>
          <p style={{ fontSize: 13, color: "var(--sm-text-dim)", margin: 0 }}>
            LinkedIn doesn&apos;t expose a personal profile&apos;s own analytics through its public API — that data
            is only available through LinkedIn&apos;s Marketing Developer Platform, a separate partner program
            LinkedIn reserves for much larger accounts than a single agent&apos;s own connection.
          </p>
        </div>
      ) : !data.connected ? (
        <div className="card" style={{ maxWidth: 560 }}>
          <h2 className="h2" style={{ fontSize: 16, marginBottom: 8 }}>
            Connect a platform to see real analytics
          </h2>
          <p style={{ fontSize: 13, color: "var(--sm-text-dim)", margin: 0 }}>
            Once you connect an account here, these numbers come from that platform&apos;s own API — see{" "}
            <a href="/socials/connections" style={{ color: "var(--sm-copper)", textDecoration: "underline" }}>
              Connections
            </a>
            .
          </p>
        </div>
      ) : (
        <>
          <div style={{ display: "flex", flexWrap: "wrap", alignItems: "center", gap: 12, marginBottom: 18 }}>
            <div style={{ marginLeft: "auto", display: "flex", flexWrap: "wrap", alignItems: "center", gap: 12 }}>
              <label style={{ display: "flex", alignItems: "center", gap: 6, fontSize: 12, color: "var(--sm-text-dim)" }}>
                <input type="checkbox" checked={vsPrevious} onChange={(e) => setVsPrevious(e.target.checked)} />
                vs previous
              </label>
              <span style={{ display: "flex", alignItems: "center", gap: 6, fontSize: 12, color: "var(--sm-text-dim)" }}>
                <span style={{ height: 6, width: 6, borderRadius: 999, background: "var(--sm-green)", display: "inline-block" }} />
                {data.syncedMinutesAgo === null ? "Not synced yet" : `Synced ${data.syncedMinutesAgo}m ago`}
              </span>
            </div>
          </div>

          <div className="grid-4" style={{ marginBottom: 18 }}>
            <StatCard
              label="Reach"
              value={formatCompact(data.reach)}
              deltaLabel={`${Math.abs(data.reachDeltaPct)}% vs prior ${RANGES.indexOf(range) >= 0 ? range.toUpperCase() : ""}`}
              deltaUp={data.reachDeltaPct >= 0}
              showDelta={vsPrevious}
            />
            <StatCard
              label="Engagement rate"
              value={`${data.engagementRatePct}%`}
              deltaLabel={`${Math.abs(data.engagementRateDeltaPts)}pt`}
              deltaUp={data.engagementRateDeltaPts >= 0}
              showDelta={vsPrevious}
            />
            <StatCard
              label="New followers"
              value={data.newFollowers.toLocaleString()}
              deltaLabel={`${Math.abs(data.newFollowersDelta)} vs prior`}
              deltaUp={data.newFollowersDelta >= 0}
              showDelta={vsPrevious}
            />
            <StatCard
              label="Profile visits"
              value={formatCompact(data.profileVisits)}
              deltaLabel={`${Math.abs(data.profileVisitsDeltaPct)}% vs prior`}
              deltaUp={data.profileVisitsDeltaPct >= 0}
              showDelta={vsPrevious}
            />
          </div>

          <div className="card" style={{ marginBottom: 18 }}>
            <div className="card-head">
              <h2 className="h2">Reach over time</h2>
            </div>
            {chartData.length === 0 ? (
              <p style={{ fontSize: 13, color: "var(--sm-text-dim)" }}>
                Still accumulating — check back once you have a few published, synced posts in this range.
              </p>
            ) : (
              <div style={{ height: 160 }}>
                <ResponsiveContainer width="100%" height="100%">
                  <AreaChart data={chartData} margin={{ top: 4, right: 4, left: 0, bottom: 0 }}>
                    <defs>
                      <linearGradient id="socialsViewsFill" x1="0" y1="0" x2="0" y2="1">
                        <stop offset="0%" stopColor={brandColor} stopOpacity={0.35} />
                        <stop offset="100%" stopColor={brandColor} stopOpacity={0} />
                      </linearGradient>
                    </defs>
                    <CartesianGrid strokeDasharray="2 4" stroke="var(--sm-border)" vertical={false} />
                    <XAxis dataKey="week" stroke="var(--sm-text-faint)" fontSize={10} tickLine={false} axisLine={false} />
                    <YAxis stroke="var(--sm-text-faint)" fontSize={10} tickLine={false} axisLine={false} width={40} tickFormatter={formatCompact} />
                    <Tooltip
                      cursor={{ stroke: brandColor, strokeWidth: 1 }}
                      contentStyle={{ background: "var(--sm-surface-hi)", border: "1px solid var(--sm-border)", borderRadius: 8, fontSize: 12 }}
                      formatter={(value: unknown): [string, string] => [formatCompact(Number(value)), "Views"]}
                    />
                    <Area
                      type="monotone"
                      dataKey="views"
                      stroke={brandColor}
                      strokeWidth={2}
                      fill="url(#socialsViewsFill)"
                      dot={{ r: 2.5, stroke: brandColor, strokeWidth: 1, fill: brandColor }}
                      activeDot={{ r: 4, stroke: brandColor, strokeWidth: 2, fill: brandColor }}
                    />
                  </AreaChart>
                </ResponsiveContainer>
              </div>
            )}
          </div>

          <div className="card-head">
            <h2 className="h2">Top posts</h2>
            <span style={{ fontSize: 12, color: "var(--sm-text-faint)" }}>Last {range}</span>
          </div>
          <div className="card" style={{ padding: 0, marginTop: 14, marginBottom: 18 }}>
            {data.topPosts.length === 0 ? (
              <p style={{ padding: 16, fontSize: 13, color: "var(--sm-text-dim)" }}>No published, synced posts in this range yet.</p>
            ) : (
              data.topPosts.map((post) => <PostRow key={post.id} post={post} />)
            )}
          </div>

          {platform === "all" && data.byPlatform.length > 0 && (
            <div className="card" style={{ marginBottom: 18 }}>
              <h3 className="h2" style={{ fontSize: 15 }}>
                Reach by platform
              </h3>
              <table className="t" style={{ marginTop: 12 }}>
                <thead>
                  <tr>
                    <th scope="col">Platform</th>
                    <th scope="col" style={{ textAlign: "right" }}>
                      Reach
                    </th>
                  </tr>
                </thead>
                <tbody>
                  {data.byPlatform.map((row) => (
                    <tr key={row.label}>
                      <td style={{ fontWeight: 600 }}>{SOCIALS_PLATFORM_META[row.label.toLowerCase() as SocialsPlatformKey]?.label ?? row.label}</td>
                      <td style={{ textAlign: "right", color: "var(--sm-text-dim)" }}>{formatCompact(row.reach)}</td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
          )}

          <div className="card">
            <h3 className="h2" style={{ fontSize: 15, marginBottom: 12 }}>
              Most recent
            </h3>
            {data.mostRecent.length === 0 ? (
              <p style={{ fontSize: 13, color: "var(--sm-text-dim)" }}>No published, synced posts in this range yet.</p>
            ) : (
              data.mostRecent.map((post) => <PostRow key={post.id} post={post} />)
            )}
          </div>
        </>
      )}
        </>
      )}
    </div>
  );
}
