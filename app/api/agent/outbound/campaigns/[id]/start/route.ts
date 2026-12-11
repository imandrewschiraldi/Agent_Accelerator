import { NextRequest, NextResponse } from "next/server";
import { requireAnyRole } from "@/lib/apiAuth";
import { db } from "@/lib/db";
import { startListCampaign } from "@/lib/outbound/enrollment";

export async function POST(req: NextRequest, { params }: { params: Promise<{ id: string }> }) {
  const auth = await requireAnyRole();
  if ("error" in auth) return auth.error;
  const { id } = await params;
  const agentId = auth.session.user.id;

  const campaign = await db.campaign.findFirst({ where: { id, agentId } });
  if (!campaign) return NextResponse.json({ error: "Not found" }, { status: 404 });

  const body = await req.json().catch(() => ({}));
  const startsAt = body?.startsAt ? new Date(body.startsAt) : undefined;

  if (campaign.sourceType === "LIST") {
    const result = await startListCampaign(id, startsAt);
    return NextResponse.json(result);
  }

  // LIVE_SHEET: "Start" makes it the agent's one always-on main campaign —
  // unset whichever other LIVE_SHEET campaign held that before, in the
  // same transaction (see Campaign.isMain's own doc comment). startsAt is
  // only ever set the first time this fires (never edited again).
  await db.$transaction([
    db.campaign.updateMany({
      where: { agentId, sourceType: "LIVE_SHEET", isMain: true, id: { not: id } },
      data: { isMain: false },
    }),
    db.campaign.update({
      where: { id },
      data: { status: "RUNNING", isMain: true, startsAt: campaign.startsAt ?? new Date() },
    }),
  ]);
  return NextResponse.json({ ok: true });
}
