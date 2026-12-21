"use client";

import { useMemo, useState } from "react";
import { useRouter } from "next/navigation";
import { AreaChart, Area, XAxis, YAxis, CartesianGrid, Tooltip, ResponsiveContainer } from "recharts";
import { Search, CalendarDays, Image as ImageIcon } from "lucide-react";
import { SOCIALS_PLATFORM_KEYS, SOCIALS_PLATFORM_META, type SocialsPlatformKey } from "@/components/portal/Sidebar";
import { getSocialsAnalytics, getSocialsAnalyticsAll, type SocialsAnalytics, type SocialsPost } from "@/components/portal/socials/socialsMockData";

const RANGE_DAYS = { "7d": 7, "30d": 30, "90d": 90 } as const;
const RANGE_MULTIPLIER = { "7d": 1, "30d": 3.6, "90d": 9.8 } as const;
type Range = keyof typeof RANGE_DAYS;
const RANGES = Object.keys(RANGE_DAYS) as Range[];

// A fixed "today" for this mock dataset (matches the session's own current
// date) — every subtitle/footnote date below is computed from this instead
// of each being a separately hand-typed string, so they can't drift out of
// sync with each other as the range filter changes.
const TODAY = new Date(2026, 11, 17);

function formatCompact(n: number): string {
  return new Intl.NumberFormat("en-US", { notation: "compact", maximumFractionDigits: 1 }).format(n);
}

function formatDate(d: Date): string {
  return d.toLocaleDateString("en-US", { month: "short", day: "numeric", year: "numeric" });
}

function daysBeforeToday(n: number): Date {
  const d = new Date(TODAY);
  d.setDate(d.getDate() - n);
  return d;
}

function PillButton({
  active,
  onClick,
  children,
}: {
  active: boolean;
  onClick: () => void;
  children: React.ReactNode;
}) {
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
      {showDelta && <span className={deltaUp ? "delta up" : "delta down"}>{deltaUp ? "↑" : "↓"} {deltaLabel}</span>}
    </div>
  );
}

function StatTable({
  title,
  subtitle,
  columnLabel,
  rows,
  footnote,
}: {
  title: string;
  subtitle: string;
  columnLabel: string;
  rows: { label: string; views: number; reach: number }[];
  footnote: string;
}) {
  return (
    <div className="card">
      <h3 className="h2" style={{ fontSize: 15 }}>{title}</h3>
      <p style={{ marginBottom: 12, fontSize: 12, color: "var(--sm-text-dim)" }}>{subtitle}</p>
      <table className="t">
        <thead>
          <tr>
            <th scope="col">{columnLabel}</th>
            <th scope="col" style={{ textAlign: "right" }}>Views</th>
            <th scope="col" style={{ textAlign: "right" }}>Reach</th>
          </tr>
        </thead>
        <tbody>
          {rows.map((row) => (
            <tr key={row.label}>
              <td style={{ fontWeight: 600 }}>{row.label}</td>
              <td style={{ textAlign: "right", color: "var(--sm-text-dim)" }}>{formatCompact(row.views)}</td>
              <td style={{ textAlign: "right", color: "var(--sm-text-dim)" }}>{formatCompact(row.reach)}</td>
            </tr>
          ))}
        </tbody>
      </table>
      <p style={{ marginTop: 12, fontSize: 12, color: "var(--sm-text-dim)" }}>{footnote}</p>
    </div>
  );
}

function PostThumb({ brandColor }: { brandColor: string }) {
  return (
    <div
      style={{
        display: "flex",
        height: 44,
        width: 44,
        flex: "none",
        alignItems: "center",
        justifyContent: "center",
        borderRadius: 8,
        color: "rgba(255,255,255,0.7)",
        background: `linear-gradient(135deg, ${brandColor}55, ${brandColor}15)`,
      }}
    >
      <ImageIcon width={16} height={16} />
    </div>
  );
}

