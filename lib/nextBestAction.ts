import { db } from "@/lib/db";
import { STALE_STAGE_DAYS } from "@/lib/staleStageFollowup";
import { ANNUAL_REVIEW_STAGE_NAME } from "@/lib/pipelineStages";
import { UNRESPONSIVE_TAG } from "@/lib/autoTagUnresponsiveLeads";

const MS_PER_DAY = 1000 * 60 * 60 * 24;

// A book that's grown into the tens of thousands (a bulk-assigned or
// bulk-imported batch) made the unbounded lead fetch below — and the
// resulting `leadId IN (...)` lookup it feeds, sized to match — take
// minutes or fail outright with a 500 on every single Overview load, since
// this runs on every page view, not just once. Oldest-created first, since
// a genuinely stale lead is more likely to be an old one than a recent
// one, and this only ever surfaces `limit` (default 8) items anyway.
const STALE_CANDIDATE_CAP = 2000;

export type NextBestActionKind = "taskOverdue" | "taskDueToday" | "followUpOverdue" | "annualReview" | "staleLead";

export type NextBestActionItem = {
  // Dedup key — one row per underlying Lead/Policy/Task even when several
  // reasons would otherwise fire for the same record (e.g. a lead with both
  // an overdue task and a stale stage only ever shows once, under whichever
  // reason scored higher).
  id: string;
  kind: NextBestActionKind;
  name: string;
  reason: string;
  score: number;
  href: string;
};

function daysSince(date: Date, now: Date) {
  return Math.max(0, Math.floor((now.getTime() - date.getTime()) / MS_PER_DAY));
}

/** Ranks the signed-in agent's own open work into a single "who to work
 *  today" list — the same four signals this app's existing hardcoded
 *  automations and the Overview to-do already compute individually
 *  (lib/staleStageFollowup.ts, lib/overviewTodo.ts, Policy.followUpAt,
 *  the Annual Review stage), just merged and ranked instead of surfaced
 *  one at a time. Pure read — creates nothing, moves nothing.
 *
 *  Dedup: a Lead/Policy that would otherwise qualify under more than one
 *  reason (e.g. an overdue task AND a stale stage) keeps only its
 *  higher-scoring reason, so the agent never sees the same name twice. */
export async function computeNextBestActions(agentId: string, now: Date = new Date(), limit = 8): Promise<NextBestActionItem[]> {
  const staleThreshold = new Date(now.getTime() - STALE_STAGE_DAYS * MS_PER_DAY);

  const [openTasks, dueFollowUps, annualReviewStage, assignedLeads] = await Promise.all([
    db.leadTask.findMany({
      where: { assignedToId: agentId, completed: false, dueAt: { not: null } },
      select: {
        id: true,
        title: true,
        dueAt: true,
        lead: { select: { id: true, firstName: true, lastName: true } },
      },
    }),
    db.policy.findMany({
      where: { agentId, followUpAt: { lte: now } },
      select: { id: true, clientName: true, followUpAt: true },
    }),
    db.pipelineStage.findFirst({
      where: { phase: "CLIENT", name: ANNUAL_REVIEW_STAGE_NAME },
      select: { id: true },
    }),
    db.lead.findMany({
      where: { assignedAgentId: agentId, isArchived: false, isVaulted: false, NOT: { tags: { has: UNRESPONSIVE_TAG } } },
      orderBy: { createdAt: "asc" },
      take: STALE_CANDIDATE_CAP,
      select: {
        id: true,
        firstName: true,
        lastName: true,
        createdAt: true,
        pipelineStage: { select: { systemKey: true, name: true, isLostStage: true } },
      },
    }),
  ]);

  const annualReviews = annualReviewStage
    ? await db.policy.findMany({
        where: { agentId, pipelineStageId: annualReviewStage.id },
        select: { id: true, clientName: true },
      })
    : [];

  const staleLeads = assignedLeads.filter((l) => l.pipelineStage && l.pipelineStage.systemKey !== "SOLD" && !l.pipelineStage.isLostStage);
  const staleLeadIds = staleLeads.map((l) => l.id);
  const lastMoves = staleLeadIds.length
    ? await db.pipelineStageHistory.findMany({
        where: { leadId: { in: staleLeadIds } },
        orderBy: { createdAt: "desc" },
        select: { leadId: true, createdAt: true },
      })
    : [];
  const lastMoveByLead = new Map<string, Date>();
  for (const m of lastMoves) {
    if (m.leadId && !lastMoveByLead.has(m.leadId)) lastMoveByLead.set(m.leadId, m.createdAt);
  }

  const byId = new Map<string, NextBestActionItem>();
  function upsert(item: NextBestActionItem) {
    const existing = byId.get(item.id);
    if (!existing || item.score > existing.score) byId.set(item.id, item);
  }

  for (const task of openTasks) {
    if (!task.dueAt) continue;
    const overdueDays = daysSince(task.dueAt, now);
    const isOverdue = task.dueAt < now && overdueDays > 0;
    const name = task.lead ? `${task.lead.firstName} ${task.lead.lastName}` : task.title;
    upsert({
      id: `lead:${task.lead?.id ?? task.id}`,
      kind: isOverdue ? "taskOverdue" : "taskDueToday",
      name,
      reason: isOverdue ? `Task overdue ${overdueDays}d — "${task.title}"` : `Task due today — "${task.title}"`,
      score: (isOverdue ? 100 : 90) + Math.min(overdueDays, 20),
      href: task.lead ? `/book-of-business?leadId=${task.lead.id}` : "/book-of-business",
    });
  }

  for (const policy of dueFollowUps) {
    if (!policy.followUpAt) continue;
    const overdueDays = daysSince(policy.followUpAt, now);
    upsert({
      id: `policy:${policy.id}`,
      kind: "followUpOverdue",
      name: policy.clientName,
      reason: overdueDays > 0 ? `Follow-up overdue ${overdueDays}d` : "Follow-up due today",
      score: 95 + Math.min(overdueDays, 20),
      href: `/book-of-business?policyId=${policy.id}`,
    });
  }

  for (const policy of annualReviews) {
    upsert({
      id: `policy:${policy.id}`,
      kind: "annualReview",
      name: policy.clientName,
      reason: "Annual review ready",
      score: 70,
      href: `/book-of-business?policyId=${policy.id}`,
    });
  }

  for (const lead of staleLeads) {
    const enteredStageAt = lastMoveByLead.get(lead.id) ?? lead.createdAt;
    if (enteredStageAt > staleThreshold) continue;
    const stuckDays = daysSince(enteredStageAt, now);
    upsert({
      id: `lead:${lead.id}`,
      kind: "staleLead",
      name: `${lead.firstName} ${lead.lastName}`,
      reason: `Stuck in "${lead.pipelineStage!.name}" for ${stuckDays}d`,
      score: 50 + Math.min(stuckDays - STALE_STAGE_DAYS, 20),
      href: `/book-of-business?leadId=${lead.id}`,
    });
  }

  return Array.from(byId.values())
    .sort((a, b) => b.score - a.score)
    .slice(0, limit);
}
