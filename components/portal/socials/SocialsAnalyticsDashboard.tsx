"use client";

import { useMemo, useState } from "react";
import { AreaChart, Area, XAxis, YAxis, CartesianGrid, Tooltip, ResponsiveContainer } from "recharts";
import { Layers } from "lucide-react";
import type { IconType } from "react-icons";
import { Card } from "@/components/ui/Card";
import { PremiumPanel } from "@/components/portal/dashboard/PremiumPanel";
import { cn } from "@/lib/cn";
import { SOCIALS_PLATFORM_META, type SocialsPlatformKey } from "@/components/portal/Sidebar";
import { getSocialsAnalytics, getSocialsAnalyticsAll, type SocialsAnalytics } from "@/components/portal/socials/socialsMockData";

const RANGE_MULTIPLIER = { "7d": 1, "30d": 3.6, "90d": 9.8 } as const;
type Range = keyof typeof RANGE_MULTIPLIER;

function formatCompact(n: number): string {
  return new Intl.NumberFormat("en-US", { notation: "compact", maximumFractionDigits: 1 }).format(n);
}

function StatTable({ title, subtitle, rows }: { title: string; subtitle: string; rows: { label: string; views: number; reach: number }[] }) {
  return (
    <Card>
      <h3 className="font-condensed text-sm font-extrabold uppercase tracking-wide text-white">{title}</h3>
      <p className="mb-3 text-xs text-muted">{subtitle}</p>
      <table className="w-full text-sm">
        <thead>
          <tr className="text-left text-[11px] font-bold tracking-wide text-muted uppercase">
            <th className="pb-2 font-bold">{title === "By format" ? "Format" : "Audience"}</th>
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
    </Card>
  );
}

function PostList({ title, posts, showAll }: { title: string; posts: SocialsAnalytics["topPosts"]; showAll?: boolean }) {
  return (
    <Card>
      <div className="mb-3 flex items-center justify-between">
        <h3 className="font-condensed text-sm font-extrabold uppercase tracking-wide text-white">{title}</h3>
        {showAll && <span className="text-xs font-semibold text-copper">All</span>}
      </div>
      <ul className="space-y-3">
        {posts.map((post) => (
          <li key={post.id} className="flex items-start gap-3">
            <div className="flex h-10 w-10 shrink-0 items-center justify-center rounded-lg bg-surface2 text-muted">
              <Layers className="h-4 w-4" />
            </div>
            <div className="min-w-0 flex-1">
              <div className="flex items-center gap-2 text-xs text-muted">
                <span>{post.publishedAgo}</span>
                {post.isTrial && (
                  <span className="rounded bg-copper-gradient-12 px-1.5 py-0.5 text-[10px] font-bold text-white">Trial</span>
                )}
              </div>
              <p className="truncate text-sm text-white">{post.caption}</p>
              <p className="text-xs text-muted">
                {formatCompact(post.views)} views
                {post.engagementPct !== undefined && ` · ${post.engagementPct}% eng.`}
              </p>
            </div>
          </li>
        ))}
      </ul>
    </Card>
  );
}

