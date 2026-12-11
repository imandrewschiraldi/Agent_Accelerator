import { NextResponse } from "next/server";
import { requireAnyRole } from "@/lib/apiAuth";
import { db } from "@/lib/db";

export async function POST(req: Request, { params }: { params: Promise<{ id: string }> }) {
  const auth = await requireAnyRole();
  if ("error" in auth) return auth.error;
  const { id } = await params;

  const existing = await db.campaign.findFirst({ where: { id, agentId: auth.session.user.id } });
  if (!existing) return NextResponse.json({ error: "Not found" }, { status: 404 });

  const campaign = await db.campaign.update({ where: { id }, data: { status: "PAUSED" } });
  return NextResponse.json({ campaign });
}
