import { NextRequest, NextResponse } from "next/server";
import { requireAdmin } from "@/lib/apiAuth";
import { db } from "@/lib/db";

const MAX_NAME = 60;

export async function GET() {
  const guard = await requireAdmin();
  if ("error" in guard) return guard.error;

  const links = await db.quickLink.findMany({ orderBy: { order: "asc" } });
  return NextResponse.json({ links });
}

export async function POST(req: NextRequest) {
  const guard = await requireAdmin();
  if ("error" in guard) return guard.error;

  const body = await req.json().catch(() => null);
  const name = typeof body?.name === "string" ? body.name.trim().slice(0, MAX_NAME) : "";
  const url = typeof body?.url === "string" ? body.url.trim() : "";
  const logoUrl = typeof body?.logoUrl === "string" ? body.logoUrl.trim() : "";

  if (!name) return NextResponse.json({ error: "Name is required." }, { status: 400 });
  if (!url) return NextResponse.json({ error: "A URL is required." }, { status: 400 });

  const last = await db.quickLink.findFirst({ orderBy: { order: "desc" }, select: { order: true } });

  const link = await db.quickLink.create({
    data: {
      name,
      url,
      logoUrl: logoUrl || null,
      order: (last?.order ?? -1) + 1,
    },
  });

  return NextResponse.json({ link });
}

export async function PATCH(req: NextRequest) {
  const guard = await requireAdmin();
  if ("error" in guard) return guard.error;

  const body = await req.json().catch(() => null);
  const ids = Array.isArray(body?.reorder)
    ? body.reorder.filter((id: unknown): id is string => typeof id === "string")
    : null;
  if (!ids) {
    return NextResponse.json({ error: "reorder must be an array of ids." }, { status: 400 });
  }

  await db.$transaction(ids.map((id: string, index: number) => db.quickLink.update({ where: { id }, data: { order: index } })));
  return NextResponse.json({ ok: true });
}
