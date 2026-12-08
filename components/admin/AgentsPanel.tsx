"use client";

import { useMemo, useState } from "react";
import { Button } from "@/components/ui/Button";
import { Input } from "@/components/ui/Input";
import { Card, CardHeader, CardTitle } from "@/components/ui/Card";
import { StateMultiSelect } from "@/components/shared/StateMultiSelect";
import { agentStatusRank } from "@/lib/agentStatus";
import { cn } from "@/lib/cn";

type Agent = {
  id: string;
  name: string;
  email: string;
  role: "ADMIN" | "MANAGER" | "AGENT";
  licensedStates: string[];
  active: boolean;
  compLevel: string | null;
  vaultEnabled: boolean;
  vaultAccessStartedAt: string | null;
  assignmentEnabled: boolean;
  agencyDashboardEnabled: boolean;
  recruitingRadarEnabled: boolean;
  onFreeLeads: boolean;
  inviteAccepted: boolean;
  leadCount: number;
  createdAt: string;
};

const VAULT_ACCESS_DAYS = 90;

// vaultAccessStartedAt overrides createdAt as the window's start once an
// admin restarts it — mirrors hasVaultAccess()'s anchor logic in lib/vault.ts.
function vaultAccessStatus(agent: Pick<Agent, "createdAt" | "vaultEnabled" | "vaultAccessStartedAt">): {
  label: string;
  on: boolean;
} {
  if (!agent.vaultEnabled) return { label: "Off (manual)", on: false };
  const windowStart = agent.vaultAccessStartedAt ?? agent.createdAt;
  const cutoff = new Date(windowStart).getTime() + VAULT_ACCESS_DAYS * 24 * 60 * 60 * 1000;
  const daysLeft = Math.ceil((cutoff - Date.now()) / (24 * 60 * 60 * 1000));
  return daysLeft > 0 ? { label: `${daysLeft} day(s) left`, on: true } : { label: "Expired", on: false };
}

// Shared green/red treatment for every On-Off status cell and toggle
// button in this table — green for whatever state is currently "on"
// (On, Active, Deactivate), red for "off" (Off, Inactive, Activate).
function statusTextClass(on: boolean): string {
  return on ? "text-green-light" : "text-red-light";
}
// "!" forces these to win over the ghost Button variant's own text-muted /
// hover:text-foreground classes, since cn() here is a plain clsx with no
// Tailwind class-conflict resolution to fall back on.
function statusButtonClass(on: boolean): string {
  return on ? "!text-green-light hover:!text-green-light" : "!text-red-light hover:!text-red-light";
}


