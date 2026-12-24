import { NextRequest, NextResponse } from "next/server";
import { requireAnyRole } from "@/lib/apiAuth";
import { db } from "@/lib/db";
import { computeVaultAwareStatusUpdate, shouldLogContact } from "@/lib/vault";
import { getStageTarget, logStageChanges } from "@/lib/pipelineSync";
import { runStageEnteredAutomations } from "@/lib/automationEngine";
import { checkAndAwardGoals, checkAndAwardIssuedPremiumMilestones } from "@/lib/personalDashboard";
import { checkAndAlertPromotionThreshold } from "@/lib/promotionThresholds";
import { removeFollowUpEvent, upsertFollowUpEvent } from "@/lib/calendarEvents";
import type { LeadStatus } from "@/lib/leadStatus";
import { PipelinePhase, PolicyStatus } from "@prisma/client";

// A large "select all" batch (thousands of rows) can take a while even
// after batching the writes themselves — see the setStage branches below.
export const maxDuration = 300;

type BulkAction =
  | { action: "setStage"; pipelineStageId: string; lostReason?: string }
  | { action: "delete" }
  | { action: "setFollowUpAt"; followUpAt: string | null }
  | { action: "addTag"; tag: string }
  | { action: "removeTag"; tag: string }
  | { action: "createTask"; title: string; dueAt: string | null; description: string };

// The Book of Business list view's bulk action bar (checked rows -> Move
// to Stage / Delete / Set Follow-Up Date / Add Tag / Remove Tag / Create
// Bulk Task — the last three LEAD-phase only, see handleLeadAction's own
// comment). Unlike the Contacts page's own
// bulk route, there's no "select all N matching this filter" mode here —
// Book of Business already loads its FULL filtered dataset client-side
// (the Kanban board needs it unbounded), so the list view always has every
// matching id in memory and just sends the explicit set the agent checked.
export async function POST(req: NextRequest) {
  const guard = await requireAnyRole();
  if ("error" in guard) return guard.error;
  const agentId = guard.session.user.id;

  const body = (await req.json().catch(() => null)) as
    | ({ phase: PipelinePhase; ids: string[] } & BulkAction)
    | null;
  if (!body) return NextResponse.json({ error: "Invalid request" }, { status: 400 });

  const { phase, ids } = body;
  if (phase !== "LEAD" && phase !== "CLIENT") {
    return NextResponse.json({ error: "A valid phase is required." }, { status: 400 });
  }
  if (!Array.isArray(ids) || ids.length === 0) {
    return NextResponse.json({ error: "No records selected" }, { status: 400 });
  }

  if (phase === "LEAD") return handleLeadAction(agentId, ids, body);
  return handlePolicyAction(agentId, ids, body);
}

