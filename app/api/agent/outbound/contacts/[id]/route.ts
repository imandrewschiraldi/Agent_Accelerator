import { NextRequest, NextResponse } from "next/server";
import { requireAnyRole } from "@/lib/apiAuth";
import { db } from "@/lib/db";

const EDITABLE_FIELDS = [
  "firstName",
  "lastName",
  "email",
  "state",
  "city",
  "zip",
  "address",
  "productInterest",
  "beneficiary",
  "leadSource",
] as const;

export async function GET(req: NextRequest, { params }: { params: Promise<{ id: string }> }) {
  const auth = await requireAnyRole();
  if ("error" in auth) return auth.error;
  const { id } = await params;

  const contact = await db.contact.findFirst({
    where: { id, agentId: auth.session.user.id },
    include: { phones: { orderBy: { priority: "asc" } }, list: { select: { name: true } } },
  });
  if (!contact) return NextResponse.json({ error: "Not found" }, { status: 404 });
  return NextResponse.json({ contact });
}

export async function PATCH(req: NextRequest, { params }: { params: Promise<{ id: string }> }) {
  const auth = await requireAnyRole();
  if ("error" in auth) return auth.error;
  const { id } = await params;

  const existing = await db.contact.findFirst({ where: { id, agentId: auth.session.user.id } });
  if (!existing) return NextResponse.json({ error: "Not found" }, { status: 404 });

  const body = await req.json().catch(() => null);
  if (!body || typeof body !== "object") {
    return NextResponse.json({ error: "Invalid body" }, { status: 400 });
  }
  const data: Record<string, unknown> = {};
  for (const field of EDITABLE_FIELDS) {
    if (field in body) data[field] = body[field];
  }

  const contact = await db.contact.update({ where: { id }, data });
  return NextResponse.json({ contact });
}
