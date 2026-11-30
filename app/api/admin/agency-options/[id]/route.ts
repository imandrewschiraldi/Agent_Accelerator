import { NextRequest, NextResponse } from "next/server";
import { requireAdmin } from "@/lib/apiAuth";
import { db } from "@/lib/db";
import { MAX_LABEL_LENGTH, slugify } from "@/lib/agencyOptions";

// Edits a label/category/color, or promotes a personal option to global
// (body.isGlobal: true) — the one-click "make this everyone's" action the
// admin screen offers on any personal row it lists.
export async function PATCH(
  req: NextRequest,
  { params }: { params: Promise<{ id: string }> },
) {
  const guard = await requireAdmin();
  if ("error" in guard) return guard.error;

  const { id } = await params;
  const existing = await db.agencyOption.findUnique({ where: { id } });
  if (!existing) {
    return NextResponse.json({ error: "Option not found" }, { status: 404 });
  }

  const body = await req.json().catch(() => null);
  const data: { label?: string; key?: string; category?: string | null; colorToken?: string | null; isGlobal?: boolean } = {};

  if (typeof body?.label === "string") {
    const label = body.label.trim().slice(0, MAX_LABEL_LENGTH);
    if (!label) {
      return NextResponse.json({ error: "Label is required." }, { status: 400 });
    }
    data.label = label;
    data.key = slugify(label);
  }
  if (existing.kind === "TAG" && typeof body?.category === "string") {
    data.category = body.category.trim() || null;
  }
  if (existing.kind === "TAG" && typeof body?.colorToken === "string") {
    data.colorToken = body.colorToken.trim() || null;
  }
  if (typeof body?.isGlobal === "boolean") {
    data.isGlobal = body.isGlobal;
  }

  const option = await db.agencyOption.update({ where: { id }, data });
  return NextResponse.json({ option });
}

export async function DELETE(
  _req: NextRequest,
  { params }: { params: Promise<{ id: string }> },
) {
  const guard = await requireAdmin();
  if ("error" in guard) return guard.error;

  const { id } = await params;
  const existing = await db.agencyOption.findUnique({ where: { id } });
  if (!existing) {
    return NextResponse.json({ error: "Option not found" }, { status: 404 });
  }

  await db.agencyOption.delete({ where: { id } });
  return NextResponse.json({ ok: true });
}