async function handleLeadAction(agentId: string, ids: string[], action: BulkAction) {
  // Tags and tasks only exist on Lead (see Contacts' own identical bulk
  // route, app/api/agent/leads/bulk/route.ts) — Policy has neither concept
  // at all, so these two only ever run in the LEAD phase; the CLIENT-phase
  // branch below falls through to "Unknown action" for them, same as it
  // already does for setStage/delete's own phase mismatches.
  if (action.action === "addTag" || action.action === "removeTag") {
    const tag = action.tag?.trim();
    if (!tag) return NextResponse.json({ error: "Tag is required" }, { status: 400 });
    const leads = await db.lead.findMany({
      where: { id: { in: ids }, assignedAgentId: agentId },
      select: { id: true, tags: true },
    });
    await db.$transaction(
      leads.map((lead) =>
        db.lead.update({
          where: { id: lead.id },
          data: {
            tags:
              action.action === "addTag"
                ? Array.from(new Set([...lead.tags, tag]))
                : lead.tags.filter((t) => t !== tag),
          },
        }),
      ),
    );
    if (action.action === "addTag") {
      const { colorForTagName } = await import("@/app/api/agent/tag-colors/route");
      await db.tagColor.upsert({
        where: { name: tag },
        update: {},
        create: { name: tag, color: colorForTagName(tag) },
      });
    }
    return NextResponse.json({ updated: leads.length });
  }

  if (action.action === "createTask") {
    const title = action.title?.trim();
    if (!title) return NextResponse.json({ error: "Task title is required" }, { status: 400 });
    const leads = await db.lead.findMany({
      where: { id: { in: ids }, assignedAgentId: agentId },
      select: { id: true },
    });
    const dueAt = action.dueAt ? new Date(action.dueAt) : null;
    await db.leadTask.createMany({
      data: leads.map((lead) => ({
        leadId: lead.id,
        title,
        description: action.description?.trim() || null,
        dueAt,
        assignedToId: agentId,
        createdById: agentId,
      })),
    });
    return NextResponse.json({ created: leads.length });
  }

  if (action.action === "delete") {
    // Same restriction as the Contacts page's own bulk delete — only
    // leads this agent imported themselves, silently skipping the rest
    // rather than erroring the whole batch.
    const deletable = await db.lead.findMany({
      where: { id: { in: ids }, assignedAgentId: agentId, sourceImport: { uploadedById: agentId } },
      select: { id: true },
    });
    const deletableIds = deletable.map((l) => l.id);
    if (deletableIds.length > 0) {
      await db.lead.deleteMany({ where: { id: { in: deletableIds } } });
    }
    return NextResponse.json({
      deleted: deletableIds.length,
      skipped: ids.length - deletableIds.length,
    });
  }

  if (action.action === "setStage") {
    const target = await getStageTarget(action.pipelineStageId);
    if (!target || target.phase !== "LEAD") {
      return NextResponse.json({ error: "Invalid stage" }, { status: 400 });
    }
    const effectiveStatus = target.systemKey as LeadStatus | null;

    const leads = await db.lead.findMany({
      where: { id: { in: ids }, assignedAgentId: agentId },
      select: { id: true, pipelineStageId: true },
    });
    const leadIds = leads.map((l) => l.id);

    // A single updateMany, not one update() per id in a $transaction — every
    // selected lead is moving to the exact same target stage/status, so
    // there's nothing row-specific about the write itself (the vault-exit
    // branch of computeVaultAwareStatusUpdate can never fire here either,
    // same reasoning as the comment below), and a $transaction of one query
    // per row reliably timed out or exceeded size limits once a selection
    // ran into the thousands — "select all" on a large pipeline silently
    // never completed.
    if (leadIds.length > 0) {
      await db.lead.updateMany({
        where: { id: { in: leadIds } },
        data: {
          pipelineStageId: action.pipelineStageId,
          // Every lead reaching Book of Business already has an
          // assignedAgentId (see opportunities/route.ts's own comment on
          // this), so it's never still sitting in the Vault — the
          // vault-exit branch of computeVaultAwareStatusUpdate can never
          // fire here, same as the single-lead PATCH route in that case.
          ...(effectiveStatus
            ? computeVaultAwareStatusUpdate(effectiveStatus, { isVaulted: false }, agentId)
            : {}),
        },
      });
    }

    if (effectiveStatus && shouldLogContact(effectiveStatus)) {
      await db.contactLogEntry.createMany({
        data: leadIds.map((id) => ({ leadId: id, agentId, status: effectiveStatus })),
      });
    }

    const stageChangeRecords = leads.map((l) => ({ leadId: l.id, fromStageId: l.pipelineStageId }));
    await logStageChanges(action.pipelineStageId, agentId, stageChangeRecords, action.lostReason);
    await runStageEnteredAutomations(action.pipelineStageId, stageChangeRecords);

    return NextResponse.json({ updated: leadIds.length });
  }

  return NextResponse.json({ error: "Unknown action" }, { status: 400 });
}