function PostList({ title, posts, brandColor }: { title: string; posts: SocialsPost[]; brandColor: string }) {
  return (
    <div className="card">
      <h3 className="h2" style={{ fontSize: 15, marginBottom: 12 }}>{title}</h3>
      {posts.length === 0 ? (
        <p style={{ fontSize: 13, color: "var(--sm-text-dim)" }}>No posts match your search.</p>
      ) : (
        <div>
          {posts.map((post) => (
            <div key={post.id} className="list-row" style={{ alignItems: "flex-start" }}>
              <PostThumb brandColor={brandColor} />
              <div style={{ minWidth: 0, flex: 1 }}>
                <div style={{ display: "flex", flexWrap: "wrap", alignItems: "center", gap: 6, fontSize: 11.5, color: "var(--sm-text-dim)" }}>
                  <CalendarDays width={11} height={11} />
                  <span>
                    {post.publishedDate} · {post.publishedAgo}
                  </span>
                  {post.isTrial && (
                    <span className="pill" style={{ fontSize: 10, color: "var(--sm-copper)" }}>
                      Trial
                    </span>
                  )}
                </div>
                <p
                  style={{
                    fontSize: 13,
                    overflow: "hidden",
                    textOverflow: "ellipsis",
                    whiteSpace: "nowrap",
                  }}
                >
                  {post.caption}
                </p>
                <p style={{ fontSize: 11.5, color: "var(--sm-text-faint)" }}>
                  {formatCompact(post.views)} views
                  {post.engagementPct !== undefined ? ` · ${post.engagementPct}% eng.` : " · provisional"}
                </p>
              </div>
            </div>
          ))}
        </div>
      )}
    </div>
  );
}

// Derived from each post's own views + engagementPct rather than hand-typed
// per post — reach is a typical reach-to-views ratio, and the engagement
// count (views × engagementPct) splits into a plausible likes/comments mix.
// Same mock-data status as the rest of this page, just computed instead of
// separately authored so it can't drift out of sync with views/engagement.
function derivePostMetrics(post: SocialsPost) {
  const reach = Math.round(post.views * 0.82);
  const engagements = Math.round(post.views * ((post.engagementPct ?? 2) / 100));
  return { reach, likes: Math.round(engagements * 0.87), comments: Math.max(1, Math.round(engagements * 0.13)) };
}

function TopPostsTable({
  posts,
  platform,
}: {
  posts: SocialsPost[];
  platform: "all" | SocialsPlatformKey;
}) {
  return (
    <div className="card" style={{ padding: 0 }}>
      <table className="t">
        <thead>
          <tr>
            <th scope="col" style={{ width: "40%" }}>Post</th>
            <th scope="col" style={{ width: "12%" }}>Platform</th>
            <th scope="col" style={{ width: "12%" }}>Posted</th>
            <th scope="col" style={{ width: "12%", textAlign: "right" }}>Reach</th>
            <th scope="col" style={{ width: "12%", textAlign: "right" }}>Likes</th>
            <th scope="col" style={{ width: "12%", textAlign: "right" }}>Comments</th>
          </tr>
        </thead>
        <tbody>
          {posts.length === 0 ? (
            <tr>
              <td colSpan={6} style={{ textAlign: "center", padding: "24px 0", color: "var(--sm-text-dim)" }}>
                No posts match your search.
              </td>
            </tr>
          ) : (
            posts.map((post) => {
              const key = post.platform ?? (platform !== "all" ? platform : undefined);
              const meta = key ? SOCIALS_PLATFORM_META[key] : undefined;
              const Icon = meta?.icon;
              const { reach, likes, comments } = derivePostMetrics(post);
              return (
                <tr key={post.id}>
                  <td style={{ maxWidth: 0, overflow: "hidden", textOverflow: "ellipsis", whiteSpace: "nowrap" }}>
                    &ldquo;{post.caption}&rdquo;
                  </td>
                  <td>
                    {Icon && meta && (
                      <span className="plat-icon" style={{ background: meta.brandColor }}>
                        <Icon width={11} height={11} />
                      </span>
                    )}
                  </td>
                  <td>{post.publishedDate}</td>
                  <td style={{ textAlign: "right", color: "var(--sm-text-dim)" }}>{formatCompact(reach)}</td>
                  <td style={{ textAlign: "right", color: "var(--sm-text-dim)" }}>{likes.toLocaleString()}</td>
                  <td style={{ textAlign: "right", color: "var(--sm-text-dim)" }}>{comments.toLocaleString()}</td>
                </tr>
              );
            })
          )}
        </tbody>
      </table>
    </div>
  );
}

