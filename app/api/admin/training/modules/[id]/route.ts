import { NextRequest, NextResponse } from "next/server";
import { requireAdmin } from "@/lib/apiAuth";
import { db } from "@/lib/db";

export async function PATCH(
  req: NextRequest,
  { params }: { params: Promise<{ id: string }> },
) {
  const guard = await requireAdmin();
  if ("error" in guard) return guard.error;

  const { id } = await params;
  const body = await req.json();
  const { title, description, thumbnailUrl, isAnnuityReadinessModule } = body as {
    title?: string;
    description?: string;
    thumbnailUrl?: string;
    isAnnuityReadinessModule?: boolean;
  };

  // At most one module should carry this flag — picking a new one for a
  // module clears it off whichever module had it before, so there's never
  // ambiguity about which module's completion fires the Annuity Readiness
  // notification (lib/complianceCheck.ts).
  if (isAnnuityReadinessModule === true) {
    await db.trainingModule.updateMany({
      where: { isAnnuityReadinessModule: true, id: { not: id } },
      data: { isAnnuityReadinessModule: false },
    });
  }

  const module_ = await db.trainingModule.update({
    where: { id },
    data: {
      ...(title !== undefined ? { title } : {}),
      ...(description !== undefined ? { description } : {}),
      ...(thumbnailUrl !== undefined
        ? { thumbnailUrl: thumbnailUrl || null }
        : {}),
      ...(isAnnuityReadinessModule !== undefined ? { isAnnuityReadinessModule } : {}),
    },
  });

  return NextResponse.json({ module: module_ });
}

export async function DELETE(
  _req: NextRequest,
  { params }: { params: Promise<{ id: string }> },
) {
  const guard = await requireAdmin();
  if ("error" in guard) return guard.error;

  const { id } = await params;
  await db.trainingModule.delete({ where: { id } });

  return NextResponse.json({ ok: true });
}
