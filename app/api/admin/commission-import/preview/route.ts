import { NextRequest, NextResponse } from "next/server";
import { requireAdmin } from "@/lib/apiAuth";
import { parseCommissionCsv, previewCommissionImport } from "@/lib/commissionImport";

export const maxDuration = 120;

export async function POST(req: NextRequest) {
  const guard = await requireAdmin();
  if ("error" in guard) return guard.error;

  const formData = await req.formData();
  const file = formData.get("file");
  if (!(file instanceof File)) {
    return NextResponse.json({ error: "No file uploaded" }, { status: 400 });
  }

  const policyNumberField = formData.get("policyNumberField");
  const statusField = formData.get("statusField");
  const issuedDateFieldRaw = formData.get("issuedDateField");
  if (typeof policyNumberField !== "string" || !policyNumberField) {
    return NextResponse.json({ error: "Policy number column is required" }, { status: 400 });
  }
  if (typeof statusField !== "string" || !statusField) {
    return NextResponse.json({ error: "Status column is required" }, { status: 400 });
  }

  const content = await file.text();
  const { rows, errors } = parseCommissionCsv(content, {
    policyNumberField,
    statusField,
    issuedDateField: typeof issuedDateFieldRaw === "string" && issuedDateFieldRaw ? issuedDateFieldRaw : undefined,
  });

  const preview = await previewCommissionImport(rows);
  const statuses = [...new Set(rows.map((r) => r.rawStatus))].sort();

  return NextResponse.json({
    rows: preview,
    statuses,
    parseErrors: errors,
    matchedCount: preview.filter((r) => r.matched).length,
    unmatchedCount: preview.filter((r) => !r.matched).length,
  });
}
