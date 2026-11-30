import { NextRequest, NextResponse } from "next/server";
import { requireAdmin } from "@/lib/apiAuth";
import { db } from "@/lib/db";

const MAX_NAME = 60;
const MAX_OPTIONS = 50;

// Renaming or editing a SELECT field's options is allowed at any time — the
// field's type itself is never changeable here (switching e.g. TEXT to
// NUMBER would leave every existing CustomFieldValue's stored text
// meaningless for the new type), only delete-and-recreate covers that.
export async function PATCH(
  req: NextRequest,
  { params }: { params: Promise<{ id: string }> },
) {
  const guard = await requireAdmin();
  if ("error" in guard) return guard.error;

  const { id } = await params;
  const existing = await db.customFieldDefinition.findUnique({ where: { id } });
  if (!existing) {
    return NextResponse.json({ error: "Field not found" }, { status: 404 });
  }

  const body = await req.json().catch(() => null);
  const data: { name?: string; options?: string[] } = {};

  if (typeof body?.name === "string") {
    const name = body.name.trim().slice(0, MAX_NAME);
    if (!name) {
      return NextResponse.json({ error: "Name is required." }, { status: 400 });
    }
    data.name = name;
  }
  if (Array.isArray(body?.options)) {
    const options = body.options
      .filter((o: unknown): o is string => typeof o === "string" && o.trim().length > 0)
      .map((o: string) => o.trim())
      .slice(0, MAX_OPTIONS);
    if (existing.type === "SELECT" && options.length === 0) {
      return NextResponse.json(
        { error: "A dropdown field needs at least one option." },
        { status: 400 },
      );
    }
    data.options = options;
  }

  const field = await db.customFieldDefinition.update({ where: { id }, data });
  return NextResponse.json({ field });
}

export async function DELETE(
  _req: NextRequest,
  { params }: { params: Promise<{ id: string }> },
) {
  const guard = await requireAdmin();
  if ("error" in guard) return guard.error;

  const { id } = await params;
  const existing = await db.customFieldDefinition.findUnique({ where: { id } });
  if (!existing) {
    return NextResponse.json({ error: "Field not found" }, { status: 404 });
  }

  await db.customFieldDefinition.delete({ where: { id } });
  return NextResponse.json({ ok: true });
}
