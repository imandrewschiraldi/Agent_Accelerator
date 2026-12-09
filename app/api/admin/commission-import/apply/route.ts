import { NextRequest, NextResponse } from "next/server";
import { requireAdmin } from "@/lib/apiAuth";
import { applyCommissionImport, type ParsedCommissionRow } from "@/lib/commissionImport";

export const maxDuration = 120;

// Takes the rows the preview step already parsed (sent back as-is, so the
// file never needs re-uploading) plus the admin's confirmed status-value ->
// PipelineStage choices, and commits the move for every row that both
// matched a real policy and has a mapped target stage.
export async function POST(req: NextRequest) {
  const guard = await requireAdmin();
  if ("error" in guard) return guard.error;

  const body = await req.json().catch(() => null);
  const rows = Array.isArray(body?.rows) ? (body.rows as ParsedCommissionRow[]) : null;
  const statusValueMap =
    typeof body?.statusValueMap === "object" && body?.statusValueMap !== null
      ? (body.statusValueMap as Record<string, string>)
      : null;
  const carrierName = typeof body?.carrierName === "string" && body.carrierName.trim() ? body.carrierName.trim() : "Unknown Carrier";
  const filename = typeof body?.filename === "string" && body.filename ? body.filename : "unknown.csv";
  const presetName = typeof body?.presetName === "string" && body.presetName ? body.presetName : null;

  if (!rows || !statusValueMap) {
    return NextResponse.json({ error: "rows and statusValueMap are required" }, { status: 400 });
  }

  const result = await applyCommissionImport(rows, statusValueMap, guard.session.user.id, { carrierName, filename, presetName });
  return NextResponse.json(result);
}
