import { NextRequest, NextResponse } from "next/server";
import { requireAdmin } from "@/lib/apiAuth";
import { db } from "@/lib/db";
import { logCommissionLevelChange } from "@/lib/commissionLevelHistory";
import { sendPushToUser } from "@/lib/push";

/** Approving a pending comp change is what actually applies it — updates
 *  User.compLevel, writes the CommissionLevelChangeHistory audit row (same
 *  helper an admin's own direct edit uses), marks the request APPROVED,
 *  and tells the requesting manager it went through. */
export async function POST(_req: NextRequest, { params }: { params: Promise<{ id: string }> }) {
  const guard = await requireAdmin();
  if ("error" in guard) return guard.error;
  const { id } = await params;

  const request = await db.pendingCompChangeRequest.findUnique({
    where: { id },
    include: { user: { select: { id: true, name: true, compLevel: true } } },
  });
  if (!request) return NextResponse.json({ error: "Request not found" }, { status: 404 });
  if (request.status !== "PENDING") {
    return NextResponse.json({ error: "This request has already been decided." }, { status: 400 });
  }

  await db.user.update({ where: { id: request.userId }, data: { compLevel: request.toCompLevel } });
  await logCommissionLevelChange(request.userId, request.fromCompLevel, request.toCompLevel, guard.session.user.id);

  const updated = await db.pendingCompChangeRequest.update({
    where: { id },
    data: { status: "APPROVED", decidedById: guard.session.user.id, decidedAt: new Date() },
  });

  await db.notification.create({
    data: {
      userId: request.requestedById,
      type: "COMP_CHANGE_DECIDED",
      payload: {
        approved: true,
        agentName: request.user.name,
        toCompLevel: request.toCompLevel,
      },
    },
  });
  await sendPushToUser(request.requestedById, {
    title: "Commission Change Approved",
    body: `Your request to change ${request.user.name}'s comp level to ${request.toCompLevel ?? "(none)"} was approved.`,
    url: "/hierarchy",
  });

  return NextResponse.json({ request: updated });
}
