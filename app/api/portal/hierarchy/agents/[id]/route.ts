import { NextResponse } from "next/server";
import { requireAdminOrManager } from "@/lib/apiAuth";
import { db } from "@/lib/db";
import { canAccessHierarchyAgent } from "@/lib/hierarchyAccess";
import { getTeamKpiSummary } from "@/lib/kpiTrackerServer";

const RECENT_DEALS_LIMIT = 50;

/** The Hierarchy page's interactive drill-down: one agent's profile,
 *  editable commission level (+ its audit trail), a KPI Tracker snapshot,
 *  and their most recent deals — in place of the old flat reassign-only
 *  list. Admin can open anyone; a manager only their own direct reports. */
export async function GET(_req: Request, { params }: { params: Promise<{ id: string }> }) {
  const guard = await requireAdminOrManager();
  if ("error" in guard) return guard.error;
  const { id } = await params;

  const allowed = await canAccessHierarchyAgent(guard.session.user.id, guard.session.user.role, id);
  if (!allowed) return NextResponse.json({ error: "Forbidden" }, { status: 403 });

  const agent = await db.user.findUnique({
    where: { id, role: { in: ["AGENT", "MANAGER"] } },
    select: { id: true, name: true, email: true, role: true, compLevel: true, onFreeLeads: true },
  });
  if (!agent) return NextResponse.json({ error: "Agent not found" }, { status: 404 });

  const [kpiRows, deals, compLevelHistory] = await Promise.all([
    getTeamKpiSummary("monthly"),
    db.policy.findMany({
      where: { agentId: id },
      orderBy: { submittedAt: "desc" },
      take: RECENT_DEALS_LIMIT,
      select: {
        id: true,
        clientName: true,
        carrier: true,
        product: true,
        line: true,
        annualPremium: true,
        status: true,
        submittedAt: true,
        issuedAt: true,
        pipelineStage: { select: { name: true } },
      },
    }),
    db.commissionLevelChangeHistory.findMany({
      where: { userId: id },
      orderBy: { createdAt: "desc" },
      take: 20,
      select: {
        id: true,
        fromCompLevel: true,
        toCompLevel: true,
        createdAt: true,
        changedBy: { select: { name: true } },
      },
    }),
  ]);

  const kpi = kpiRows.find((r) => r.agentId === id) ?? null;

  return NextResponse.json({ agent, kpi, deals, compLevelHistory });
}
