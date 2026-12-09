"use client";

import { useEffect, useState } from "react";
import { Button } from "@/components/ui/Button";
import { Select } from "@/components/ui/Input";
import { Card, CardHeader, CardTitle } from "@/components/ui/Card";
import { HierarchyAgentDrilldown } from "@/components/portal/HierarchyAgentDrilldown";

type HierarchyUser = {
  id: string;
  name: string;
  email: string;
  role: "ADMIN" | "MANAGER" | "AGENT";
  managerId: string | null;
  active: boolean;
};

export function HierarchyAdminPanel() {
  const [users, setUsers] = useState<HierarchyUser[]>([]);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);
  const [busyId, setBusyId] = useState<string | null>(null);
  const [drilldownId, setDrilldownId] = useState<string | null>(null);

  useEffect(() => {
    fetch("/api/admin/hierarchy")
      .then((res) => res.json())
      .then((data) => {
        setUsers(data.users ?? []);
        setLoading(false);
      });
  }, []);

  async function patchUser(id: string, body: Record<string, unknown>) {
    setBusyId(id);
    setError(null);
    const res = await fetch(`/api/admin/hierarchy/${id}`, {
      method: "PATCH",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify(body),
    });
    const data = await res.json();
    setBusyId(null);
    if (!res.ok) {
      setError(data.error ?? "Failed to update.");
      return;
    }
    setUsers((prev) => prev.map((u) => (u.id === id ? data.user : u)));
  }

  if (loading) {
    return <p className="text-sm text-muted">Loading...</p>;
  }

  // Admins can also personally run a downline, not just promoted managers —
  // an admin who has agents reporting directly to them shouldn't need to
  // switch their own account to MANAGER (and lose this very screen) just to
  // be assignable here.
  const supervisors = users.filter((u) => u.role === "MANAGER" || u.role === "ADMIN");
  const agents = users.filter((u) => u.role === "AGENT");

  function AgentRow({ agent }: { agent: HierarchyUser }) {
    return (
      <div className="flex items-center justify-between gap-4 py-2">
        <button
          type="button"
          onClick={() => setDrilldownId(agent.id)}
          className="min-w-0 text-left hover:underline"
        >
          <p className="truncate text-sm text-white">{agent.name}</p>
          <p className="truncate text-xs text-muted">{agent.email}</p>
        </button>
        <div className="flex shrink-0 items-center gap-2">
          <Button variant="secondary" onClick={() => setDrilldownId(agent.id)}>
            View Details
          </Button>
          <Select
            className="w-44 py-1 text-xs"
            value={agent.managerId ?? ""}
            disabled={busyId === agent.id}
            onChange={(e) => patchUser(agent.id, { managerId: e.target.value || null })}
          >
            <option value="">— Unassigned —</option>
            {supervisors.map((m) => (
              <option key={m.id} value={m.id}>
                {m.name}
                {m.role === "ADMIN" ? " (Admin)" : ""}
              </option>
            ))}
          </Select>
          <Button
            variant="ghost"
            disabled={busyId === agent.id}
            onClick={() => patchUser(agent.id, { role: "MANAGER" })}
          >
            Promote
          </Button>
        </div>
      </div>
    );
  }

  return (
    <div className="space-y-6">
      {error && <p className="text-sm text-red-light">{error}</p>}

      <Card>
        <CardHeader>
          <CardTitle>Managers</CardTitle>
        </CardHeader>
        {supervisors.length === 0 && <p className="text-sm text-muted">No managers yet — promote an agent below.</p>}
        <div className="space-y-4">
          {supervisors.map((manager) => {
            const downline = agents.filter((a) => a.managerId === manager.id);
            return (
              <div key={manager.id} className="rounded-[10px] border border-border p-3">
                <div className="flex items-center justify-between">
                  {manager.role === "MANAGER" ? (
                    <button type="button" onClick={() => setDrilldownId(manager.id)} className="text-left hover:underline">
                      <p className="text-sm font-semibold text-white">{manager.name}</p>
                      <p className="text-xs text-muted">
                        {manager.email} · {downline.length} agent{downline.length === 1 ? "" : "s"}
                      </p>
                    </button>
                  ) : (
                    <div>
                      <p className="text-sm font-semibold text-white">
                        {manager.name}
                        <span className="text-muted"> (Admin)</span>
                      </p>
                      <p className="text-xs text-muted">
                        {manager.email} · {downline.length} agent{downline.length === 1 ? "" : "s"}
                      </p>
                    </div>
                  )}
                  {/* Admin status isn't managed through this panel, so there's
                      no equivalent "demote" action for an admin supervisor. */}
                  <div className="flex items-center gap-2">
                    {manager.role === "MANAGER" && (
                      <Button variant="secondary" onClick={() => setDrilldownId(manager.id)}>
                        View Details
                      </Button>
                    )}
                    {manager.role === "MANAGER" && (
                      <Button
                        variant="ghost"
                        disabled={busyId === manager.id}
                        onClick={() => patchUser(manager.id, { role: "AGENT" })}
                      >
                        Demote to Agent
                      </Button>
                    )}
                  </div>
                </div>
                {downline.length > 0 && (
                  <div className="mt-2 divide-y divide-border border-t border-border pl-4">
                    {downline.map((agent) => (
                      <AgentRow key={agent.id} agent={agent} />
                    ))}
                  </div>
                )}
              </div>
            );
          })}
        </div>
      </Card>

      <Card>
        <CardHeader>
          <CardTitle>Unassigned Agents</CardTitle>
        </CardHeader>
        {agents.filter((a) => !a.managerId).length === 0 ? (
          <p className="text-sm text-muted">Every agent reports to a manager.</p>
        ) : (
          <div className="divide-y divide-border">
            {agents
              .filter((a) => !a.managerId)
              .map((agent) => (
                <AgentRow key={agent.id} agent={agent} />
              ))}
          </div>
        )}
      </Card>

      {drilldownId && <HierarchyAgentDrilldown agentId={drilldownId} onClose={() => setDrilldownId(null)} />}
    </div>
  );
}
