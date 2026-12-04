import { NextRequest, NextResponse } from "next/server";
import { requireAdmin } from "@/lib/apiAuth";
import { db } from "@/lib/db";

const MAX_NAME = 60;

export async function PATCH(req: NextRequest, { params }: { params: Promise<{ id: string }> }) {
  const guard = await requireAdmin();
  if ("error" in guard) return guard.error;

  const { id } = await params;
  const body = await req.json().catch(() => null);

  const data: { name?: string; url?: string; logoUrl?: string | null } = {};

  if (typeof body?.name === "string") {
    const name = body.name.trim().slice(0, MAX_NAME);
    if (!name) return NextResponse.json({ error: "Name is required." }, { status: 400 });
    data.name = name;
  }
  if (typeof body?.url === "string") {
    const url = body.url.trim();
    if (!url) return NextResponse.json({ error: "A URL is required." }, { status: 400 });
    data.url = url;
  }
  if (typeof body?.logoUrl === "string" || body?.logoUrl === null) {
    data.logoUrl = typeof body.logoUrl === "string" ? body.logoUrl.trim() || null : null;
  }

  const link = await db.quickLink.update({ where: { id }, data });
  return NextResponse.json({ link });
}

export async function DELETE(_req: NextRequest, { params }: { params: Promise<{ id: string }> }) {
  const guard = await requireAdmin();
  if ("error" in guard) return guard.error;

  const { id } = await params;
  await db.quickLink.delete({ where: { id } }).catch(() => null);
  return NextResponse.json({ ok: true });
}
