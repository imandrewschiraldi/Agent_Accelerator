import { NextRequest, NextResponse } from "next/server";
import { requireAdminOrManager } from "@/lib/apiAuth";
import { db } from "@/lib/db";
import { canAccessHierarchyAgent } from "@/lib/hierarchyAccess";

/** Toggles whether an agent is on the agency's free Vault-assigned leads
 *  (gates the 3-month hold on Promotion Threshold alerts — see User.onFreeLeads'
 *  own schema doc comment) from the Hierarchy drill-down — same access rule
 *  as the comp-level edit next to it. */
export async function PATCH(req: NextRequest, { params }: { params: Promise<{ id: string }> }) {
  const guard = await requireAdminOrManager();
  if ("error" in guard) return guard.error;
  const { id } = await params;

  const allowed = await canAccessHierarchyAgent(guard.session.user.id, guard.session.user.role, id);
  if (!allowed) return NextResponse.json({ error: "Forbidden" }, { status: 403 });

  const body = await req.json().catch(() => null);
  if (typeof body?.onFreeLeads !== "boolean") {
    return NextResponse.json({ error: "onFreeLeads must be a boolean" }, { status: 400 });
  }

  const agent = await db.user.update({
    where: { id },
    data: { onFreeLeads: body.onFreeLeads },
    select: { id: true, onFreeLeads: true },
  });

  return NextResponse.json({ agent });
}
