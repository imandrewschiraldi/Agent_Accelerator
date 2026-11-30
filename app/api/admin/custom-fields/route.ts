import { NextRequest, NextResponse } from "next/server";
import { requireAdmin } from "@/lib/apiAuth";
import { db } from "@/lib/db";
import { CustomFieldType, PipelinePhase } from "@prisma/client";

const PHASES: PipelinePhase[] = ["LEAD", "CLIENT"];
const TYPES: CustomFieldType[] = ["TEXT", "NUMBER", "DATE", "CHECKBOX", "SELECT"];
const MAX_NAME = 60;
const MAX_OPTIONS = 50;

export async function GET(req: NextRequest) {
  const guard = await requireAdmin();
  if ("error" in guard) return guard.error;

  const { searchParams } = new URL(req.url);
  const phase = searchParams.get("phase") as PipelinePhase | null;

  const fields = await db.customFieldDefinition.findMany({
    where: phase && PHASES.includes(phase) ? { phase } : {},
    orderBy: [{ phase: "asc" }, { order: "asc" }],
  });

  return NextResponse.json({ fields });
}

export async function POST(req: NextRequest) {
  const guard = await requireAdmin();
  if ("error" in guard) return guard.error;

  const body = await req.json().catch(() => null);
  const phase = body?.phase as PipelinePhase | undefined;
  const name = typeof body?.name === "string" ? body.name.trim().slice(0, MAX_NAME) : "";
  const type = body?.type as CustomFieldType | undefined;
  const options = Array.isArray(body?.options)
    ? body.options
        .filter((o: unknown): o is string => typeof o === "string" && o.trim().length > 0)
        .map((o: string) => o.trim())
        .slice(0, MAX_OPTIONS)
    : [];

  if (!phase || !PHASES.includes(phase)) {
    return NextResponse.json({ error: "A valid phase is required." }, { status: 400 });
  }
  if (!name) {
    return NextResponse.json({ error: "Name is required." }, { status: 400 });
  }
  if (!type || !TYPES.includes(type)) {
    return NextResponse.json({ error: "A valid field type is required." }, { status: 400 });
  }
  if (type === "SELECT" && options.length === 0) {
    return NextResponse.json(
      { error: "A dropdown field needs at least one option." },
      { status: 400 },
    );
  }

  const existing = await db.customFieldDefinition.findUnique({
    where: { phase_name: { phase, name } },
  });
  if (existing) {
    return NextResponse.json(
      { error: "A field with this name already exists." },
      { status: 409 },
    );
  }

  const last = await db.customFieldDefinition.findFirst({
    where: { phase },
    orderBy: { order: "desc" },
    select: { order: true },
  });

  const field = await db.customFieldDefinition.create({
    data: {
      phase,
      name,
      type,
      options: type === "SELECT" ? options : [],
      order: (last?.order ?? -1) + 1,
    },
  });

  return NextResponse.json({ field });
}

// Persists a drag-and-drop reorder within one phase — mirrors
// /api/admin/pipeline/stages' own PATCH shape.
export async function PATCH(req: NextRequest) {
  const guard = await requireAdmin();
  if ("error" in guard) return guard.error;

  const body = await req.json().catch(() => null);
  const phase = body?.phase as PipelinePhase | undefined;
  const ids = Array.isArray(body?.reorder)
    ? body.reorder.filter((id: unknown): id is string => typeof id === "string")
    : null;

  if (!phase || !PHASES.includes(phase)) {
    return NextResponse.json({ error: "A valid phase is required." }, { status: 400 });
  }
  if (!ids) {
    return NextResponse.json({ error: "reorder must be an array of ids." }, { status: 400 });
  }

  await db.$transaction(
    ids.map((id: string, index: number) =>
      db.customFieldDefinition.update({ where: { id }, data: { order: index } }),
    ),
  );
  return NextResponse.json({ ok: true });
}
