"use client";

import { useMemo, useState } from "react";
import { useRouter } from "next/navigation";
import { AreaChart, Area, XAxis, YAxis, CartesianGrid, Tooltip, ResponsiveContainer } from "recharts";
import { Search, CalendarDays, Image as ImageIcon } from "lucide-react";
import { Card } from "@/components/ui/Card";
import { cn } from "@/lib/cn";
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
    <button
      type="button"
      onClick={onClick}
      className={cn(
        "inline-flex items-center gap-1.5 rounded-full border px-2.5 py-1 text-[11.5px] font-semibold transition-colors",
        active
          ? "border-white/30 bg-white/10 text-foreground"
          : "border-border bg-surface2 text-muted hover:text-foreground",
      )}
    >
      {children}
    </button>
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
    <Card>
      <p className="font-condensed text-[11px] font-bold tracking-[0.08em] text-muted uppercase">{label}</p>
      <p className="mt-1 text-2xl font-extrabold text-white">{value}</p>
      {showDelta && (
        <p className={cn("mt-1 text-xs font-semibold", deltaUp ? "text-emerald-400" : "text-red-400")}>
          {deltaUp ? "↑" : "↓"} {deltaLabel}
        </p>
      )}
    </Card>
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
    <Card>
      <h3 className="font-condensed text-sm font-extrabold uppercase tracking-wide text-white">{title}</h3>
      <p className="mb-3 text-xs text-muted">{subtitle}</p>
      <table className="w-full text-sm">
        <thead>
          <tr className="text-left text-[11px] font-bold tracking-wide text-muted uppercase">
            <th className="pb-2 font-bold">{columnLabel}</th>
            <th className="pb-2 text-right font-bold">Views</th>
            <th className="pb-2 text-right font-bold">Reach</th>
          </tr>
        </thead>
        <tbody>
          {rows.map((row) => (
            <tr key={row.label} className="border-t border-border">
              <td className="py-2 font-semibold text-white">{row.label}</td>
              <td className="py-2 text-right text-muted">{formatCompact(row.views)}</td>
              <td className="py-2 text-right text-muted">{formatCompact(row.reach)}</td>
            </tr>
          ))}
        </tbody>
      </table>
      <p className="mt-3 text-xs text-muted">{footnote}</p>
    </Card>
  );
}

function PostThumb({ brandColor }: { brandColor: string }) {
  return (
    <div
      className="flex h-11 w-11 shrink-0 items-center justify-center rounded-lg text-white/70"
      style={{ background: `linear-gradient(135deg, ${brandColor}55, ${brandColor}15)` }}
    >
      <ImageIcon className="h-4 w-4" />
    </div>
  );
}

