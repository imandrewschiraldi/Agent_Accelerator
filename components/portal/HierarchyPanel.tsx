"use client";

import { useEffect, useMemo, useState } from "react";
import { formatDistanceToNowStrict } from "date-fns";
import { Button } from "@/components/ui/Button";
import { Select } from "@/components/ui/Input";
import { Card, CardHeader, CardTitle } from "@/components/ui/Card";
import { HierarchyAgentDrilldown } from "@/components/portal/HierarchyAgentDrilldown";
import { Skeleton } from "@/components/ui/Skeleton";

type TreeNode = {
  id: string;
  name: string;
  email: string;
  role: "ADMIN" | "MANAGER" | "AGENT";
  managerId: string | null;
  compLevel: string | null;
  active: boolean;
  residentState: string | null;
  npn: string | null;
  phone: string | null;
  createdAt: string;
  metrics: { submittedAP: number; submittedCount: number; issuedAP: number; issuedCount: number };
};

/** "2 years"/"3 months" etc. — how long someone's been with the agency,
 *  shown inline on their Hierarchy row instead of only on their profile. */
function formatTenure(createdAt: string): string {
  return formatDistanceToNowStrict(new Date(createdAt));
}

type PendingCompRequest = {
  id: string;
  fromCompLevel: string | null;
  toCompLevel: string | null;
  createdAt: string;
  user: { id: string; name: string; email: string };
  requestedBy: { id: string; name: string };
};

function formatCurrency(value: number) {
  return value.toLocaleString("en-US", { style: "currency", currency: "USD", maximumFractionDigits: 0 });
}

/** One shared Hierarchy page for admin and manager alike: a full recursive
 *  org tree (admin sees everyone; a manager sees their entire downline,
 *  every level, not just direct reports), with each person's comp level
 *  and this month's submitted/issued production shown inline. Clicking
 *  "View Details" opens the same drill-down (comp-level editing + audit
 *  trail, KPI snapshot, deals) for whoever's row it is. Reassigning a
 *  manager or promoting/demoting stays admin-only — those change org
 *  structure, which a manager shouldn't be able to do to their own tree. */
