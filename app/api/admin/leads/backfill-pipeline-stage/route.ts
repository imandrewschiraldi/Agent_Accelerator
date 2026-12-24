import { NextResponse } from "next/server";
import { requireAdmin } from "@/lib/apiAuth";
import { db } from "@/lib/db";
import { stageIdForSystemKey } from "@/lib/pipelineSync";

// One-time (but safe to re-run) backfill for leads created before CSV
// import started setting pipelineStageId (see lib/csv.ts) — those rows
// are still counted everywhere that queries Lead directly, but never show
// up on any Kanban board, whose columns only ever group by this field (see
// BookOfBusinessPanel.tsx's grouping). Only ever touches rows where
// pipelineStageId is still null, so clicking it again just picks up
// anything new that still somehow lands without one.
export const maxDuration = 300;

export async function POST() {
  const guard = await requireAdmin();
  if ("error" in guard) return guard.error;

  const newLeadStageId = await stageIdForSystemKey("LEAD", "NEW");
  if (!newLeadStageId) {
    return NextResponse.json(
      { error: "No pipeline stage with systemKey \"NEW\" exists — run the stage seed first." },
      { status: 400 },
    );
  }

  const result = await db.lead.updateMany({
    where: { pipelineStageId: null },
    data: { pipelineStageId: newLeadStageId },
  });

  return NextResponse.json({ updated: result.count });
}
