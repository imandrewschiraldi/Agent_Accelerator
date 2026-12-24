"use client";

import { useEffect, useState } from "react";
import { Card, CardHeader, CardTitle } from "@/components/ui/Card";
import { AgencyKpiGrid } from "@/components/portal/agency/AgencyKpiGrid";
import { TopProducers } from "@/components/portal/agency/TopProducers";
import { RecentActivity } from "@/components/portal/agency/RecentActivity";
import { DashboardRangeSelect } from "@/components/portal/dashboard/DashboardRangeSelect";
import { PageHeading } from "@/components/portal/PageHeading";
import { ProductionTimeline } from "@/components/portal/dashboard/analytics/ProductionTimeline";
import { DistributionAnalytics } from "@/components/portal/dashboard/analytics/DistributionAnalytics";
import { StatusAnalytics } from "@/components/portal/dashboard/analytics/StatusAnalytics";
import { AgencyKpiData, TopProducer, RecentActivityItem } from "@/lib/agencyDashboardShared";
import { DashboardRange } from "@/lib/dashboardRange";
import { cn } from "@/lib/cn";
import { Skeleton } from "@/components/ui/Skeleton";

type AgencyScope = "agency" | "team";

type Overview = {
  kpis: AgencyKpiData;
  topProducers: TopProducer[];
  recentActivity: RecentActivityItem[];
  analytics: {
    timeline: { label: string; ap: number; count: number }[];
    carriers: { carrier: string; ap: number; count: number; avgPremium: number }[];
    products: { product: string; ap: number; count: number; avgCaseSize: number }[];
    statusAnalytics: { breakdown: { status: string; count: number; percent: number }[]; conversionRate: number };
  };
  // False for Admin (always whole-agency, no toggle) and for a Manager with
  // no direct reports (nothing to switch to) — see app/api/portal/agency/overview.
  canScopeToTeam: boolean;
  // Admin-only: each manager's own Active Writing Ratio. Null for everyone
  // else — a manager just sees their own number via the KPI tile above.
  managerBreakdown: { managerId: string; managerName: string; totalRoster: number; activeWriting: number; ratio: number }[] | null;
};

const POLL_MS = 25000;

/** "Whole Agency" / "My Team" — only ever rendered once `overview.canScopeToTeam`
 *  is known true, so there's no flash of a toggle that then disappears. */
function AgencyScopeToggle({ value, onChange }: { value: AgencyScope; onChange: (scope: AgencyScope) => void }) {
  const options: { key: AgencyScope; label: string }[] = [
    { key: "agency", label: "Whole Agency" },
    { key: "team", label: "My Team" },
  ];
  return (
    <div className="flex items-center rounded-lg border border-border p-0.5">
      {options.map((opt) => (
        <button
          key={opt.key}
          type="button"
          onClick={() => onChange(opt.key)}
          className={cn(
            "font-condensed rounded-md px-3 py-1 text-xs font-bold tracking-wide uppercase transition-colors",
            value === opt.key ? "bg-copper/20 text-copper" : "text-muted hover:text-foreground",
          )}
        >
          {opt.label}
        </button>
      ))}
    </div>
  );
}

export function AgencyDashboardClient() {
  const [overview, setOverview] = useState<Overview | null>(null);
  const [loadError, setLoadError] = useState<string | null>(null);
  const [range, setRange] = useState<DashboardRange>("monthly");
  const [scope, setScope] = useState<AgencyScope>("agency");

  useEffect(() => {
    async function load() {
      try {
        const res = await fetch(`/api/portal/agency/overview?range=${range}&scope=${scope}`);
        if (!res.ok) {
          const body = await res.json().catch(() => null);
          throw new Error(body?.error ?? `Failed to load agency dashboard (${res.status})`);
        }
        setOverview(await res.json());
        setLoadError(null);
      } catch (err) {
        setLoadError(err instanceof Error ? err.message : "Failed to load agency dashboard.");
      }
    }
    load();
    const interval = setInterval(load, POLL_MS);
    return () => clearInterval(interval);
  }, [range, scope]);

  return (
    <div className="space-y-6">
      <PageHeading slug="agency-dashboard" alt="Agency Dashboard" />
      <div className="flex flex-wrap items-center justify-between gap-3">
        <p className="text-sm text-muted">
          {scope === "team" && overview?.canScopeToTeam
            ? "Production across your direct team."
            : "Company-wide production across every Tier 1 Financial agent."}
        </p>
        <div className="flex items-center gap-2">
          {overview?.canScopeToTeam && <AgencyScopeToggle value={scope} onChange={setScope} />}
          <DashboardRangeSelect value={range} onChange={setRange} />
        </div>
      </div>

      {loadError ? (
        <p className="text-sm text-red-light">{loadError}</p>
      ) : !overview ? (
        <Skeleton rows={8} rowHeight={92} cols={4} />
      ) : (
        <>
          <AgencyKpiGrid data={overview.kpis} />

          {overview.managerBreakdown && overview.managerBreakdown.length > 0 && (
            <Card>
              <CardHeader>
                <CardTitle>Active Writing Ratio by Manager</CardTitle>
              </CardHeader>
              <div className="overflow-x-auto">
                <table className="w-full text-left text-sm">
                  <thead>
                    <tr className="font-condensed border-b border-border text-[11px] font-bold tracking-[0.1em] text-muted uppercase">
                      <th className="py-2 pr-4">Manager</th>
                      <th className="py-2 pr-4">Active Writing Ratio</th>
                    </tr>
                  </thead>
                  <tbody>
                    {overview.managerBreakdown.map((row) => (
                      <tr key={row.managerId} className="border-b border-border/60">
                        <td className="py-2 pr-4 text-white">{row.managerName}</td>
                        <td className="py-2 pr-4 text-white">
                          {Math.round(row.ratio * 100)}%{" "}
                          <span className="text-muted">
                            ({row.activeWriting}/{row.totalRoster})
                          </span>
                        </td>
                      </tr>
                    ))}
                  </tbody>
                </table>
              </div>
            </Card>
          )}

          <div className="grid gap-4 lg:grid-cols-2">
            <TopProducers producers={overview.topProducers} />
            <RecentActivity items={overview.recentActivity} />
          </div>

          <div>
            <h2 className="mb-3 text-lg font-bold text-white">Agency Analytics</h2>
            <div className="grid gap-4">
              <ProductionTimeline data={overview.analytics.timeline} />
              <div className="grid gap-4 lg:grid-cols-2">
                <DistributionAnalytics
                  title="Carrier Analytics"
                  avgLabel="avg"
                  items={overview.analytics.carriers.map((c) => ({ name: c.carrier, ap: c.ap, count: c.count, avg: c.avgPremium }))}
                />
                <DistributionAnalytics
                  title="Product Analytics"
                  avgLabel="avg case"
                  items={overview.analytics.products.map((p) => ({ name: p.product, ap: p.ap, count: p.count, avg: p.avgCaseSize }))}
                />
              </div>
              <StatusAnalytics
                breakdown={overview.analytics.statusAnalytics.breakdown}
                conversionRate={overview.analytics.statusAnalytics.conversionRate}
              />
            </div>
          </div>
        </>
      )}
    </div>
  );
}