function PostList({ title, posts, brandColor }: { title: string; posts: SocialsPost[]; brandColor: string }) {
  return (
    <Card>
      <h3 className="font-condensed mb-3 text-sm font-extrabold uppercase tracking-wide text-white">{title}</h3>
      {posts.length === 0 ? (
        <p className="text-sm text-muted">No posts match your search.</p>
      ) : (
        <ul className="space-y-3">
          {posts.map((post) => (
            <li key={post.id} className="flex items-start gap-3">
              <PostThumb brandColor={brandColor} />
              <div className="min-w-0 flex-1">
                <div className="flex flex-wrap items-center gap-1.5 text-xs text-muted">
                  <CalendarDays className="h-3 w-3" />
                  <span>
                    {post.publishedDate} · {post.publishedAgo}
                  </span>
                  {post.isTrial && (
                    <span className="rounded bg-copper-gradient-12 px-1.5 py-0.5 text-[10px] font-bold text-white">Trial</span>
                  )}
                </div>
                <p className="truncate text-sm text-white">{post.caption}</p>
                <p className="text-xs text-muted">
                  {formatCompact(post.views)} views
                  {post.engagementPct !== undefined ? ` · ${post.engagementPct}% eng.` : " · provisional"}
                </p>
              </div>
            </li>
          ))}
        </ul>
      )}
    </Card>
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
    <Card className="!p-0">
      <table className="w-full text-sm">
        <thead>
          <tr className="divide-x divide-border border-b border-border bg-surface2 text-left text-[11px] font-bold tracking-[0.06em] text-muted uppercase">
            <th className="px-4 py-2.5">Post</th>
            <th className="px-4 py-2.5">Platform</th>
            <th className="px-4 py-2.5">Posted</th>
            <th className="px-4 py-2.5 text-right">Reach</th>
            <th className="px-4 py-2.5 text-right">Likes</th>
            <th className="px-4 py-2.5 text-right">Comments</th>
          </tr>
        </thead>
        <tbody>
          {posts.length === 0 ? (
            <tr>
              <td colSpan={6} className="px-4 py-6 text-center text-sm text-muted">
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
                <tr key={post.id} className="divide-x divide-border border-b border-border last:border-b-0">
                  <td className="max-w-0 px-4 py-2.5">
                    <p className="truncate text-foreground">&ldquo;{post.caption}&rdquo;</p>
                  </td>
                  <td className="px-4 py-2.5">
                    {Icon && meta && (
                      <span
                        className="flex h-5 w-5 items-center justify-center rounded-[6px] text-white"
                        style={{ background: meta.brandColor }}
                      >
                        <Icon className="h-2.5 w-2.5" />
                      </span>
                    )}
                  </td>
                  <td className="px-4 py-2.5 text-muted">{post.publishedDate}</td>
                  <td className="px-4 py-2.5 text-right text-muted">{formatCompact(reach)}</td>
                  <td className="px-4 py-2.5 text-right text-muted">{likes.toLocaleString()}</td>
                  <td className="px-4 py-2.5 text-right text-muted">{comments.toLocaleString()}</td>
                </tr>
              );
            })
          )}
        </tbody>
      </table>
    </Card>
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
    <div className="space-y-5">
      <div className="flex flex-wrap items-center justify-between gap-3">
        <div className="flex flex-wrap items-center gap-2">
          <PillButton active={platform === "all"} onClick={() => router.push("/socials/platforms/all")}>
            All platforms
          </PillButton>
          {SOCIALS_PLATFORM_KEYS.map((key) => {
            const meta = SOCIALS_PLATFORM_META[key];
            const Icon = meta.icon;
            return (
              <PillButton key={key} active={platform === key} onClick={() => router.push(`/socials/platforms/${key}`)}>
                <span
                  className="flex h-4 w-4 items-center justify-center rounded-[5px] text-white"
                  style={{ background: meta.brandColor }}
                >
                  <Icon className="h-2.5 w-2.5" />
                </span>
                {meta.label}
              </PillButton>
            );
          })}
        </div>
        <div className="flex items-center gap-1.5">
          {RANGES.map((r) => (
            <PillButton key={r} active={range === r} onClick={() => setRange(r)}>
              {r.toUpperCase()}
            </PillButton>
          ))}
        </div>
      </div>

      <div className="flex flex-wrap items-center gap-3">
        <div className="flex w-64 shrink-0 items-center gap-2 rounded-lg border border-border bg-input-bg px-3 py-1.5">
          <Search className="h-3.5 w-3.5 shrink-0 text-muted" />
          <input
            value={query}
            onChange={(e) => setQuery(e.target.value)}
            placeholder="Search posts, captions, pages..."
            className="w-full min-w-0 bg-transparent text-xs text-white outline-none placeholder:text-muted"
          />
          <kbd className="shrink-0 rounded border border-border px-1 py-0.5 text-[10px] text-muted">⌘K</kbd>
        </div>
        <div className="ml-auto flex flex-wrap items-center gap-3">
          <label className="flex items-center gap-1.5 text-xs font-semibold text-muted">
            <input type="checkbox" checked={vsPrevious} onChange={(e) => setVsPrevious(e.target.checked)} className="accent-copper" />
            vs previous
          </label>
          <span className="flex items-center gap-1.5 text-xs text-muted">
            <span className="h-1.5 w-1.5 rounded-full bg-[var(--green)]" />
            Synced {data.syncedMinutesAgo}m ago · mock data
          </span>
        </div>
      </div>

      <div className="grid grid-cols-2 gap-4 lg:grid-cols-4">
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

      <Card>
        <div className="mb-2 flex items-center justify-between gap-3">
          <h3 className="font-condensed text-sm font-extrabold uppercase tracking-wide text-white">Reach over time</h3>
          <div className="flex items-center gap-3.5 text-[11px] text-muted">
            <span className="flex items-center gap-1.5">
              <span className="inline-block h-2 w-2 rounded-[2px]" style={{ background: brandColor }} />
              This period
            </span>
            <span className="flex items-center gap-1.5">
              <span className="inline-block h-2 w-2 rounded-[2px] bg-surface2" />
              Prior period
            </span>
          </div>
        </div>
        <div className="h-40">
          <ResponsiveContainer width="100%" height="100%">
            <AreaChart data={chartData} margin={{ top: 4, right: 4, left: 0, bottom: 0 }}>
              <defs>
                <linearGradient id="socialsViewsFill" x1="0" y1="0" x2="0" y2="1">
                  <stop offset="0%" stopColor={brandColor} stopOpacity={0.35} />
                  <stop offset="100%" stopColor={brandColor} stopOpacity={0} />
                </linearGradient>
              </defs>
              <CartesianGrid strokeDasharray="2 4" stroke="var(--color-border)" vertical={false} />
              <XAxis dataKey="week" stroke="var(--color-muted)" fontSize={10} tickLine={false} axisLine={false} />
              <YAxis stroke="var(--color-muted)" fontSize={10} tickLine={false} axisLine={false} width={40} tickFormatter={formatCompact} />
              <Tooltip
                cursor={{ stroke: brandColor, strokeWidth: 1 }}
                contentStyle={{ background: "var(--color-surface2)", border: "1px solid var(--color-border)", borderRadius: 8, fontSize: 12 }}
                formatter={(value: unknown, name: unknown): [string, string] => [
                  formatCompact(Number(value)),
                  name === "priorViews" ? "Prior period" : "This period",
                ]}
              />
              <Area
                type="monotone"
                dataKey="priorViews"
                stroke="none"
                fill="var(--color-surface2)"
                fillOpacity={1}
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
        <p className="mt-2 text-xs text-muted">
          Each post&apos;s latest lifetime views, grouped by publish week. Recent weeks are still accumulating.
        </p>
      </Card>

      <div className="flex items-center justify-between gap-3">
        <h2 className="font-condensed text-lg font-bold text-white">Top posts</h2>
        <span className="text-xs text-muted">Last {rangeDays} days</span>
      </div>
      <TopPostsTable posts={filteredTop} platform={platform} />

      <div className={cn("grid gap-5", data.byFormat.length > 0 && "md:grid-cols-2")}>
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

      <PostList title="Most recent" posts={filteredRecent} brandColor={brandColor} />

      {topPost && (
        <Card>
          <div className="mb-3 flex items-center justify-between gap-2">
            <h3 className="font-condensed text-sm font-extrabold uppercase tracking-wide text-white">
              Comments — &ldquo;{topPost.caption}&rdquo;
            </h3>
            {(() => {
              const key = topPost.platform ?? (platform !== "all" ? platform : undefined);
              const meta = key ? SOCIALS_PLATFORM_META[key] : undefined;
              const Icon = meta?.icon;
              return Icon && meta ? (
                <span
                  className="flex h-5 w-5 shrink-0 items-center justify-center rounded-[6px] text-white"
                  style={{ background: meta.brandColor }}
                >
                  <Icon className="h-2.5 w-2.5" />
                </span>
              ) : null;
            })()}
          </div>
          <ul className="space-y-3">
            {MOCK_COMMENTS.map((c) => (
              <li key={c.username} className="flex items-center gap-3">
                <span
                  className="flex h-7 w-7 shrink-0 items-center justify-center rounded-full text-[11px] font-bold text-white"
                  style={{ background: c.gradient }}
                >
                  {c.initials}
                </span>
                <div className="min-w-0 flex-1">
                  <p className="text-[12.5px] font-semibold text-white">{c.username}</p>
                  <p className="truncate text-[12.5px] text-muted">{c.body}</p>
                </div>
                <span className="shrink-0 text-[11px] text-muted">{c.ago}</span>
              </li>
            ))}
          </ul>
        </Card>
      )}
    </div>
  );
}
