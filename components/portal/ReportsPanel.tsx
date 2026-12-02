"use client";

import { useEffect, useState } from "react";
import { Button } from "@/components/ui/Button";
import { Card, CardHeader, CardTitle } from "@/components/ui/Card";
import { DashboardRangeSelect } from "@/components/portal/dashboard/DashboardRangeSelect";
import { DashboardRange } from "@/lib/dashboardRange";
import { cn } from "@/lib/cn";
import { CarrierLogo } from "@/components/portal/CarrierLogo";
import { ProductionTimeline } from "@/components/portal/dashboard/analytics/ProductionTimeline";
import { DistributionAnalytics } from "@/components/portal/dashboard/analytics/DistributionAnalytics";

type CarrierRow = {
  carrier: string;
  ap: number;
  count: number;
  avgPremium: number;
};
type ProductRow = {
  product: string;
  ap: number;
  count: number;
  avgCaseSize: number;
};
type TimelinePoint = { label: string; ap: number; count: number };
type RetentionGroup = { inForce: number; lapsed: number; chargeback: number; total: number; persistencyPercent: number };
type RetentionCarrierRow = RetentionGroup & { carrier: string };
type Retention = { overall: RetentionGroup; byCarrier: RetentionCarrierRow[] };

type Scope = "personal" | "org";

function formatCurrency(value: number) {
  return value.toLocaleString("en-US", {
    style: "currency",
    currency: "USD",
    maximumFractionDigits: 0,
  });
}