async function handlePolicyAction(agentId: string, ids: string[], action: BulkAction) {
  const where = { id: { in: ids }, agentId };

  if (action.action === "delete") {
    const result = await db.policy.deleteMany({ where });
    return NextResponse.json({ deleted: result.count });
  }

  if (action.action === "setFollowUpAt") {
    let parsed: Date | null = null;
    if (action.followUpAt) {
      parsed = new Date(action.followUpAt);
      if (Number.isNaN(parsed.getTime())) {
        return NextResponse.json({ error: "Invalid follow-up date" }, { status: 400 });
      }
    }

    const policies = await db.policy.findMany({ where, select: { id: true, clientName: true } });
    await db.policy.updateMany({
      where: { id: { in: policies.map((p) => p.id) } },
      data: { followUpAt: parsed },
    });

    // Mirrors the single-policy PATCH route's own calendar sync — set
    // shows a reminder on the owning agent's calendar, cleared removes it.
    for (const policy of policies) {
      if (parsed) {
        await upsertFollowUpEvent({
          ownerId: agentId,
          policyId: policy.id,
          clientName: policy.clientName,
          followUpAt: parsed,
        });
      } else {
        await removeFollowUpEvent(policy.id);
      }
    }

    return NextResponse.json({ updated: policies.length });
  }

  if (action.action === "setStage") {
    const target = await getStageTarget(action.pipelineStageId);
    if (!target || target.phase !== "CLIENT") {
      return NextResponse.json({ error: "Invalid stage" }, { status: 400 });
    }
    const effectiveStatus = target.systemKey as PolicyStatus | null;

    const policies = await db.policy.findMany({
      where,
      select: { id: true, status: true, issuedAt: true, pipelineStageId: true },
    });

    // Batched updateMany calls, not one update() per policy in a
    // $transaction — same reasoning as the Lead branch above (a large
    // selection reliably timed out). issuedAt is the one field that isn't
    // identical for every row (it only needs setting on policies that
    // don't already have one), so those two groups still need separate
    // calls — the shared `now` keeps every policy in that second group
    // timestamped the same, which is fine for a bulk move.
    if (policies.length > 0) {
      if (!effectiveStatus) {
        await db.policy.updateMany({
          where: { id: { in: policies.map((p) => p.id) } },
          data: { pipelineStageId: action.pipelineStageId },
        });
      } else if (effectiveStatus !== "ISSUED") {
        await db.policy.updateMany({
          where: { id: { in: policies.map((p) => p.id) } },
          data: { pipelineStageId: action.pipelineStageId, status: effectiveStatus },
        });
      } else {
        const alreadyIssued = policies.filter((p) => p.issuedAt).map((p) => p.id);
        const needsIssuedAt = policies.filter((p) => !p.issuedAt).map((p) => p.id);
        const now = new Date();
        await Promise.all([
          alreadyIssued.length > 0
            ? db.policy.updateMany({
                where: { id: { in: alreadyIssued } },
                data: { pipelineStageId: action.pipelineStageId, status: effectiveStatus },
              })
            : null,
          needsIssuedAt.length > 0
            ? db.policy.updateMany({
                where: { id: { in: needsIssuedAt } },
                data: { pipelineStageId: action.pipelineStageId, status: effectiveStatus, issuedAt: now },
              })
            : null,
        ]);
      }
    }

    const changed = effectiveStatus ? policies.filter((p) => p.status !== effectiveStatus) : [];
    if (changed.length > 0 && effectiveStatus) {
      await db.policyStatusHistory.createMany({
        data: changed.map((p) => ({
          policyId: p.id,
          fromStatus: p.status,
          toStatus: effectiveStatus,
          changedById: agentId,
        })),
      });
      await checkAndAwardGoals(agentId);
      await checkAndAwardIssuedPremiumMilestones(agentId);
      await checkAndAlertPromotionThreshold(agentId);
    }

    const stageChangeRecords = policies.map((p) => ({ policyId: p.id, fromStageId: p.pipelineStageId }));
    await logStageChanges(action.pipelineStageId, agentId, stageChangeRecords, action.lostReason);
    await runStageEnteredAutomations(action.pipelineStageId, stageChangeRecords);

    return NextResponse.json({ updated: policies.length });
  }

  return NextResponse.json({ error: "Unknown action" }, { status: 400 });
}