export function HierarchyPanel() {
  const [nodes, setNodes] = useState<TreeNode[]>([]);
  const [viewerIsAdmin, setViewerIsAdmin] = useState(false);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);
  const [busyId, setBusyId] = useState<string | null>(null);
  const [drilldownId, setDrilldownId] = useState<string | null>(null);
  const [pendingRequests, setPendingRequests] = useState<PendingCompRequest[]>([]);
  const [decidingId, setDecidingId] = useState<string | null>(null);

  function load() {
    fetch("/api/portal/hierarchy/tree")
      .then((res) => res.json())
      .then((data) => {
        setNodes(data.nodes ?? []);
        setViewerIsAdmin(Boolean(data.viewerIsAdmin));
        setLoading(false);
        if (data.viewerIsAdmin) loadPendingRequests();
      });
  }

  function loadPendingRequests() {
    fetch("/api/admin/comp-change-requests")
      .then((res) => res.json())
      .then((data) => setPendingRequests(data.requests ?? []));
  }

  async function decideRequest(id: string, decision: "approve" | "decline") {
    setDecidingId(id);
    await fetch(`/api/admin/comp-change-requests/${id}/${decision}`, { method: "POST" });
    setDecidingId(null);
    loadPendingRequests();
    load();
  }

  useEffect(() => {
    load();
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
    setNodes((prev) => prev.map((n) => (n.id === id ? { ...n, ...data.user } : n)));
  }

  const { roots, childrenByParent, supervisors } = useMemo(() => {
    const fetchedIds = new Set(nodes.map((n) => n.id));
    const byParent = new Map<string, TreeNode[]>();
    const topLevel: TreeNode[] = [];
    for (const node of nodes) {
      if (node.managerId && fetchedIds.has(node.managerId)) {
        const siblings = byParent.get(node.managerId) ?? [];
        siblings.push(node);
        byParent.set(node.managerId, siblings);
      } else {
        // No visible parent in this set — either a true top-of-org node
        // (admin view) or a manager's own direct report (manager view,
        // where the manager's own record was never fetched, so their
        // direct reports naturally anchor the tree as its roots).
        topLevel.push(node);
      }
    }
    for (const siblings of byParent.values()) siblings.sort((a, b) => a.name.localeCompare(b.name));
    topLevel.sort((a, b) => a.name.localeCompare(b.name));
    return {
      roots: topLevel,
      childrenByParent: byParent,
      supervisors: nodes.filter((n) => n.role === "MANAGER" || n.role === "ADMIN"),
    };
  }, [nodes]);

  if (loading) {
    return <Skeleton rows={4} />;
  }

  function NodeRow({ node, depth }: { node: TreeNode; depth: number }) {
    const children = childrenByParent.get(node.id) ?? [];
    return (
      <div>
        <div
          className="flex flex-wrap items-center justify-between gap-4 border-b border-border/60 py-2"
          style={{ paddingLeft: depth * 24 }}
        >
          <div className="min-w-0">
            <p className="truncate text-sm text-white">
              {node.name}
              {node.role !== "AGENT" && <span className="text-muted"> ({node.role === "ADMIN" ? "Admin" : "Manager"})</span>}
              {!node.active && <span className="text-red-light"> (Inactive)</span>}
            </p>
            <p className="truncate text-xs text-muted">{node.email}</p>
          </div>
          <div className="flex shrink-0 flex-wrap items-center gap-6">
            <div className="text-sm">
              <p className="text-white">{node.compLevel ?? "—"}</p>
              <p className="text-[11px] text-muted uppercase">Comp Level</p>
            </div>
            <div className="text-sm">
              <p className="text-white">{node.residentState ?? "—"}</p>
              <p className="text-[11px] text-muted uppercase">State</p>
            </div>
            <div className="text-sm">
              <p className="text-white">{node.npn ?? "—"}</p>
              <p className="text-[11px] text-muted uppercase">NPN</p>
            </div>
            <div className="text-sm">
              <p className="text-white">{node.phone ?? "—"}</p>
              <p className="text-[11px] text-muted uppercase">Phone</p>
            </div>
            <div className="text-sm">
              <p className="text-white">{formatTenure(node.createdAt)}</p>
              <p className="text-[11px] text-muted uppercase">Tenure</p>
            </div>
            <div className="text-sm">
              <p className="text-white">
                {formatCurrency(node.metrics.submittedAP)}{" "}
                <span className="text-muted">({node.metrics.submittedCount})</span>
              </p>
              <p className="text-[11px] text-muted uppercase">Submitted</p>
            </div>
            <div className="text-sm">
              <p className="text-white">
                {formatCurrency(node.metrics.issuedAP)} <span className="text-muted">({node.metrics.issuedCount})</span>
              </p>
              <p className="text-[11px] text-muted uppercase">Issued</p>
            </div>
            {viewerIsAdmin && node.role !== "ADMIN" && (
              <>
                <Select
                  className="w-44 py-1 text-xs"
                  value={node.managerId ?? ""}
                  disabled={busyId === node.id}
                  onChange={(e) => patchUser(node.id, { managerId: e.target.value || null })}
                >
                  <option value="">— Unassigned —</option>
                  {supervisors
                    .filter((s) => s.id !== node.id)
                    .map((s) => (
                      <option key={s.id} value={s.id}>
                        {s.name}
                        {s.role === "ADMIN" ? " (Admin)" : ""}
                      </option>
                    ))}
                </Select>
                <Button
                  variant="ghost"
                  disabled={busyId === node.id}
                  onClick={() => patchUser(node.id, { role: node.role === "MANAGER" ? "AGENT" : "MANAGER" })}
                >
                  {node.role === "MANAGER" ? "Demote to Agent" : "Promote"}
                </Button>
              </>
            )}
            <Button variant="secondary" onClick={() => setDrilldownId(node.id)}>
              View Details
            </Button>
          </div>
        </div>
        {children.map((child) => (
          <NodeRow key={child.id} node={child} depth={depth + 1} />
        ))}
      </div>
    );
  }

  return (
    <div className="space-y-6">
      {error && <p className="text-sm text-red-light">{error}</p>}

      {viewerIsAdmin && pendingRequests.length > 0 && (
        <Card>
          <CardHeader>
            <CardTitle>Pending Commission Change Requests ({pendingRequests.length})</CardTitle>
          </CardHeader>
          <div className="divide-y divide-border">
            {pendingRequests.map((req) => (
              <div key={req.id} className="flex flex-wrap items-center justify-between gap-4 py-3">
                <div className="min-w-0">
                  <p className="text-sm text-white">
                    {req.requestedBy.name} wants to change <span className="font-semibold">{req.user.name}</span>&apos;s
                    comp level
                  </p>
                  <p className="text-xs text-muted">
                    {req.fromCompLevel ?? "(none)"} → {req.toCompLevel ?? "(none)"} ·{" "}
                    {new Date(req.createdAt).toLocaleDateString()}
                  </p>
                </div>
                <div className="flex shrink-0 gap-2">
                  <Button
                    variant="secondary"
                    disabled={decidingId === req.id}
                    onClick={() => decideRequest(req.id, "approve")}
                  >
                    Approve
                  </Button>
                  <Button variant="ghost" disabled={decidingId === req.id} onClick={() => decideRequest(req.id, "decline")}>
                    Decline
                  </Button>
                </div>
              </div>
            ))}
          </div>
        </Card>
      )}

      <Card>
        <CardHeader>
          <CardTitle>{viewerIsAdmin ? "Full Agency Hierarchy" : "Your Hierarchy"}</CardTitle>
        </CardHeader>
        {roots.length === 0 ? (
          <p className="text-sm text-muted">
            {viewerIsAdmin ? "No agents yet." : "No one reports to you yet."}
          </p>
        ) : (
          <div>
            {roots.map((root) => (
              <NodeRow key={root.id} node={root} depth={0} />
            ))}
          </div>
        )}
      </Card>

      {drilldownId && (
        <HierarchyAgentDrilldown
          agentId={drilldownId}
          onClose={() => {
            setDrilldownId(null);
            load();
          }}
        />
      )}
    </div>
  );
}
