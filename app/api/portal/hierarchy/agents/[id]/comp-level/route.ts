import { NextRequest, NextResponse } from "next/server";
import { requireAdminOrManager } from "@/lib/apiAuth";
import { db } from "@/lib/db";
import { canAccessHierarchyAgent } from "@/lib/hierarchyAccess";
import { logCommissionLevelChange } from "@/lib/commissionLevelHistory";

/** Edits one agent's commission level from the Hierarchy drill-down —
 *  admin can edit anyone, a manager only their own direct reports. Every
 *  change is logged via logCommissionLevelChange, the same audit trail
 *  the admin Agents page's own compLevel edit writes to. */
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

  const existing = await db.user.findUnique({ where: { id }, select: { compLevel: true } });
  if (!existing) return NextResponse.json({ error: "Agent not found" }, { status: 404 });

  const agent = await db.user.update({
    where: { id },
    data: { compLevel },
    select: { id: true, compLevel: true },
  });

  await logCommissionLevelChange(id, existing.compLevel, compLevel, guard.session.user.id);

  return NextResponse.json({ agent });
}
