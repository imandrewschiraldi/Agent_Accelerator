import { NextResponse } from "next/server";
import { requireAnyRole } from "@/lib/apiAuth";
import { db } from "@/lib/db";

export async function GET(req: Request, { params }: { params: Promise<{ contactId: string }> }) {
  const auth = await requireAnyRole();
  if ("error" in auth) return auth.error;
  const { contactId } = await params;

  const contact = await db.contact.findFirst({
    where: { id: contactId, agentId: auth.session.user.id },
    include: {
      phones: { orderBy: { priority: "asc" } },
      communications: { orderBy: { createdAt: "asc" } },
      calendarEvents: { orderBy: { startAt: "asc" } },
    },
  });
  if (!contact) return NextResponse.json({ error: "Not found" }, { status: 404 });
  return NextResponse.json({ contact });
}
