import { NextRequest, NextResponse } from "next/server";
import { requireAnyRole } from "@/lib/apiAuth";
import { db } from "@/lib/db";

/** Removes one of the signed-in agent's own carrier writing numbers —
 *  scoped to userId in the where clause so one agent can never delete
 *  another's row by guessing its id. */
export async function DELETE(_req: NextRequest, { params }: { params: Promise<{ id: string }> }) {
  const guard = await requireAnyRole();
  if ("error" in guard) return guard.error;
  const { id } = await params;

  await db.agentCarrierWritingNumber.deleteMany({ where: { id, userId: guard.session.user.id } });
  return NextResponse.json({ ok: true });
}
