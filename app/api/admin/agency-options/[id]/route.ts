import { NextRequest, NextResponse } from "next/server";
import { requireAdmin } from "@/lib/apiAuth";
import { db } from "@/lib/db";
import { MAX_LABEL_LENGTH, slugify } from "@/lib/agencyOptions";
import { isLeadType } from "@/lib/leadType";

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

  // A built-in's key is the raw LeadType enum value (not slugified) so
  // write paths can cheaply tell "this is one of the 7 built-ins" via
  // isLeadType(option.key) — see the seed route's own comment. Its label
  // is never read back for display either (every call site that shows a
  // built-in's name reads the static LEAD_TYPE_LABELS map directly, not
  // this row — see resolveLeadTypeLabel), so a label edit here would look
  // like it worked but silently not show up anywhere. Reject it outright
  // rather than ship a rename that only half-propagates.
  const isBuiltInLeadType = existing.kind === "LEAD_TYPE" && isLeadType(existing.key);
  if (isBuiltInLeadType && typeof body?.label === "string") {
    return NextResponse.json({ error: "Built-in lead types can't be renamed." }, { status: 400 });
  }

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
  // Deleting one of the 7 built-in product lines would pull it out of
  // every Lead Type picker while leads already on it keep working fine
  // (resolveLeadTypeLabel falls back to the enum label directly) — too
  // confusing a half-state to allow from this screen.
  if (existing.kind === "LEAD_TYPE" && isLeadType(existing.key)) {
    return NextResponse.json({ error: "Built-in lead types can't be deleted." }, { status: 400 });
  }

  await db.agencyOption.delete({ where: { id } });
  return NextResponse.json({ ok: true });
}
