"use client";

import { useEffect, useState } from "react";
import { Modal } from "@/components/ui/Modal";
import { Button } from "@/components/ui/Button";
import { Input } from "@/components/ui/Input";
import { formatCurrency } from "@/lib/formatMoney";
import type { AgentKpiTeamRow } from "@/lib/kpiTracker";
import { Skeleton } from "@/components/ui/Skeleton";

type Deal = {
  id: string;
  clientName: string;
  carrier: string;
  product: string | null;
  line: "LIFE" | "ANNUITY" | "HEALTH";
  annualPremium: string;
  status: "SUBMITTED" | "ISSUED" | "CHARGEBACK";
  submittedAt: string;
  issuedAt: string | null;
  pipelineStage: { name: string } | null;
};

type CompLevelHistoryEntry = {
  id: string;
  fromCompLevel: string | null;
  toCompLevel: string | null;
  createdAt: string;
  changedBy: { name: string } | null;
};

type DrilldownData = {
  agent: {
    id: string;
    name: string;
    email: string;
    role: "AGENT" | "MANAGER";
    compLevel: string | null;
    onFreeLeads: boolean;
  };
  kpi: AgentKpiTeamRow | null;
  deals: Deal[];
  compLevelHistory: CompLevelHistoryEntry[];
};

function formatPct(rate: number | null): string {
  return rate === null ? "—" : `${Math.round(rate * 100)}%`;
}

/** The Hierarchy page's per-agent drill-down — commission level editing,
 *  a KPI Tracker snapshot, their most recent deals, and the comp-level
 *  audit trail. Shared by both the admin and manager Hierarchy panels. */