export function ReportsPanel() {
  const [scope, setScope] = useState<Scope>("personal");
  const [range, setRange] = useState<DashboardRange>("monthly");
  const [carriers, setCarriers] = useState<CarrierRow[]>([]);
  const [products, setProducts] = useState<ProductRow[]>([]);
  const [timeline, setTimeline] = useState<TimelinePoint[]>([]);
  const [retention, setRetention] = useState<Retention | null>(null);
  const [loading, setLoading] = useState(true);

  useEffect(() => {
    fetch(`/api/portal/reports?scope=${scope}&range=${range}`)
      .then((res) => res.json())
      .then((data) => {
        setCarriers(data.carriers ?? []);
        setProducts(data.products ?? []);
        setTimeline(data.timeline ?? []);
        setRetention(data.retention ?? null);
        setLoading(false);
      });
  }, [scope, range]);

  return (
    <div className="space-y-6">
      <div className="flex flex-wrap items-center justify-between gap-3">
        <div className="flex gap-2">
          <button
            onClick={() => setScope("personal")}
            className={cn(
              "font-condensed rounded-lg border-[1.5px] px-4 py-2 text-[13px] font-bold tracking-[0.05em] uppercase transition-colors",
              scope === "personal"
                ? "toggle-pill-active"
                : "border-border text-muted hover:border-copper-gradient hover:text-foreground",
            )}
          >
            My Production
          </button>
          <button
            onClick={() => setScope("org")}
            className={cn(
              "font-condensed rounded-lg border-[1.5px] px-4 py-2 text-[13px] font-bold tracking-[0.05em] uppercase transition-colors",
              scope === "org"
                ? "toggle-pill-active"
                : "border-border text-muted hover:border-copper-gradient hover:text-foreground",
            )}
          >
            Organization
          </button>
        </div>
        <div className="flex items-center gap-2">
          <DashboardRangeSelect value={range} onChange={setRange} />
          <a href={`/api/portal/reports/export?scope=${scope}&range=${range}`}>
            <Button variant="secondary">Export CSV</Button>
          </a>
        </div>
      </div>

      <div className="grid gap-4">
        <ProductionTimeline data={timeline} />
        <div className="grid gap-4 lg:grid-cols-2">
          <DistributionAnalytics
            title="Carrier Distribution"
            avgLabel="avg"
            items={carriers.map((c) => ({ name: c.carrier, ap: c.ap, count: c.count, avg: c.avgPremium }))}
          />
          <DistributionAnalytics
            title="Product Distribution"
            avgLabel="avg case"
            items={products.map((p) => ({ name: p.product, ap: p.ap, count: p.count, avg: p.avgCaseSize }))}
          />
        </div>
      </div>

      <Card>
        <CardHeader>
          <CardTitle>Carrier Performance</CardTitle>
        </CardHeader>
        {!loading && carriers.length === 0 ? (
          <p className="text-sm text-muted">No policies in this range.</p>
        ) : (
          <div className="overflow-x-auto">
            <table className="w-full text-left text-sm">
              <thead>
                <tr className="font-condensed border-b border-border text-[11px] font-bold tracking-[0.1em] text-muted uppercase">
                  <th className="py-2 pr-4">Carrier</th>
                  <th className="py-2 pr-4">Policies</th>
                  <th className="py-2 pr-4">Annual Premium</th>
                  <th className="py-2 pr-4">Avg Premium</th>
                </tr>
              </thead>
              <tbody>
                {carriers.map((c) => (
                  <tr key={c.carrier} className="border-b border-border/60">
                    <td className="py-2 pr-4 text-white">
                      <CarrierLogo
                        name={c.carrier}
                        className="h-5 w-auto object-contain"
                      />
                    </td>
                    <td className="py-2 pr-4 text-muted">{c.count}</td>
                    <td className="py-2 pr-4 text-white">
                      {formatCurrency(c.ap)}
                    </td>
                    <td className="py-2 pr-4 text-muted">
                      {formatCurrency(c.avgPremium)}
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        )}
      </Card>

      <Card>
        <CardHeader>
          <CardTitle>Retention</CardTitle>
        </CardHeader>
        {!retention || retention.overall.total === 0 ? (
          <p className="text-sm text-muted">No issued policies in this range yet.</p>
        ) : (
          <>
            <div className="mb-5 flex flex-wrap items-end gap-6">
              <div>
                <p className="font-condensed text-[11px] font-bold tracking-[0.1em] text-muted uppercase">
                  Persistency
                </p>
                <p className="font-condensed text-3xl font-extrabold text-white">
                  {retention.overall.persistencyPercent.toFixed(1)}%
                </p>
              </div>
              <div>
                <p className="font-condensed text-[11px] font-bold tracking-[0.1em] text-muted uppercase">In Force</p>
                <p className="text-lg font-semibold text-white">{retention.overall.inForce}</p>
              </div>
              <div>
                <p className="font-condensed text-[11px] font-bold tracking-[0.1em] text-muted uppercase">Lapsed</p>
                <p className="text-lg font-semibold text-red-light">{retention.overall.lapsed}</p>
              </div>
              <div>
                <p className="font-condensed text-[11px] font-bold tracking-[0.1em] text-muted uppercase">
                  Chargeback
                </p>
                <p className="text-lg font-semibold text-red-light">{retention.overall.chargeback}</p>
              </div>
            </div>
            <div className="overflow-x-auto">
              <table className="w-full text-left text-sm">
                <thead>
                  <tr className="font-condensed border-b border-border text-[11px] font-bold tracking-[0.1em] text-muted uppercase">
                    <th className="py-2 pr-4">Carrier</th>
                    <th className="py-2 pr-4">Ever Issued</th>
                    <th className="py-2 pr-4">In Force</th>
                    <th className="py-2 pr-4">Lapsed</th>
                    <th className="py-2 pr-4">Chargeback</th>
                    <th className="py-2 pr-4">Persistency</th>
                  </tr>
                </thead>
                <tbody>
                  {retention.byCarrier.map((r) => (
                    <tr key={r.carrier} className="border-b border-border/60">
                      <td className="py-2 pr-4 text-white">
                        <CarrierLogo name={r.carrier} className="h-5 w-auto object-contain" />
                      </td>
                      <td className="py-2 pr-4 text-muted">{r.total}</td>
                      <td className="py-2 pr-4 text-white">{r.inForce}</td>
                      <td className="py-2 pr-4 text-muted">{r.lapsed}</td>
                      <td className="py-2 pr-4 text-muted">{r.chargeback}</td>
                      <td className="py-2 pr-4 text-white">{r.persistencyPercent.toFixed(1)}%</td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
          </>
        )}
      </Card>

      <Card>
        <CardHeader>
          <CardTitle>Product Performance</CardTitle>
        </CardHeader>
        <div className="overflow-x-auto">
          <table className="w-full text-left text-sm">
            <thead>
              <tr className="font-condensed border-b border-border text-[11px] font-bold tracking-[0.1em] text-muted uppercase">
                <th className="py-2 pr-4">Product</th>
                <th className="py-2 pr-4">Policies</th>
                <th className="py-2 pr-4">Annual Premium</th>
                <th className="py-2 pr-4">Avg Case Size</th>
              </tr>
            </thead>
            <tbody>
              {products.map((p) => (
                <tr key={p.product} className="border-b border-border/60">
                  <td className="py-2 pr-4 text-white">{p.product}</td>
                  <td className="py-2 pr-4 text-muted">{p.count}</td>
                  <td className="py-2 pr-4 text-white">
                    {formatCurrency(p.ap)}
                  </td>
                  <td className="py-2 pr-4 text-muted">
                    {formatCurrency(p.avgCaseSize)}
                  </td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      </Card>
    </div>
  );
}
