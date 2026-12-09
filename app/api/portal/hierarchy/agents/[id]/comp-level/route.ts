import { NextRequest, NextResponse } from "next/server";
import { requireAdminOrManager } from "@/lib/apiAuth";
import { db } from "@/lib/db";
import { canAccessHierarchyAgent } from "@/lib/hierarchyAccess";
import { logCommissionLevelChange } from "@/lib/commissionLevelHistory";
import { notifyAllAdmins } from "@/lib/adminNotify";

/** Edits one agent's commission level from the Hierarchy drill-down —
 *  admin can edit anyone, a manager only their own direct reports. An
 *  admin's edit applies immediately (logged via logCommissionLevelChange,
 *  the same audit trail the admin Agents page's own compLevel edit writes
 *  to). A manager's edit never touches compLevel directly — it creates a
 *  PendingCompChangeRequest and notifies every admin, who approves or
 *  declines it from there. */
export async function PATCH(req: NextRequest, { params }: { params: Promise<{ id: string }> }) {
  const guard = await requireAdminOrManager();
  if ("error" in guard) return guard.error;
  const { id } = await params;

  const allowed = await canAccessHierarchyAgent(guard.session.user.id, guard.session.user.role, id);
  if (!allowed) return NextResponse.json({ error: "Forbidden" }, { status: 403 });

  const body = await req.json().catch(() => null);
  if (!body || (typeof body.compLevel !== "string" && body.compLevel !== null)) {
    return NextResponse.json({ error: "compLevel is required" }, { status: 400 });
  }
  const compLevel = typeof body.compLevel === "string" ? body.compLevel.trim() || null : null;

  const existing = await db.user.findUnique({ where: { id }, select: { compLevel: true, name: true } });
  if (!existing) return NextResponse.json({ error: "Agent not found" }, { status: 404 });

  if (guard.session.user.role === "ADMIN") {
    const agent = await db.user.update({ where: { id }, data: { compLevel }, select: { id: true, compLevel: true } });
    await logCommissionLevelChange(id, existing.compLevel, compLevel, guard.session.user.id);
    return NextResponse.json({ agent, pending: false });
  }

  // Manager: queue for admin approval instead of applying it.
  const requester = await db.user.findUnique({ where: { id: guard.session.user.id }, select: { name: true } });
  const request = await db.pendingCompChangeRequest.create({
    data: {
      userId: id,
      fromCompLevel: existing.compLevel,
      toCompLevel: compLevel,
      requestedById: guard.session.user.id,
    },
  });

  await notifyAllAdmins(
    "COMP_CHANGE_REQUESTED",
    {
      requestId: request.id,
      agentName: existing.name,
      requesterName: requester?.name ?? "A manager",
      fromCompLevel: existing.compLevel,
      toCompLevel: compLevel,
    },
    {
      title: "Commission Change Request",
      body: `${requester?.name ?? "A manager"} wants to change ${existing.name}'s comp level from ${existing.compLevel ?? "(none)"} to ${compLevel ?? "(none)"}.`,
      url: "/hierarchy",
    },
  );

  return NextResponse.json({ pending: true, request });
}
