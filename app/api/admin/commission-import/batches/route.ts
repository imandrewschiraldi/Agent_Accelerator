import { NextResponse } from "next/server";
import { requireAdmin } from "@/lib/apiAuth";
import { db } from "@/lib/db";

/** Recent commission-import batches for the audit log on
 *  /admin/commission-import — lets an admin trace (or revert) any file
 *  they've applied, newest first. */
export async function GET() {
  const guard = await requireAdmin();
  if ("error" in guard) return guard.error;

  const batches = await db.commissionImportBatch.findMany({
    orderBy: { createdAt: "desc" },
    take: 50,
    select: {
      id: true,
      carrierName: true,
      presetName: true,
      filename: true,
      rowCount: true,
      matchedCount: true,
      unmappedCount: true,
      updatedCount: true,
      createdAt: true,
      importedBy: { select: { name: true } },
      revertedAt: true,
      revertedBy: { select: { name: true } },
    },
  });

  return NextResponse.json({ batches });
}
