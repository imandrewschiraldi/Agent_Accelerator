import { NextRequest, NextResponse } from "next/server";
import { requireAdmin } from "@/lib/apiAuth";
import { db } from "@/lib/db";
import { sendPushToUser } from "@/lib/push";

/** Declining a pending comp change never touches User.compLevel — just
 *  marks the request DECLINED and tells the requesting manager why it
 *  didn't go through. */
export async function POST(req: NextRequest, { params }: { params: Promise<{ id: string }> }) {
  const guard = await requireAdmin();
  if ("error" in guard) return guard.error;
  const { id } = await params;

  const request = await db.pendingCompChangeRequest.findUnique({
    where: { id },
    include: { user: { select: { name: true } } },
  });
  if (!request) return NextResponse.json({ error: "Request not found" }, { status: 404 });
  if (request.status !== "PENDING") {
    return NextResponse.json({ error: "This request has already been decided." }, { status: 400 });
  }

  const updated = await db.pendingCompChangeRequest.update({
    where: { id },
    data: { status: "DECLINED", decidedById: guard.session.user.id, decidedAt: new Date() },
  });

  await db.notification.create({
    data: {
      userId: request.requestedById,
      type: "COMP_CHANGE_DECIDED",
      payload: { approved: false, agentName: request.user.name, toCompLevel: request.toCompLevel },
    },
  });
  await sendPushToUser(request.requestedById, {
    title: "Commission Change Declined",
    body: `Your request to change ${request.user.name}'s comp level to ${request.toCompLevel ?? "(none)"} was declined.`,
    url: "/hierarchy",
  });

  return NextResponse.json({ request: updated });
}
