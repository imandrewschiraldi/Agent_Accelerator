import { NextRequest, NextResponse } from "next/server";
import { requireAnyRole } from "@/lib/apiAuth";
import { db } from "@/lib/db";
import { AGENCY_OPTION_KINDS, MAX_LABEL_LENGTH, slugify, visibilityWhere } from "@/lib/agencyOptions";
import type { AgencyOptionKind } from "@prisma/client";

// Every agent-facing picker (TagCombobox, the Lead Type / Lead Source
// pickers) reads from this one route — list every option visible to the
// signed-in user for one kind, and let them add their own personal one
// inline without needing an admin. See lib/agencyOptions.ts's own doc
// comments for the global/personal visibility rule this implements.
export async function GET(req: NextRequest) {
  const guard = await requireAnyRole();
  if ("error" in guard) return guard.error;

  const { searchParams } = new URL(req.url);
  const kind = searchParams.get("kind") as AgencyOptionKind | null;
  if (!kind || !AGENCY_OPTION_KINDS.includes(kind)) {
    return NextResponse.json({ error: "A valid kind is required." }, { status: 400 });
  }

  const isAdmin = guard.session.user.role === "ADMIN";
  const options = await db.agencyOption.findMany({
    where: visibilityWhere(kind, guard.session.user.id, isAdmin),
    orderBy: [{ isGlobal: "desc" }, { order: "asc" }, { label: "asc" }],
  });

  return NextResponse.json({ options });
}

export async function POST(req: NextRequest) {
  const guard = await requireAnyRole();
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
  const isAdmin = guard.session.user.role === "ADMIN";

  // Reuse an existing option this user can already see, rather than
  // creating a visible duplicate (same key, same kind).
  const existing = await db.agencyOption.findFirst({
    where: { ...visibilityWhere(kind, guard.session.user.id, isAdmin), key },
  });
  if (existing) return NextResponse.json({ option: existing });

  const option = await db.agencyOption.create({
    data: {
      kind,
      label,
      key,
      category: kind === "TAG" ? category : null,
      colorToken: kind === "TAG" ? colorToken : null,
      ownerId: guard.session.user.id,
      // An admin adding one here (e.g. from a picker's "+ Create" affordance,
      // not the dedicated admin management screen) means it for everyone;
      // an agent's own addition stays personal until an admin promotes it.
      isGlobal: isAdmin,
    },
  });

  return NextResponse.json({ option }, { status: 201 });
}
