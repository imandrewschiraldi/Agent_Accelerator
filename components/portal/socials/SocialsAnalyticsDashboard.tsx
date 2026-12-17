"use client";

import { useMemo, useState } from "react";
import { useRouter } from "next/navigation";
import { AreaChart, Area, XAxis, YAxis, CartesianGrid, Tooltip, ResponsiveContainer } from "recharts";
import { Search, CalendarDays, Image as ImageIcon, ChevronDown } from "lucide-react";
import { Card } from "@/components/ui/Card";
import { cn } from "@/lib/cn";
import { SOCIALS_PLATFORM_KEYS, SOCIALS_PLATFORM_META, type SocialsPlatformKey } from "@/components/portal/Sidebar";
import { getSocialsAnalytics, getSocialsAnalyticsAll, type SocialsAnalytics, type SocialsPost } from "@/components/portal/socials/socialsMockData";

const RANGE_OPTIONS = { "7d": "Last 7 days", "30d": "Last 30 days", "90d": "Last 90 days" } as const;
const RANGE_MULTIPLIER = { "7d": 1, "30d": 3.6, "90d": 9.8 } as const;
const RANGE_DAYS = { "7d": 7, "30d": 30, "90d": 90 } as const;
type Range = keyof typeof RANGE_OPTIONS;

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

/** A plain-looking `<select>` styled to read as a dropdown filter chip
 * (bordered pill + chevron) rather than a native browser control — same
 * row the reference's "All platforms ▾" / "Last 7 days ▾" filters use. */
function FilterSelect({
  value,
  onChange,
  options,
}: {
  value: string;
  onChange: (value: string) => void;
  options: { value: string; label: string }[];
}) {
  return (
    <div className="relative">
      <select
        value={value}
        onChange={(e) => onChange(e.target.value)}
        className="appearance-none rounded-lg border border-border bg-input-bg py-1.5 pr-7 pl-3 text-xs font-semibold text-white outline-none"
      >
        {options.map((opt) => (
          <option key={opt.value} value={opt.value}>
            {opt.label}
          </option>
        ))}
      </select>
      <ChevronDown className="pointer-events-none absolute top-1/2 right-2 h-3 w-3 -translate-y-1/2 text-muted" />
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

function PostList({ title, posts, brandColor, showAllLink }: { title: string; posts: SocialsPost[]; brandColor: string; showAllLink?: boolean }) {
  return (
    <Card>
      <div className="mb-3 flex items-center justify-between">
        <h3 className="font-condensed text-sm font-extrabold uppercase tracking-wide text-white">{title}</h3>
        {showAllLink && <span className="text-xs font-semibold text-copper">All</span>}
      </div>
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

export function SocialsAnalyticsDashboard({ platform }: { platform: "all" | SocialsPlatformKey }) {
  const router = useRouter();
  const [range, setRange] = useState<Range>("7d");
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
  const platformOptions = [
    { value: "all", label: "All platforms" },
    ...SOCIALS_PLATFORM_KEYS.map((key) => ({ value: key, label: SOCIALS_PLATFORM_META[key].label })),
  ];

  const rangeDays = RANGE_DAYS[range];
  const rangeStart = formatDate(daysBeforeToday(rangeDays));
  const rangeEnd = formatDate(TODAY);
  const totalRow = data.audience.find((r) => r.label === "Total");
  const totalViews = totalRow?.views ?? data.audience.reduce((s, r) => s + r.views, 0);
  const totalReach = totalRow?.reach ?? data.audience.reduce((s, r) => s + r.reach, 0);

  return (
    <div className="space-y-5">
      {/* Bare filter row — no card around it, matching the reference: the
          search box, platform/range dropdowns, vs-previous checkbox and
          sync status sit directly on the page, same as the chart below. */}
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
          <FilterSelect
            value={platform}
            onChange={(v) => router.push(v === "all" ? "/socials/platforms/all" : `/socials/platforms/${v}`)}
            options={platformOptions}
          />
          <FilterSelect value={range} onChange={(v) => setRange(v as Range)} options={Object.entries(RANGE_OPTIONS).map(([value, label]) => ({ value, label }))} />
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

      {/* Bare chart — no card, no heading, just the sparkline and its
          caption, same as the reference. */}
      <div>
        <div className="h-32">
          <ResponsiveContainer width="100%" height="100%">
            <AreaChart data={data.weeklyViews} margin={{ top: 4, right: 4, left: 0, bottom: 0 }}>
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
        <p className="mt-2 text-xs text-muted">
          Each post&apos;s latest lifetime views, grouped by publish week. Recent weeks are still accumulating.
        </p>
      </div>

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

      <div className="grid gap-5 md:grid-cols-2">
        <PostList title="Top posts in period" posts={filteredTop} brandColor={brandColor} showAllLink />
        <PostList title="Most recent" posts={filteredRecent} brandColor={brandColor} />
      </div>
    </div>
  );
}
