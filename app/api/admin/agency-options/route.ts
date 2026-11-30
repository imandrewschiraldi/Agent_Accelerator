import { NextRequest, NextResponse } from "next/server";
import { requireAdmin } from "@/lib/apiAuth";
import { db } from "@/lib/db";
import { AGENCY_OPTION_KINDS, MAX_LABEL_LENGTH, slugify } from "@/lib/agencyOptions";
import type { AgencyOptionKind } from "@prisma/client";

// Admin management screen's own list — every option for one kind,
// including every agent's personal ones (so the admin can review and
// promote any of them to global), unlike GET /api/portal/agency-options
// which only shows a non-admin their own.
export async function GET(req: NextRequest) {
  const guard = await requireAdmin();
  if ("error" in guard) return guard.error;

  const { searchParams } = new URL(req.url);
  const kind = searchParams.get("kind") as AgencyOptionKind | null;
  if (!kind || !AGENCY_OPTION_KINDS.includes(kind)) {
    return NextResponse.json({ error: "A valid kind is required." }, { status: 400 });
  }

  const options = await db.agencyOption.findMany({
    where: { kind },
    include: { owner: { select: { name: true, email: true } } },
    orderBy: [{ isGlobal: "desc" }, { order: "asc" }, { label: "asc" }],
  });

  return NextResponse.json({ options });
}

export async function POST(req: NextRequest) {
  const guard = await requireAdmin();
  if ("error" in guard) return guard.error;

  const body = await req.json().catch(() => null);
  const kind = body?.kind as AgencyOptionKind | undefined;
  const label = typeof body?.label === "string" ? body.label.trim().slice(0, MAX_LABEL_LENGTH) : "";
  const category = typeof body?.category === "string" ? body.category.trim() || null : null;
  const colorToken = typeof body?.colorToken === "string" ? body.colorToken.trim() || null : null;

  if (!kind || !AGENCY_OPTION_KINDS.includes(kind)) {
    return NextResponse.json({ error: "A valid kind is required." }, { status: 400 });
  }
  if (!label) {
    return NextResponse.json({ error: "A label is required." }, { status: 400 });
  }

  const key = slugify(label);
  const existing = await db.agencyOption.findFirst({ where: { kind, key, isGlobal: true } });
  if (existing) {
    return NextResponse.json({ error: "A global option with this name already exists." }, { status: 409 });
  }

  const last = await db.agencyOption.findFirst({
    where: { kind, isGlobal: true },
    orderBy: { order: "desc" },
    select: { order: true },
  });

  const option = await db.agencyOption.create({
    data: {
      kind,
      label,
      key,
      category: kind === "TAG" ? category : null,
      colorToken: kind === "TAG" ? colorToken : null,
      ownerId: guard.session.user.id,
      isGlobal: true,
      order: (last?.order ?? -1) + 1,
    },
  });

  return NextResponse.json({ option }, { status: 201 });
}

// Persists a drag-and-drop reorder of one kind's global options — mirrors
// /api/admin/custom-fields' own PATCH shape.
export async function PATCH(req: NextRequest) {
  const guard = await requireAdmin();
  if ("error" in guard) return guard.error;

  const body = await req.json().catch(() => null);
  const kind = body?.kind as AgencyOptionKind | undefined;
  const ids = Array.isArray(body?.reorder)
    ? body.reorder.filter((id: unknown): id is string => typeof id === "string")
    : null;

  if (!kind || !AGENCY_OPTION_KINDS.includes(kind)) {
    return NextResponse.json({ error: "A valid kind is required." }, { status: 400 });
  }
  if (!ids) {
    return NextResponse.json({ error: "reorder must be an array of ids." }, { status: 400 });
  }

  await db.$transaction(
    ids.map((id: string, index: number) => db.agencyOption.update({ where: { id }, data: { order: index } })),
  );
  return NextResponse.json({ ok: true });
}
