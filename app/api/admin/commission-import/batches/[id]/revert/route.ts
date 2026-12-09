import { NextResponse } from "next/server";
import { requireAdmin } from "@/lib/apiAuth";
import { revertCommissionImportBatch } from "@/lib/commissionImport";

export const maxDuration = 60;

/** Cleanly undoes one commission-import batch — see
 *  revertCommissionImportBatch for exactly what is and isn't restored. */
export async function POST(_req: Request, { params }: { params: Promise<{ id: string }> }) {
  const guard = await requireAdmin();
  if ("error" in guard) return guard.error;
  const { id } = await params;

  try {
    const result = await revertCommissionImportBatch(id, guard.session.user.id);
    return NextResponse.json(result);
  } catch (err) {
    return NextResponse.json({ error: err instanceof Error ? err.message : "Revert failed" }, { status: 400 });
  }
}