// A few illustrative comments on the #1 top post — same placeholder status
// as the rest of the page (clearly labeled "mock data" above), not a real
// comments feed (that needs the same real per-platform API work the rest
// of this page is waiting on).
const MOCK_COMMENTS = [
  { initials: "JM", gradient: "linear-gradient(135deg,#8c2c0c,#c66d35)", username: "jordan.m", body: "this is exactly what I needed to hear today, how do I get started?", ago: "2h" },
  { initials: "RT", gradient: "linear-gradient(135deg,#34d399,#22d3ee)", username: "rt_sells", body: "been following your page for a month, love the consistency 🔥", ago: "4h" },
  { initials: "KD", gradient: "linear-gradient(135deg,#f18c41,#8c2c0c)", username: "kd.hustles", body: "is this the same team hiring remote? sent you a DM", ago: "6h" },
];

export function SocialsAnalyticsDashboard({ platform }: { platform: "all" | SocialsPlatformKey }) {
  const router = useRouter();
  const [range, setRange] = useState<Range>("30d");
  const [vsPrevious, setVsPrevious] = useState(true);
  const [query, setQuery] = useState("");

  const base = useMemo(() => (platform === "all" ? getSocialsAnalyticsAll() : getSocialsAnalytics(platform)), [platform]);
  const multiplier = RANGE_MULTIPLIER[range];
  const data = useMemo<SocialsAnalytics>(() => {
    if (multiplier === 1) return base;
    return {
      ...base,
      weeklyViews: base.weeklyViews.map((w) => ({ ...w, views: Math.round(w.views * multiplier) })),
      audience: base.audience.map((r) => ({ ...r, views: Math.round(r.views * multiplier), reach: Math.round(r.reach * multiplier) })),
      byFormat: base.byFormat.map((r) => ({ ...r, views: Math.round(r.views * multiplier), reach: Math.round(r.reach * multiplier) })),
    };
  }, [base, multiplier]);

  const q = query.trim().toLowerCase();
  const filteredTop = q ? data.topPosts.filter((p) => p.caption.toLowerCase().includes(q)) : data.topPosts;
  const filteredRecent = q ? data.mostRecent.filter((p) => p.caption.toLowerCase().includes(q)) : data.mostRecent;

  const brandColor = platform === "all" ? "#c66d35" : SOCIALS_PLATFORM_META[platform].brandColor;
  const platformLabel = platform === "all" ? "All platforms" : SOCIALS_PLATFORM_META[platform].label;

  const rangeDays = RANGE_DAYS[range];
  const rangeStart = formatDate(daysBeforeToday(rangeDays));
  const rangeEnd = formatDate(TODAY);
  const totalRow = data.audience.find((r) => r.label === "Total");
  const totalViews = totalRow?.views ?? data.audience.reduce((s, r) => s + r.views, 0);
  const totalReach = totalRow?.reach ?? data.audience.reduce((s, r) => s + r.reach, 0);

  // A synthetic "prior period" line for the chart's own two-tone legend —
  // derived from this period's reach growth (reachDeltaPct) rather than a
  // second hand-authored series, so it can't quietly drift out of step with
  // the Reach stat card above it.
  const chartData = data.weeklyViews.map((w) => ({
    ...w,
    priorViews: Math.round(w.views / (1 + data.reachDeltaPct / 100)),
  }));

  const topPost = data.topPosts[0];

  return (
    <div>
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

      <div style={{ display: "flex", flexWrap: "wrap", alignItems: "center", gap: 12, marginBottom: 18 }}>
        <div className="thread-search" style={{ margin: 0, width: 260, flex: "none" }}>
          <Search width={14} height={14} color="var(--sm-text-faint)" />
          <input value={query} onChange={(e) => setQuery(e.target.value)} placeholder="Search posts, captions, pages..." />
        </div>
        <div style={{ marginLeft: "auto", display: "flex", flexWrap: "wrap", alignItems: "center", gap: 12 }}>
          <label style={{ display: "flex", alignItems: "center", gap: 6, fontSize: 12, color: "var(--sm-text-dim)" }}>
            <input type="checkbox" checked={vsPrevious} onChange={(e) => setVsPrevious(e.target.checked)} />
            vs previous
          </label>
          <span style={{ display: "flex", alignItems: "center", gap: 6, fontSize: 12, color: "var(--sm-text-dim)" }}>
            <span style={{ height: 6, width: 6, borderRadius: 999, background: "var(--sm-green)", display: "inline-block" }} />
            Synced {data.syncedMinutesAgo}m ago · mock data
          </span>
        </div>
      </div>

      <div className="grid-4" style={{ marginBottom: 18 }}>
        <StatCard
          label="Reach"
          value={formatCompact(totalReach)}
          deltaLabel={`${Math.abs(data.reachDeltaPct)}% vs prior ${rangeDays}D`}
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
          <div style={{ display: "flex", alignItems: "center", gap: 14, fontSize: 11, color: "var(--sm-text-dim)" }}>
            <span style={{ display: "flex", alignItems: "center", gap: 5 }}>
              <span style={{ width: 8, height: 8, borderRadius: 2, background: brandColor, display: "inline-block" }} />
              This period
            </span>
            <span style={{ display: "flex", alignItems: "center", gap: 5 }}>
              <span style={{ width: 8, height: 8, borderRadius: 2, background: "var(--sm-surface-hi)", display: "inline-block" }} />
              Prior period
            </span>
          </div>
        </div>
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
                formatter={(value: unknown, name: unknown): [string, string] => [
                  formatCompact(Number(value)),
                  name === "priorViews" ? "Prior period" : "This period",
                ]}
              />
              <Area type="monotone" dataKey="priorViews" stroke="none" fill="var(--sm-surface-hi)" fillOpacity={1} />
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
        <p style={{ marginTop: 8, fontSize: 12, color: "var(--sm-text-dim)" }}>
          Each post&apos;s latest lifetime views, grouped by publish week. Recent weeks are still accumulating.
        </p>
      </div>

      <div className="card-head">
        <h2 className="h2">Top posts</h2>
        <span style={{ fontSize: 12, color: "var(--sm-text-faint)" }}>Last {rangeDays} days</span>
      </div>
      <div style={{ marginTop: 14, marginBottom: 18 }}>
        <TopPostsTable posts={filteredTop} platform={platform} />
      </div>

      <div className="grid-2" style={{ marginBottom: 18 }}>
        <StatTable
          title="Views and reach by audience"
          subtitle={`${platformLabel} account totals for ${rangeStart} → ${rangeEnd}`}
          columnLabel="Audience"
          rows={data.audience}
          footnote={`Reach is unique accounts and can't be summed across audiences exactly; ${platformLabel} reports each split separately.`}
        />
        {data.byFormat.length > 0 && (
          <StatTable
            title="By format"
            subtitle="Same 30-day window"
            columnLabel="Format"
            rows={data.byFormat}
            footnote={`Period views: ${formatCompact(totalViews)} (Sum of ${rangeDays} daily ${platformLabel} account totals). Period reach: ${formatCompact(totalReach)}.`}
          />
        )}
      </div>

      <div style={{ marginBottom: 18 }}>
        <PostList title="Most recent" posts={filteredRecent} brandColor={brandColor} />
      </div>

      {topPost && (
        <div className="card">
          <div className="card-head">
            <h2 className="h2" style={{ fontSize: 15 }}>
              Comments — &ldquo;{topPost.caption}&rdquo;
            </h2>
            {(() => {
              const key = topPost.platform ?? (platform !== "all" ? platform : undefined);
              const meta = key ? SOCIALS_PLATFORM_META[key] : undefined;
              const Icon = meta?.icon;
              return Icon && meta ? (
                <span className="plat-icon" style={{ background: meta.brandColor }}>
                  <Icon width={11} height={11} />
                </span>
              ) : null;
            })()}
          </div>
          {MOCK_COMMENTS.map((c) => (
            <div key={c.username} className="list-row">
              <div className="avatar" style={{ width: 30, height: 30, fontSize: 11, background: c.gradient }}>
                {c.initials}
              </div>
              <div style={{ minWidth: 0, flex: 1 }}>
                <div style={{ fontSize: 12.5, fontWeight: 600 }}>{c.username}</div>
                <div style={{ fontSize: 12.5, color: "var(--sm-text-dim)" }}>{c.body}</div>
              </div>
              <span style={{ fontSize: 11, color: "var(--sm-text-faint)" }}>{c.ago}</span>
            </div>
          ))}
        </div>
      )}
    </div>
  );
}
