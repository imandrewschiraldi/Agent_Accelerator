import { NextRequest, NextResponse } from "next/server";
import { requireAdmin } from "@/lib/apiAuth";
import { db } from "@/lib/db";

export async function GET() {
  const guard = await requireAdmin();
  if ("error" in guard) return guard.error;

  const presets = await db.commissionImportPreset.findMany({
    orderBy: [{ carrierName: "asc" }, { name: "asc" }],
  });
  return NextResponse.json({ presets });
}

/** Saves a new named preset — the column mapping plus whatever
 *  status-value -> stage choices the admin made on this upload, so the
 *  next file from the same carrier skips both steps. */
export async function POST(req: NextRequest) {
  const guard = await requireAdmin();
  if ("error" in guard) return guard.error;

  const body = await req.json().catch(() => null);
  const name = typeof body?.name === "string" ? body.name.trim() : "";
  const carrierName = typeof body?.carrierName === "string" ? body.carrierName.trim() : "";
  const policyNumberField = typeof body?.policyNumberField === "string" ? body.policyNumberField : "";
  const statusField = typeof body?.statusField === "string" ? body.statusField : "";
  const issuedDateField = typeof body?.issuedDateField === "string" && body.issuedDateField ? body.issuedDateField : null;
  const statusValueMap = typeof body?.statusValueMap === "object" && body?.statusValueMap !== null ? body.statusValueMap : {};

  if (!name || !carrierName || !policyNumberField || !statusField) {
    return NextResponse.json({ error: "Name, carrier, policy number column, and status column are required" }, { status: 400 });
  }

  const preset = await db.commissionImportPreset.upsert({
    where: { name },
    create: {
      name,
      carrierName,
      policyNumberField,
      statusField,
      issuedDateField,
      statusValueMap,
      createdById: guard.session.user.id,
    },
    update: {
      carrierName,
      policyNumberField,
      statusField,
      issuedDateField,
      statusValueMap,
    },
  });

  return NextResponse.json({ preset });
}
