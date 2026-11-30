import { NextRequest, NextResponse } from "next/server";
import { requireAnyRole } from "@/lib/apiAuth";
import { db } from "@/lib/db";
import { PipelinePhase } from "@prisma/client";

const PHASES: PipelinePhase[] = ["LEAD", "CLIENT"];

/** Read-only list of admin-defined custom field definitions for a phase —
 *  unlike /api/admin/custom-fields (admin-only, read+write), this just lets
 *  any signed-in agent see what fields exist, e.g. to populate the Contacts
 *  table's column picker with one toggleable column per LEAD-phase field. */
export async function GET(req: NextRequest) {
  const guard = await requireAnyRole();
  if ("error" in guard) return guard.error;

  const { searchParams } = new URL(req.url);
  const phase = searchParams.get("phase") as PipelinePhase | null;

  const fields = await db.customFieldDefinition.findMany({
    where: phase && PHASES.includes(phase) ? { phase } : {},
    orderBy: [{ phase: "asc" }, { order: "asc" }],
    select: { id: true, name: true, type: true, options: true },
  });

  return NextResponse.json({ fields });
}
