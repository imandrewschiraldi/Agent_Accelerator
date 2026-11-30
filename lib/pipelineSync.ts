import { db } from "@/lib/db";
import type { PipelinePhase } from "@prisma/client";

/**
 * Looks up the PipelineStage row tied to a given legacy status value, so
 * routes that still accept/compute a LeadStatus or PolicyStatus (lead PATCH,
 * policy create/PATCH) can keep pipelineStageId in sync going forward,
 * without the admin seed route needing to be re-run for every new record.
 */
export async function stageIdForSystemKey(phase: PipelinePhase, systemKey: string) {
  const stage = await db.pipelineStage.findUnique({
    where: { phase_systemKey: { phase, systemKey } },
  });
  return stage?.id ?? null;
}

/**
 * The inverse: given a stage id a drag-and-drop move or manual pick targets,
 * returns its phase and systemKey (or null systemKey if it's a purely
 * organizational stage with no legacy equivalent, e.g. "Lapsed" / "Callback
 * Later"). Callers use the systemKey — when present — to run the exact same
 * status-change side effects (vault exit, contact log, issuedAt, status
 * history) that the legacy status-based update already applies, so a stage
 * change behaves identically no matter which field initiated it.
 */
export async function getStageTarget(stageId: string) {
  const stage = await db.pipelineStage.findUnique({
    where: { id: stageId },
    select: { phase: true, systemKey: true, isLostStage: true },
  });
  return stage ?? null;
}

/**
 * Writes one PipelineStageHistory row per record that's actually moving
 * (silently drops any whose fromStageId already equals toStageId) — the one
 * shared choke point every stage-change code path (single-lead PATCH,
 * single-policy PATCH, and both phases of the Book of Business board's bulk
 * "move to stage" action) calls through, so the Activity Timeline sees
 * every move regardless of which route drove it or whether the target
 * stage carries a systemKey. Stage names are looked up once for the whole
 * batch and snapshotted as plain text (see the model's own doc comment for
 * why), never a live join back to PipelineStage.
 */
export async function logStageChanges(
  toStageId: string,
  changedById: string | null,
  records: { leadId?: string; policyId?: string; fromStageId: string | null }[],
  // One reason applies to the whole batch — a bulk "move to stage" action
  // only ever prompts once for the records it's moving together, same as
  // GoHighLevel's own bulk-move-to-lost flow.
  lostReason?: string | null,
) {
  const moving = records.filter((r) => r.fromStageId !== toStageId);
  if (moving.length === 0) return;

  const fromIds = [...new Set(moving.map((r) => r.fromStageId).filter((id): id is string => !!id))];
  const stages = await db.pipelineStage.findMany({
    where: { id: { in: [toStageId, ...fromIds] } },
    select: { id: true, name: true },
  });
  const nameOf = (id: string | null) =>
    id ? (stages.find((s) => s.id === id)?.name ?? null) : null;
  const toStageName = nameOf(toStageId) ?? "Unknown Stage";

  await db.pipelineStageHistory.createMany({
    data: moving.map((r) => ({
      leadId: r.leadId ?? null,
      policyId: r.policyId ?? null,
      fromStageName: nameOf(r.fromStageId),
      toStageName,
      lostReason: lostReason?.trim() || null,
      changedById,
    })),
  });
}