export function SocialsAnalyticsDashboard({ platform }: { platform: "all" | SocialsPlatformKey }) {
  const [range, setRange] = useState<Range>("7d");
  const [vsPrevious, setVsPrevious] = useState(true);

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

  const meta = platform === "all" ? null : SOCIALS_PLATFORM_META[platform];
  const totalViews = data.audience.find((r) => r.label === "Total")?.views ?? data.audience.reduce((s, r) => s + r.views, 0);
  const prevViews = Math.round(totalViews / 1.18);

  return (
    <div className="space-y-5">
      <PremiumPanel className="flex flex-wrap items-center gap-3 px-4 py-3">
        {meta && <PlatformBadge icon={meta.icon} label={meta.label} />}
        <div className="flex items-center gap-1.5 rounded-lg border border-border bg-input-bg p-0.5">
          {(Object.keys(RANGE_MULTIPLIER) as Range[]).map((r) => (
            <button
              key={r}
              type="button"
              onClick={() => setRange(r)}
              className={cn(
                "rounded-md px-2.5 py-1 text-xs font-semibold transition-colors",
                range === r ? "bg-copper-gradient-12 text-white" : "text-copper hover:text-[var(--copper-metal-hi)]",
              )}
            >
              {r === "7d" ? "Last 7 days" : r === "30d" ? "Last 30 days" : "Last 90 days"}
            </button>
          ))}
        </div>
        <label className="flex items-center gap-1.5 text-xs font-semibold text-muted">
          <input type="checkbox" checked={vsPrevious} onChange={(e) => setVsPrevious(e.target.checked)} className="accent-copper" />
          vs previous period
        </label>
        <span className="ml-auto flex items-center gap-1.5 text-xs text-muted">
          <span className="h-1.5 w-1.5 rounded-full bg-[var(--green)]" />
          Synced {data.syncedMinutesAgo}m ago · mock data
        </span>
      </PremiumPanel>

      <PremiumPanel className="p-5">
        <div className="mb-1 flex items-baseline gap-3">
          <h3 className="font-condensed text-base font-extrabold uppercase tracking-wide text-white">Views over time</h3>
          <span className="font-condensed text-2xl font-extrabold text-white">{formatCompact(totalViews)}</span>
          {vsPrevious && (
            <span className="text-xs font-semibold text-[var(--green)]">
              +{Math.round(((totalViews - prevViews) / prevViews) * 100)}% vs previous
            </span>
          )}
        </div>
        <p className="mb-3 text-xs text-muted">Each post&apos;s latest lifetime views, grouped by publish week.</p>
        <div className="h-64">
          <ResponsiveContainer width="100%" height="100%">
            <AreaChart data={data.weeklyViews}>
              <defs>
                <linearGradient id="socialsViewsFill" x1="0" y1="0" x2="0" y2="1">
                  <stop offset="0%" stopColor="var(--copper-metal)" stopOpacity={0.4} />
                  <stop offset="100%" stopColor="var(--copper-metal)" stopOpacity={0} />
                </linearGradient>
              </defs>
              <CartesianGrid strokeDasharray="3 3" stroke="var(--color-border)" vertical={false} />
              <XAxis dataKey="week" stroke="var(--color-muted)" fontSize={11} tickLine={false} axisLine={false} />
              <YAxis stroke="var(--color-muted)" fontSize={11} tickLine={false} axisLine={false} width={48} tickFormatter={formatCompact} />
              <Tooltip
                cursor={{ stroke: "var(--copper-metal)", strokeWidth: 1 }}
                contentStyle={{ background: "var(--color-surface2)", border: "1px solid var(--color-border)", borderRadius: 8 }}
                formatter={(value: unknown): [string, string] => [formatCompact(Number(value)), "Views"]}
              />
              <Area
                type="monotone"
                dataKey="views"
                stroke="var(--copper-metal)"
                strokeWidth={3}
                fill="url(#socialsViewsFill)"
                dot={false}
                activeDot={{ r: 5, stroke: "var(--copper-metal)", strokeWidth: 2, fill: "var(--copper-metal)" }}
              />
            </AreaChart>
          </ResponsiveContainer>
        </div>
      </PremiumPanel>

      <div className="grid gap-5 md:grid-cols-2">
        <StatTable title="Views and reach by audience" subtitle="Account totals for the selected period" rows={data.audience} />
        <StatTable title="By format" subtitle="Same period, broken out by post type" rows={data.byFormat} />
      </div>

      <div className="grid gap-5 md:grid-cols-2">
        <PostList title="Top posts in period" posts={data.topPosts} showAll />
        <PostList title="Most recent" posts={data.mostRecent} />
      </div>
    </div>
  );
}

function PlatformBadge({ icon: Icon, label }: { icon: IconType; label: string }) {
  return (
    <span className="flex items-center gap-2 rounded-lg border border-border bg-input-bg px-2.5 py-1.5 text-xs font-bold text-white">
      <Icon className="h-4 w-4" />
      {label}
    </span>
  );
}
