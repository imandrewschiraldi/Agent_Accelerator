"use client";

import { useEffect, useState } from "react";
import { Card, CardHeader, CardTitle } from "@/components/ui/Card";
import { Button } from "@/components/ui/Button";
import { HierarchyAgentDrilldown } from "@/components/portal/HierarchyAgentDrilldown";

type DownlineAgent = {
  id: string;
  name: string;
  email: string;
  metrics: {
    submittedAP: number;
    submittedCount: number;
    issuedAP: number;
    issuedCount: number;
  };
};

function formatCurrency(value: number) {
  return value.toLocaleString("en-US", { style: "currency", currency: "USD", maximumFractionDigits: 0 });
}

/** Same card/row visual treatment as the admin Hierarchy page's own
 *  downline blocks — a manager's direct reports (not a full downline
 *  rollup through sub-managers, same rule the Agency Dashboard's My Team
 *  toggle uses), each row opening the same drill-down an admin gets.
 *  Unlike the admin page, there's no reassign-to-another-manager or
 *  promote-to-manager control here — those change org structure and stay
 *  admin-only. */
export function HierarchyManagerPanel() {
  const [agents, setAgents] = useState<DownlineAgent[]>([]);
  const [loading, setLoading] = useState(true);
  const [drilldownId, setDrilldownId] = useState<string | null>(null);

  useEffect(() => {
    fetch("/api/portal/hierarchy/downline")
      .then((res) => res.json())
      .then((data) => {
        setAgents(data.agents ?? []);
        setLoading(false);
      });
  }, []);

  if (loading) {
    return <p className="text-sm text-muted">Loading...</p>;
  }

  return (
    <div className="space-y-6">
      <Card>
        <CardHeader>
          <CardTitle>Your Downline — Month to Date</CardTitle>
        </CardHeader>
        {agents.length === 0 ? (
          <p className="text-sm text-muted">No agents report to you yet.</p>
        ) : (
          <div className="rounded-[10px] border border-border p-3">
            <div className="divide-y divide-border">
              {agents.map((agent) => (
                <div key={agent.id} className="flex flex-wrap items-center justify-between gap-4 py-2">
                  <button
                    type="button"
                    onClick={() => setDrilldownId(agent.id)}
                    className="min-w-0 text-left hover:underline"
                  >
                    <p className="truncate text-sm text-white">{agent.name}</p>
                    <p className="truncate text-xs text-muted">{agent.email}</p>
                  </button>
                  <div className="flex shrink-0 items-center gap-6">
                    <div className="text-sm">
                      <p className="text-white">
                        {formatCurrency(agent.metrics.submittedAP)}{" "}
                        <span className="text-muted">({agent.metrics.submittedCount})</span>
                      </p>
                      <p className="text-[11px] text-muted uppercase">Submitted</p>
                    </div>
                    <div className="text-sm">
                      <p className="text-white">
                        {formatCurrency(agent.metrics.issuedAP)}{" "}
                        <span className="text-muted">({agent.metrics.issuedCount})</span>
                      </p>
                      <p className="text-[11px] text-muted uppercase">Issued</p>
                    </div>
                    <Button variant="secondary" onClick={() => setDrilldownId(agent.id)}>
                      View Details
                    </Button>
                  </div>
                </div>
              ))}
            </div>
          </div>
        )}
      </Card>

      {drilldownId && <HierarchyAgentDrilldown agentId={drilldownId} onClose={() => setDrilldownId(null)} />}
    </div>
  );
}