export function HierarchyAgentDrilldown({ agentId, onClose }: { agentId: string; onClose: () => void }) {
  const [data, setData] = useState<DrilldownData | null>(null);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);
  const [compLevelInput, setCompLevelInput] = useState("");
  const [saving, setSaving] = useState(false);
  const [saveMessage, setSaveMessage] = useState<string | null>(null);
  const [togglingFreeLeads, setTogglingFreeLeads] = useState(false);

  useEffect(() => {
    async function load() {
      setLoading(true);
      setError(null);
      try {
        const res = await fetch(`/api/portal/hierarchy/agents/${agentId}`);
        const body = await res.json();
        if (!res.ok) throw new Error(body.error ?? "Failed to load");
        setData(body);
        setCompLevelInput(body.agent.compLevel ?? "");
      } catch (e) {
        setError(e instanceof Error ? e.message : "Failed to load");
      } finally {
        setLoading(false);
      }
    }
    load();
  }, [agentId]);

  async function saveCompLevel() {
    setSaving(true);
    setSaveMessage(null);
    const res = await fetch(`/api/portal/hierarchy/agents/${agentId}/comp-level`, {
      method: "PATCH",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({ compLevel: compLevelInput.trim() || null }),
    });
    const body = await res.json().catch(() => null);
    setSaving(false);
    if (!res.ok) {
      setSaveMessage(body?.error ?? "Failed to save.");
      return;
    }
    // A manager's edit is queued for admin approval rather than applied —
    // compLevel doesn't actually change yet, so there's nothing to re-fetch.
    setSaveMessage(body?.pending ? "Submitted for admin approval." : "Saved.");
    if (!body?.pending) {
      // Re-fetch so the change history list picks up the new entry without
      // a full page reload.
      const refreshed = await fetch(`/api/portal/hierarchy/agents/${agentId}`).then((r) => r.json());
      setData(refreshed);
    }
  }

  async function toggleOnFreeLeads() {
    if (!data) return;
    setTogglingFreeLeads(true);
    const res = await fetch(`/api/portal/hierarchy/agents/${agentId}/on-free-leads`, {
      method: "PATCH",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({ onFreeLeads: !data.agent.onFreeLeads }),
    });
    setTogglingFreeLeads(false);
    if (!res.ok) return;
    setData({ ...data, agent: { ...data.agent, onFreeLeads: !data.agent.onFreeLeads } });
  }

  const rates = data?.kpi?.rates ?? null;

  return (
    <Modal open onClose={onClose} title={data?.agent.name ?? "Agent"} maxWidthClassName="max-w-3xl">
      {loading && <Skeleton rows={3} rowHeight={60} />}
      {error && <p className="text-sm text-red-light">{error}</p>}

      {data && (
        <div className="space-y-6">
          <div>
            <p className="text-sm text-muted">{data.agent.email}</p>
          </div>

          <div className="rounded-lg border-copper-dim-gradient bg-surface2 p-4">
            <p className="mb-2 text-[11px] font-bold tracking-[0.1em] text-muted uppercase">Commission Level</p>
            <div className="flex items-end gap-2">
              <Input
                className="max-w-[160px]"
                value={compLevelInput}
                onChange={(e) => setCompLevelInput(e.target.value)}
                placeholder="e.g. 80%"
              />
              <Button onClick={saveCompLevel} disabled={saving}>
                {saving ? "Saving..." : "Save"}
              </Button>
              {saveMessage && <span className="text-sm text-muted">{saveMessage}</span>}
            </div>
            {data.compLevelHistory.length > 0 && (
              <details className="mt-3">
                <summary className="cursor-pointer text-xs text-teal-light hover:underline">
                  Change history ({data.compLevelHistory.length})
                </summary>
                <ul className="mt-2 space-y-1 text-xs text-muted">
                  {data.compLevelHistory.map((h) => (
                    <li key={h.id}>
                      {new Date(h.createdAt).toLocaleDateString()} — {h.changedBy?.name ?? "Unknown"} changed{" "}
                      {h.fromCompLevel ?? "(none)"} → {h.toCompLevel ?? "(none)"}
                    </li>
                  ))}
                </ul>
              </details>
            )}
            <div className="mt-3 flex items-center gap-2 border-t border-border pt-3">
              <span className="text-sm text-muted">
                On Free Leads <span className="text-muted/70">(gates the 3-month promotion hold)</span>
              </span>
              <Button variant="ghost" onClick={toggleOnFreeLeads} disabled={togglingFreeLeads}>
                {data.agent.onFreeLeads ? "Yes — mark as not on free leads" : "No — mark as on free leads"}
              </Button>
            </div>
          </div>

          <div>
            <p className="mb-2 text-[11px] font-bold tracking-[0.1em] text-muted uppercase">
              KPI Tracker — Month to Date
            </p>
            {data.kpi && rates ? (
              <div className="grid grid-cols-3 gap-3 sm:grid-cols-5">
                {[
                  { label: "Days Active", value: String(data.kpi.daysActive) },
                  { label: "Dials", value: String(data.kpi.dials) },
                  { label: "Appts Shown", value: String(data.kpi.apptsShown) },
                  { label: "Deals Closed", value: String(data.kpi.dealsClosed) },
                  { label: "AP Submitted", value: formatCurrency(data.kpi.apSubmitted) },
                  { label: "Pickup Rate", value: formatPct(rates.pickupRate) },
                  { label: "Show Rate", value: formatPct(rates.showRate) },
                  { label: "Close Rate", value: formatPct(rates.closeRate) },
                ].map((tile) => (
                  <div key={tile.label} className="rounded-lg border border-border bg-surface2 p-2 text-center">
                    <p className="text-sm font-semibold text-white">{tile.value}</p>
                    <p className="text-[10px] text-muted uppercase">{tile.label}</p>
                  </div>
                ))}
              </div>
            ) : (
              <p className="text-sm text-muted">No KPI entries logged this month.</p>
            )}
          </div>

          <div>
            <p className="mb-2 text-[11px] font-bold tracking-[0.1em] text-muted uppercase">
              Recent Deals ({data.deals.length})
            </p>
            {data.deals.length === 0 ? (
              <p className="text-sm text-muted">No deals yet.</p>
            ) : (
              <div className="max-h-64 overflow-y-auto">
                <table className="w-full text-left text-sm">
                  <thead>
                    <tr className="font-condensed border-b border-border text-[10px] font-bold tracking-[0.1em] text-muted uppercase">
                      <th className="py-1.5 pr-3">Client</th>
                      <th className="py-1.5 pr-3">Carrier</th>
                      <th className="py-1.5 pr-3">AP</th>
                      <th className="py-1.5 pr-3">Stage</th>
                      <th className="py-1.5 pr-3">Submitted</th>
                    </tr>
                  </thead>
                  <tbody>
                    {data.deals.map((deal) => (
                      <tr key={deal.id} className="border-b border-border/60">
                        <td className="py-1.5 pr-3 text-white">{deal.clientName}</td>
                        <td className="py-1.5 pr-3 text-muted">{deal.carrier}</td>
                        <td className="py-1.5 pr-3 text-white">{formatCurrency(Number(deal.annualPremium))}</td>
                        <td className="py-1.5 pr-3 text-muted">{deal.pipelineStage?.name ?? deal.status}</td>
                        <td className="py-1.5 pr-3 text-muted">
                          {new Date(deal.submittedAt).toLocaleDateString()}
                        </td>
                      </tr>
                    ))}
                  </tbody>
                </table>
              </div>
            )}
          </div>
        </div>
      )}
    </Modal>
  );
}
