import { db } from "@/lib/db";

// How long a Lead can sit in the same pipeline stage, untouched, before this
// automation nudges its agent — not admin-configurable (same convention as
// lib/vault.ts's own VAULT_REVERT_DAYS/VAULT_ACCESS_DAYS constants) rather
// than a settings UI for one threshold.
export const STALE_STAGE_DAYS = 7;

const MS_PER_DAY = 1000 * 60 * 60 * 24;

// Keeps each `leadId IN (...)` query's parameter list under the database's
// bound-parameter limit — the same P2029 this app has already hit at scale
// in /api/portal/pipeline-analytics and lib/nextBestAction.ts. Those are
// user-facing lists, so they cap-and-truncate; this cron job has to account
// for every lead's book regardless of size, so it chunks and merges instead.
const ID_CHUNK_SIZE = 2000;

function chunk<T>(items: T[], size: number): T[][] {
  const chunks: T[][] = [];
  for (let i = 0; i < items.length; i += size) chunks.push(items.slice(i, i + size));
  return chunks;
}

/** One of this app's 3 specific hardcoded automations (no generic workflow
 *  engine — see the gap-analysis this was scoped from): a Lead that's been
 *  sitting in the same stage for STALE_STAGE_DAYS+ with no move gets a
 *  follow-up task on its agent's own book, the way GoHighLevel's "stale
 *  opportunity" automations work.
 *
 *  Dedup is createdById === null — every agent-created task always sets
 *  createdById to the creating agent (see POST /api/agent/lead-tasks), so a
 *  null one is unambiguously this automation's own, already-open nudge for
 *  that lead. One per lead at a time: completing it lets the very next run
 *  create a fresh one if the lead is still stuck, but it's never duplicated
 *  while one's still open.
 *
 *  Skips: archived leads (already exited the active pipeline), leads with
 *  no assigned agent (the Vault — there's no one to notify), the Sold
 *  system stage, and any admin-marked Lost stage (see
 *  PipelineStage.isLostStage) — none of those are "stuck," they're done. */
export async function createStaleStageFollowupTasks(now: Date = new Date()) {
  const threshold = new Date(now.getTime() - STALE_STAGE_DAYS * MS_PER_DAY);

  const leads = await db.lead.findMany({
    where: { isArchived: false, assignedAgentId: { not: null } },
    select: {
      id: true,
      createdAt: true,
      assignedAgentId: true,
      pipelineStage: { select: { name: true, systemKey: true, isLostStage: true } },
    },
  });
  if (leads.length === 0) return { checked: 0, created: 0 };

  const leadIds = leads.map((l) => l.id);
  const idChunks = chunk(leadIds, ID_CHUNK_SIZE);
  const [lastMoveChunks, openAutoTaskChunks] = await Promise.all([
    Promise.all(
      idChunks.map((ids) =>
        db.pipelineStageHistory.findMany({
          where: { leadId: { in: ids } },
          orderBy: { createdAt: "desc" },
          select: { leadId: true, createdAt: true },
        }),
      ),
    ),
    Promise.all(
      idChunks.map((ids) =>
        db.leadTask.findMany({
          where: { leadId: { in: ids }, completed: false, createdById: null },
          select: { leadId: true },
        }),
      ),
    ),
  ]);
  const lastMoves = lastMoveChunks.flat();
  const openAutoTasks = openAutoTaskChunks.flat();

  // First occurrence per leadId wins — lastMoves is ordered newest first.
  const lastMoveByLead = new Map<string, Date>();
  for (const m of lastMoves) {
    if (m.leadId && !lastMoveByLead.has(m.leadId)) lastMoveByLead.set(m.leadId, m.createdAt);
  }
  const hasOpenAutoTask = new Set(openAutoTasks.map((t) => t.leadId));

  const toCreate = leads
    .filter((lead) => {
      if (!lead.pipelineStage) return false;
      if (lead.pipelineStage.systemKey === "SOLD" || lead.pipelineStage.isLostStage) return false;
      if (hasOpenAutoTask.has(lead.id)) return false;
      const enteredStageAt = lastMoveByLead.get(lead.id) ?? lead.createdAt;
      return enteredStageAt <= threshold;
    })
    .map((lead) => ({
      leadId: lead.id,
      title: `Follow up — stuck in "${lead.pipelineStage!.name}" for ${STALE_STAGE_DAYS}+ days`,
      assignedToId: lead.assignedAgentId,
      createdById: null,
    }));

  if (toCreate.length > 0) {
    await db.leadTask.createMany({ data: toCreate });
  }

  return { checked: leads.length, created: toCreate.length };
}
