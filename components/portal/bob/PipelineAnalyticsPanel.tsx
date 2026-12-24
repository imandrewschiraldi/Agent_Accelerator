"use client";

import { useEffect, useState } from "react";
import { BarChart, Bar, XAxis, YAxis, CartesianGrid, Tooltip, Cell, ResponsiveContainer } from "recharts";
import { Card, CardHeader, CardTitle } from "@/components/ui/Card";
import type { LeadType } from "@/lib/leadType";
import type { BobFilterGroup, BobLeadFilterField, BobPolicyFilterField } from "@/lib/bobFilters";
import { Skeleton } from "@/components/ui/Skeleton";
import { EmptyState } from "@/components/ui/EmptyState";
import { BarChart3 } from "lucide-react";

type StageStat = { name: string; everReached: number; avgDaysInStage: number | null };
type LostReasonStat = { reason: string; count: number };
type Analytics = {
  totalRecords: number;
  // Every stat below is computed only over sampledCount records — the most
  // recently created up to a cap (see SAMPLE_CAP in the route) — not the
  // full totalRecords once a pipeline runs into the tens of thousands.
  sampledCount: number;
  sampled: boolean;
  stageStats: StageStat[];
  conversion: { terminalStageName: string | null; convertedCount: number; conversionRate: number };
  topLostReasons: LostReasonStat[];
};

function tooltipStyle() {
  return {
    background: "var(--color-surface2)",
    border: "1px solid var(--color-border)",
    borderRadius: 8,
  };
}

/** Conversion rate + time-in-stage analytics for the Book of Business
 *  pipeline currently selected (phase + leadType) — every number here is
 *  reconstructed from PipelineStageHistory (written at every stage move
 *  going forward, see lib/pipelineSync.ts's logStageChanges) plus each
 *  record's own createdAt, never a separately-tracked metric of its own.
 *  "Ever reached" isn't a strict funnel (a record can move backward or
 *  sideways through non-linear stages like "No Answer"/"Callback Later"),
 *  so it's shown as a per-stage reach count ordered by the pipeline's own
 *  stage order, not as implied step-over-step drop-off percentages. */
