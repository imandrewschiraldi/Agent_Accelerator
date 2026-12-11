import { NextResponse } from "next/server";
import { requireAnyRole } from "@/lib/apiAuth";
import { db } from "@/lib/db";
import { ContactSentiment } from "@prisma/client";

export async function POST(req: Request, { params }: { params: Promise<{ contactId: string }> }) {
  const auth = await requireAnyRole();
  if ("error" in auth) return auth.error;
  const { contactId } = await params;

  const existing = await db.contact.findFirst({ where: { id: contactId, agentId: auth.session.user.id } });
  if (!existing) return NextResponse.json({ error: "Not found" }, { status: 404 });

  const body = await req.json().catch(() => null);
  const data: { sentimentTag?: ContactSentiment; aiPaused?: boolean } = {};
  if (body?.sentimentTag && body.sentimentTag in ContactSentiment) {
    data.sentimentTag = body.sentimentTag as ContactSentiment;
  }
  if (typeof body?.aiPaused === "boolean") data.aiPaused = body.aiPaused;

  const contact = await db.contact.update({ where: { id: contactId }, data });
  return NextResponse.json({ contact });
}