export function AgentsPanel({ initialAgents, currentUserId }: { initialAgents: Agent[]; currentUserId: string | null }) {
  const [agents, setAgents] = useState(initialAgents);
  const [editingId, setEditingId] = useState<string | null>(null);
  const [editStates, setEditStates] = useState<string[]>([]);
  const [resendingId, setResendingId] = useState<string | null>(null);
  const [resendMessage, setResendMessage] = useState<{ id: string; text: string } | null>(null);
  const [deletingId, setDeletingId] = useState<string | null>(null);
  const [deleteError, setDeleteError] = useState<{ id: string; text: string } | null>(null);
  const [compLevelDrafts, setCompLevelDrafts] = useState<Record<string, string>>({});
  const [togglingId, setTogglingId] = useState<string | null>(null);
  const [restartingVaultId, setRestartingVaultId] = useState<string | null>(null);
  const [togglingAgencyId, setTogglingAgencyId] = useState<string | null>(null);
  const [togglingRecruitingId, setTogglingRecruitingId] = useState<string | null>(null);
  const [togglingFreeLeadsId, setTogglingFreeLeadsId] = useState<string | null>(null);

  const [showForm, setShowForm] = useState(false);
  const [form, setForm] = useState({ name: "", email: "", licensedStates: [] as string[] });
  const [error, setError] = useState<string | null>(null);
  const [loading, setLoading] = useState(false);

  async function createAgent() {
    setLoading(true);
    setError(null);
    const res = await fetch("/api/admin/agents", {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify(form),
    });
    const data = await res.json();
    setLoading(false);
    if (!res.ok) {
      setError(data.error ?? "Failed to create agent");
      return;
    }
    setAgents((prev) => [...prev, { ...data.agent, role: "AGENT" as const, leadCount: 0 }]);
    setForm({ name: "", email: "", licensedStates: [] });
    setShowForm(false);
    if (data.warning) {
      setResendMessage({ id: data.agent.id, text: data.warning });
    }
  }

  async function resendInvite(agent: Agent) {
    setResendingId(agent.id);
    setResendMessage(null);
    const res = await fetch(`/api/admin/agents/${agent.id}/resend-invite`, { method: "POST" });
    const data = await res.json();
    setResendingId(null);
    setResendMessage({
      id: agent.id,
      text: res.ok ? `Invite resent to ${agent.email}.` : (data.error ?? "Failed to resend invite."),
    });
  }

  async function saveLicensedStates(agentId: string) {
    const res = await fetch(`/api/admin/agents/${agentId}`, {
      method: "PATCH",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({ licensedStates: editStates }),
    });
    if (res.ok) {
      const data = await res.json();
      setAgents((prev) => prev.map((a) => (a.id === agentId ? { ...a, licensedStates: data.agent.licensedStates } : a)));
      setEditingId(null);
    }
  }

  async function toggleActive(agent: Agent) {
    const res = await fetch(`/api/admin/agents/${agent.id}`, {
      method: "PATCH",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({ active: !agent.active }),
    });
    if (res.ok) {
      setAgents((prev) => prev.map((a) => (a.id === agent.id ? { ...a, active: !a.active } : a)));
    }
  }

  async function toggleVaultEnabled(agent: Agent) {
    setTogglingId(agent.id);
    const res = await fetch(`/api/admin/agents/${agent.id}`, {
      method: "PATCH",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({ vaultEnabled: !agent.vaultEnabled }),
    });
    setTogglingId(null);
    if (res.ok) {
      setAgents((prev) => prev.map((a) => (a.id === agent.id ? { ...a, vaultEnabled: !a.vaultEnabled } : a)));
    }
  }

  async function restartVaultAccess(agent: Agent) {
    if (!window.confirm(`Restart ${agent.name}'s 90-day Vault access window starting now?`)) return;
    setRestartingVaultId(agent.id);
    const res = await fetch(`/api/admin/agents/${agent.id}`, {
      method: "PATCH",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({ restartVaultAccess: true }),
    });
    setRestartingVaultId(null);
    if (res.ok) {
      const data = await res.json();
      setAgents((prev) =>
        prev.map((a) =>
          a.id === agent.id
            ? { ...a, vaultEnabled: data.agent.vaultEnabled, vaultAccessStartedAt: data.agent.vaultAccessStartedAt }
            : a,
        ),
      );
    }
  }

  async function toggleAgencyDashboardEnabled(agent: Agent) {
    setTogglingAgencyId(agent.id);
    const res = await fetch(`/api/admin/agents/${agent.id}`, {
      method: "PATCH",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({ agencyDashboardEnabled: !agent.agencyDashboardEnabled }),
    });
    setTogglingAgencyId(null);
    if (res.ok) {
      setAgents((prev) =>
        prev.map((a) => (a.id === agent.id ? { ...a, agencyDashboardEnabled: !a.agencyDashboardEnabled } : a)),
      );
    }
  }

  async function toggleRecruitingRadarEnabled(agent: Agent) {
    setTogglingRecruitingId(agent.id);
    const res = await fetch(`/api/admin/agents/${agent.id}`, {
      method: "PATCH",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({ recruitingRadarEnabled: !agent.recruitingRadarEnabled }),
    });
    setTogglingRecruitingId(null);
    if (res.ok) {
      setAgents((prev) =>
        prev.map((a) => (a.id === agent.id ? { ...a, recruitingRadarEnabled: !a.recruitingRadarEnabled } : a)),
      );
    }
  }

  async function toggleOnFreeLeads(agent: Agent) {
    setTogglingFreeLeadsId(agent.id);
    const res = await fetch(`/api/admin/agents/${agent.id}`, {
      method: "PATCH",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({ onFreeLeads: !agent.onFreeLeads }),
    });
    setTogglingFreeLeadsId(null);
    if (res.ok) {
      setAgents((prev) => prev.map((a) => (a.id === agent.id ? { ...a, onFreeLeads: !a.onFreeLeads } : a)));
    }
  }

  async function saveCompLevel(agentId: string) {
    const compLevel = compLevelDrafts[agentId]?.trim() ?? "";
    const res = await fetch(`/api/admin/agents/${agentId}`, {
      method: "PATCH",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({ compLevel: compLevel === "" ? null : compLevel }),
    });
    if (res.ok) {
      const data = await res.json();
      setAgents((prev) => prev.map((a) => (a.id === agentId ? { ...a, compLevel: data.agent.compLevel } : a)));
    }
  }

  async function deleteAgent(agent: Agent) {
    if (!window.confirm(`Permanently delete ${agent.name}? This can't be undone.`)) return;

    setDeletingId(agent.id);
    setDeleteError(null);
    const res = await fetch(`/api/admin/agents/${agent.id}`, { method: "DELETE" });
    const data = await res.json();
    setDeletingId(null);
    if (res.ok) {
      setAgents((prev) => prev.filter((a) => a.id !== agent.id));
    } else {
      setDeleteError({ id: agent.id, text: data.error ?? "Failed to delete agent" });
    }
  }

  // Active agents first, then Invited (pending), then Inactive last —
  // matches the Status column (agentStatusRank) rather than the raw
  // `active` flag alone, which stays true for not-yet-accepted invites and
  // would otherwise interleave them with genuinely active agents.
  // Recomputed from state so toggling Activate/Deactivate re-sorts the
  // list immediately instead of waiting for a refresh.
  const sortedAgents = useMemo(
    () =>
      [...agents].sort((a, b) => {
        const diff = agentStatusRank(a) - agentStatusRank(b);
        return diff !== 0 ? diff : a.name.localeCompare(b.name);
      }),
    [agents],
  );

  return (
    <div className="space-y-6">
      <Card>
        <CardHeader>
          <CardTitle>All Agents</CardTitle>
          <Button onClick={() => setShowForm((s) => !s)}>{showForm ? "Cancel" : "Add Agent"}</Button>
        </CardHeader>

        {showForm && (
          <div className="mb-6 space-y-3 rounded-[10px] border-copper-dim-gradient bg-surface2 p-4">
            <div className="grid grid-cols-2 gap-3">
              <Input
                placeholder="Name"
                value={form.name}
                onChange={(e) => setForm({ ...form, name: e.target.value })}
              />
              <Input
                placeholder="Email"
                type="email"
                value={form.email}
                onChange={(e) => setForm({ ...form, email: e.target.value })}
              />
            </div>
            <p className="text-xs text-muted">
              An invite email will be sent to this address so the agent can set their own password.
            </p>
            <div>
              <label className="font-condensed mb-1 block text-[11px] font-bold tracking-[0.12em] text-muted uppercase">
                Licensed States
              </label>
              <StateMultiSelect
                value={form.licensedStates}
                onChange={(states) => setForm({ ...form, licensedStates: states })}
              />
            </div>
            {error && <p className="text-sm text-red-light">{error}</p>}
            <Button onClick={createAgent} disabled={loading}>
              {loading ? "Sending invite..." : "Create Agent & Send Invite"}
            </Button>
          </div>
        )}

        <div className="overflow-x-auto">
          <table className="w-full text-left text-sm">
            <thead>
              <tr className="font-condensed border-b border-border text-[11px] font-bold tracking-[0.1em] text-muted uppercase">
                <th className="py-2 pr-4">Name</th>
                <th className="py-2 pr-4">Email</th>
                <th className="py-2 pr-4">Licensed States</th>
                <th className="py-2 pr-4">Comp Level</th>
                <th className="py-2 pr-4">Assigned Leads</th>
                <th className="py-2 pr-4">Vault Access</th>
                <th className="py-2 pr-4">Agency Dashboard</th>
                <th className="py-2 pr-4">Recruiting Radar</th>
                <th className="py-2 pr-4">On Free Leads</th>
                <th className="py-2 pr-4">Status</th>
                <th className="py-2 pr-4"></th>
              </tr>
            </thead>
            <tbody>
              {sortedAgents.map((agent) => (
                <tr key={agent.id} className="border-b border-border/60 align-top hover:bg-surface2">
                  <td className="py-2 pr-4 text-white">{agent.name}</td>
                  <td className="py-2 pr-4 text-muted">{agent.email}</td>
                  <td className="py-2 pr-4">
                    {editingId === agent.id ? (
                      <div className="w-80 space-y-2">
                        <StateMultiSelect value={editStates} onChange={setEditStates} />
                        <div className="flex gap-2">
                          <Button variant="secondary" onClick={() => saveLicensedStates(agent.id)}>
                            Save
                          </Button>
                          <Button variant="ghost" onClick={() => setEditingId(null)}>
                            Cancel
                          </Button>
                        </div>
                      </div>
                    ) : (
                      <button
                        className="text-teal-light hover:underline"
                        onClick={() => {
                          setEditingId(agent.id);
                          setEditStates(agent.licensedStates);
                        }}
                      >
                        {agent.licensedStates.length > 0 ? agent.licensedStates.join(", ") : "Set states"}
                      </button>
                    )}
                  </td>
                  <td className="py-2 pr-4">
                    <input
                      type="text"
                      placeholder="e.g. 115"
                      className="w-20 rounded-md border border-border bg-surface px-2 py-1 text-sm text-white placeholder:text-muted focus:border-copper-gradient focus:outline-none"
                      value={compLevelDrafts[agent.id] ?? agent.compLevel ?? ""}
                      onChange={(e) => setCompLevelDrafts((prev) => ({ ...prev, [agent.id]: e.target.value }))}
                      onBlur={() => saveCompLevel(agent.id)}
                    />
                  </td>
                  <td className="py-2 pr-4 text-white">{agent.leadCount.toLocaleString()}</td>
                  {(() => {
                    const vault = vaultAccessStatus(agent);
                    return <td className={cn("py-2 pr-4", statusTextClass(vault.on))}>{vault.label}</td>;
                  })()}
                  <td className={cn("py-2 pr-4", statusTextClass(agent.agencyDashboardEnabled))}>
                    {agent.agencyDashboardEnabled ? "On" : "Off"}
                  </td>
                  <td className={cn("py-2 pr-4", statusTextClass(agent.recruitingRadarEnabled))}>
                    {agent.recruitingRadarEnabled ? "On" : "Off"}
                  </td>
                  <td className={cn("py-2 pr-4", statusTextClass(agent.onFreeLeads))} title="Gates the 3-month hold on Promotion Threshold alerts">
                    {agent.onFreeLeads ? "Yes" : "No"}
                  </td>
                  <td className="py-2 pr-4">
                    {!agent.inviteAccepted ? (
                      <span className="metal-copper-text">Invited (pending)</span>
                    ) : (
                      <span className={statusTextClass(agent.active)}>{agent.active ? "Active" : "Inactive"}</span>
                    )}
                  </td>
                  <td className="py-2 pr-4">
                    <div className="flex flex-col items-start gap-1">
                      <div className="flex gap-2">
                        {!agent.inviteAccepted && (
                          <Button
                            variant="secondary"
                            onClick={() => resendInvite(agent)}
                            disabled={resendingId === agent.id}
                          >
                            {resendingId === agent.id ? "Sending..." : "Resend Invite"}
                          </Button>
                        )}
                        {agent.id !== currentUserId && (
                          <Button
                            variant="ghost"
                            className={statusButtonClass(agent.active)}
                            onClick={() => toggleActive(agent)}
                          >
                            {agent.active ? "Deactivate" : "Activate"}
                          </Button>
                        )}
                        <Button
                          variant="ghost"
                          className={statusButtonClass(agent.vaultEnabled)}
                          onClick={() => toggleVaultEnabled(agent)}
                          disabled={togglingId === agent.id}
                        >
                          {agent.vaultEnabled ? "Turn Off Vault" : "Turn On Vault"}
                        </Button>
                        <Button
                          variant="ghost"
                          onClick={() => restartVaultAccess(agent)}
                          disabled={restartingVaultId === agent.id}
                        >
                          {restartingVaultId === agent.id ? "Restarting..." : "Restart Vault Access"}
                        </Button>
                        <Button
                          variant="ghost"
                          className={statusButtonClass(agent.agencyDashboardEnabled)}
                          onClick={() => toggleAgencyDashboardEnabled(agent)}
                          disabled={togglingAgencyId === agent.id}
                        >
                          {agent.agencyDashboardEnabled ? "Turn Off Agency" : "Turn On Agency"}
                        </Button>
                        <Button
                          variant="ghost"
                          className={statusButtonClass(agent.recruitingRadarEnabled)}
                          onClick={() => toggleRecruitingRadarEnabled(agent)}
                          disabled={togglingRecruitingId === agent.id}
                        >
                          {agent.recruitingRadarEnabled ? "Turn Off Recruiting Radar" : "Turn On Recruiting Radar"}
                        </Button>
                        <Button
                          variant="ghost"
                          className={statusButtonClass(agent.onFreeLeads)}
                          onClick={() => toggleOnFreeLeads(agent)}
                          disabled={togglingFreeLeadsId === agent.id}
                          title="Gates the 3-month hold on Promotion Threshold alerts"
                        >
                          {agent.onFreeLeads ? "Mark Not On Free Leads" : "Mark On Free Leads"}
                        </Button>
                        {!agent.active && agent.id !== currentUserId && (
                          <Button
                            variant="danger"
                            onClick={() => deleteAgent(agent)}
                            disabled={deletingId === agent.id}
                          >
                            {deletingId === agent.id ? "Deleting..." : "Delete"}
                          </Button>
                        )}
                      </div>
                      {resendMessage?.id === agent.id && (
                        <span className="text-xs text-teal-light">{resendMessage.text}</span>
                      )}
                      {deleteError?.id === agent.id && (
                        <span className="text-xs text-red-light">{deleteError.text}</span>
                      )}
                    </div>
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
