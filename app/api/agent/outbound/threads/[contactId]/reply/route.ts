import { NextResponse } from "next/server";
import { requireAnyRole } from "@/lib/apiAuth";
import { db } from "@/lib/db";
import { queueManualReply } from "@/lib/outbound/queue";

export async function POST(req: Request, { params }: { params: Promise<{ contactId: string }> }) {
  const auth = await requireAnyRole();
  if ("error" in auth) return auth.error;
  const { contactId } = await params;

  const contact = await db.contact.findFirst({
    where: { id: contactId, agentId: auth.session.user.id },
    include: { phones: { orderBy: { priority: "asc" } } },
  });
  if (!contact) return NextResponse.json({ error: "Not found" }, { status: 404 });

  const body = await req.json().catch(() => null);
  const text = body?.body as string | undefined;
  if (!text?.trim()) return NextResponse.json({ error: "body is required" }, { status: 400 });

  const phone = contact.phones.find((p) => p.status === "ACTIVE");
  if (!phone) return NextResponse.json({ error: "This contact has no active phone to text" }, { status: 400 });

  await queueManualReply(contact.id, phone.id, text.trim());
  return NextResponse.json({ ok: true });
}
