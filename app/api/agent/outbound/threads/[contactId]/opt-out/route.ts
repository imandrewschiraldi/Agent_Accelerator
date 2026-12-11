import { NextResponse } from "next/server";
import { requireAnyRole } from "@/lib/apiAuth";
import { db } from "@/lib/db";
import { handleOptOut } from "@/lib/outbound/handleOptOut";

export async function POST(req: Request, { params }: { params: Promise<{ contactId: string }> }) {
  const auth = await requireAnyRole();
  if ("error" in auth) return auth.error;
  const { contactId } = await params;

  const contact = await db.contact.findFirst({
    where: { id: contactId, agentId: auth.session.user.id },
    include: { phones: { orderBy: { priority: "asc" } } },
  });
  if (!contact) return NextResponse.json({ error: "Not found" }, { status: 404 });

  const phone = contact.phones.find((p) => p.status === "ACTIVE") ?? contact.phones[0];
  if (!phone) return NextResponse.json({ error: "This contact has no phone to opt out" }, { status: 400 });

  await handleOptOut(contact, phone.phoneE164, "Opted out from the Inbox");
  return NextResponse.json({ ok: true });
}