export function PipelineAnalyticsPanel({
  phase,
  leadType,
  filterGroup,
}: {
  phase: "LEAD" | "CLIENT";
  leadType: LeadType;
  // The board/list view's own active Advanced Filters / Smart List
  // selection — passed through unchanged so analytics reflects the same
  // subset of records those views are showing, not the whole pipeline.
  filterGroup?: BobFilterGroup<BobLeadFilterField | BobPolicyFilterField> | null;
}) {
  const [data, setData] = useState<Analytics | null>(null);
  const [error, setError] = useState<string | null>(null);

  useEffect(() => {
    function load() {
      setData(null);
      setError(null);
      const params = new URLSearchParams({ phase, leadType });
      if (filterGroup && filterGroup.conditions.length > 0) {
        params.set("filters", JSON.stringify(filterGroup));
      }
      fetch(`/api/portal/pipeline-analytics?${params.toString()}`)
        .then((res) => (res.ok ? res.json() : Promise.reject(res)))
        .then((d) => setData(d))
        .catch(() => setError("Failed to load analytics."));
    }
    load();
  }, [phase, leadType, filterGroup]);

  if (error) return <p className="text-sm text-red-light">{error}</p>;
  if (!data) return <Skeleton rows={3} rowHeight={80} />;

  if (data.totalRecords === 0) {
    return <EmptyState icon={BarChart3} message="No records in this pipeline yet." />;
  }

  const reachData = data.stageStats.map((s) => ({ name: s.name, value: s.everReached }));
  const dwellData = data.stageStats
    .filter((s) => s.avgDaysInStage !== null)
    .map((s) => ({ name: s.name, value: s.avgDaysInStage as number }));

  return (
    <div className="space-y-4">
      {data.sampled && (
        <p className="text-sm text-muted">
          Based on the {data.sampledCount.toLocaleString()} most recently created of{" "}
          {data.totalRecords.toLocaleString()} records — narrow with Filters to analyze a specific slice.
        </p>
      )}
      <Card className="flex flex-wrap items-center gap-6">
        <div>
          <p className="font-condensed text-[11px] font-bold tracking-[0.1em] text-muted uppercase">
            Conversion Rate
          </p>
          <p className="font-condensed text-3xl font-extrabold text-white">
            {data.conversion.conversionRate}%
          </p>
          <p className="text-xs text-muted">
            {data.conversion.convertedCount} of {data.sampledCount} reached{" "}
            {data.conversion.terminalStageName ?? "the terminal stage"}
          </p>
        </div>
      </Card>

      <Card>
        <CardHeader>
          <CardTitle>Stage Reach</CardTitle>
        </CardHeader>
        <p className="mb-3 text-sm text-muted">
          How many records have ever reached each stage, in pipeline order.
        </p>
        <div style={{ height: Math.max(180, reachData.length * 36) }}>
          <ResponsiveContainer width="100%" height="100%">
            <BarChart data={reachData} layout="vertical" margin={{ left: 8, right: 16 }}>
              <CartesianGrid strokeDasharray="3 3" stroke="var(--color-border)" horizontal={false} />
              <XAxis type="number" stroke="var(--color-muted)" fontSize={11} tickLine={false} axisLine={false} allowDecimals={false} />
              <YAxis
                type="category"
                dataKey="name"
                stroke="var(--color-muted)"
                fontSize={11}
                tickLine={false}
                axisLine={false}
                width={140}
              />
              <Tooltip
                cursor={{ fill: "var(--color-surface2)" }}
                contentStyle={tooltipStyle()}
                formatter={(value: unknown): [string, string] => [String(value), "Records"]}
              />
              <Bar dataKey="value" radius={[0, 4, 4, 0]}>
                {reachData.map((_, i) => (
                  <Cell key={i} fill="var(--copper-metal)" />
                ))}
              </Bar>
            </BarChart>
          </ResponsiveContainer>
        </div>
      </Card>

      <Card>
        <CardHeader>
          <CardTitle>Average Time in Stage</CardTitle>
        </CardHeader>
        <p className="mb-3 text-sm text-muted">
          Average days spent in each stage before moving on — only counts completed moves, not
          records still sitting there.
        </p>
        {dwellData.length === 0 ? (
          <EmptyState icon={BarChart3} message="No completed stage moves yet." />
        ) : (
          <div style={{ height: Math.max(180, dwellData.length * 36) }}>
            <ResponsiveContainer width="100%" height="100%">
              <BarChart data={dwellData} layout="vertical" margin={{ left: 8, right: 16 }}>
                <CartesianGrid strokeDasharray="3 3" stroke="var(--color-border)" horizontal={false} />
                <XAxis type="number" stroke="var(--color-muted)" fontSize={11} tickLine={false} axisLine={false} />
                <YAxis
                  type="category"
                  dataKey="name"
                  stroke="var(--color-muted)"
                  fontSize={11}
                  tickLine={false}
                  axisLine={false}
                  width={140}
                />
                <Tooltip
                  cursor={{ fill: "var(--color-surface2)" }}
                  contentStyle={tooltipStyle()}
                  formatter={(value: unknown): [string, string] => [`${value} days`, "Avg. time"]}
                />
                <Bar dataKey="value" radius={[0, 4, 4, 0]}>
                  {dwellData.map((_, i) => (
                    <Cell key={i} fill="var(--color-teal-light)" />
                  ))}
                </Bar>
              </BarChart>
            </ResponsiveContainer>
          </div>
        )}
      </Card>

      {data.topLostReasons.length > 0 && (
        <Card>
          <CardHeader>
            <CardTitle>Top Lost Reasons</CardTitle>
          </CardHeader>
          <p className="mb-3 text-sm text-muted">
            What agents typed in when moving a record onto a stage marked as Lost.
          </p>
          <div className="space-y-2">
            {data.topLostReasons.map(({ reason, count }) => (
              <div
                key={reason}
                className="flex items-center justify-between gap-3 rounded-lg border border-border bg-surface2 px-3 py-2 text-sm"
              >
                <span className="min-w-0 truncate text-foreground">{reason}</span>
                <span className="font-condensed shrink-0 rounded-md bg-red/10 px-2 py-0.5 text-[11px] font-bold text-red-light">
                  {count}
                </span>
              </div>
            ))}
          </div>
        </Card>
      )}

      <Card className="overflow-x-auto">
        <CardHeader>
          <CardTitle>By Stage</CardTitle>
        </CardHeader>
        <table className="w-full text-sm">
          <thead>
            <tr className="font-condensed border-b border-border text-left text-[11px] font-bold tracking-[0.08em] text-muted uppercase">
              <th className="pb-2">Stage</th>
              <th className="pb-2 text-right">Ever Reached</th>
              <th className="pb-2 text-right">Avg. Days in Stage</th>
            </tr>
          </thead>
          <tbody>
            {data.stageStats.map((s) => (
              <tr key={s.name} className="border-b border-border/60 last:border-b-0">
                <td className="py-2 text-foreground">{s.name}</td>
                <td className="py-2 text-right text-foreground">{s.everReached}</td>
                <td className="py-2 text-right text-muted">
                  {s.avgDaysInStage === null ? "—" : `${s.avgDaysInStage} days`}
                </td>
              </tr>
            ))}
          </tbody>
        </table>
      </Card>
    </div>
  );
}
