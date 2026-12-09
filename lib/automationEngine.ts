import { db } from "@/lib/db";
import { sendPushToUser } from "@/lib/push";
import { getStageTarget } from "@/lib/pipelineSync";
import { notifyAllAdmins } from "@/lib/adminNotify";
import type { AutomationRule } from "@prisma/client";

const MS_PER_DAY = 1000 * 60 * 60 * 24;

type RecordRef = { leadId?: string; policyId?: string };
type RecordContext = { name: string; agentId: string | null };

/** Fetches the display name + owning agent for a Lead or Policy ref — the
 *  context every action (task title substitution, notification message,
 *  AGENT/MANAGER resolution) is built from. */
async function resolveContext(ref: RecordRef): Promise<RecordContext | null> {
  if (ref.leadId) {
    const lead = await db.lead.findUnique({
      where: { id: ref.leadId },
      select: { firstName: true, lastName: true, assignedAgentId: true },
    });
    if (!lead) return null;
    return { name: `${lead.firstName} ${lead.lastName}`, agentId: lead.assignedAgentId };
  }
  if (ref.policyId) {
    const policy = await db.policy.findUnique({
      where: { id: ref.policyId },
      select: { clientName: true, agentId: true },
    });
    if (!policy) return null;
    return { name: policy.clientName, agentId: policy.agentId };
  }
  return null;
}

/** AGENT resolves to the record's own owning agent; MANAGER resolves to
 *  that agent's own User.managerId — same lookup bigDealNotification.ts
 *  already does for its hardcoded manager notification. Null when there's
 *  no one to resolve to (no owning agent, or an agent with no manager
 *  set) — every caller treats that as "nothing to do," never an error. */
async function resolveTargetUserId(
  assignTo: "AGENT" | "MANAGER" | undefined,
  agentId: string | null,
): Promise<string | null> {
  if (!agentId) return null;
  if (assignTo === "MANAGER") {
    const agent = await db.user.findUnique({ where: { id: agentId }, select: { managerId: true } });
    return agent?.managerId ?? null;
  }
  return agentId;
}

/** Runs one rule's action against one triggering record. Each branch
 *  no-ops rather than throws on a config/phase mismatch (e.g. a CLIENT-
 *  phase rule somehow saved with CREATE_TASK, which has no policyId to
 *  attach to) — the admin UI (see app/admin/automations) is responsible
 *  for only ever offering valid trigger/action combinations per phase;
 *  this is the defense-in-depth backstop, not the primary guard. */
async function applyAction(rule: AutomationRule, ref: RecordRef, context: RecordContext) {
  if (rule.actionType === "CREATE_TASK") {
    if (!ref.leadId) return;
    const config = rule.actionConfig as { title?: string; assignTo?: "AGENT" | "MANAGER" };
    const title = config.title?.trim();
    if (!title) return;
    const assignedToId = await resolveTargetUserId(config.assignTo, context.agentId);
    if (!assignedToId) return;
    await db.leadTask.create({
      data: { leadId: ref.leadId, title, assignedToId, createdById: null },
    });
    return;
  }

  if (rule.actionType === "ADD_TAG") {
    if (!ref.leadId) return;
    const config = rule.actionConfig as { tag?: string };
    const tag = config.tag?.trim();
    if (!tag) return;
    const lead = await db.lead.findUnique({ where: { id: ref.leadId }, select: { tags: true } });
    if (!lead || lead.tags.includes(tag)) return;
    await db.lead.update({ where: { id: ref.leadId }, data: { tags: { push: tag } } });
    return;
  }

  if (rule.actionType === "NOTIFY") {
    const config = rule.actionConfig as { target?: "AGENT" | "MANAGER" | "ADMIN"; message?: string };
    const message = config.message?.trim().replace("{name}", context.name);
    if (!message) return;
    const url = ref.leadId ? `/agent/leads/${ref.leadId}` : "/book-of-business";

    if (config.target === "ADMIN") {
      await notifyAllAdmins(
        "AUTOMATION_RULE",
        { ruleName: rule.name, message, leadId: ref.leadId, policyId: ref.policyId },
        { title: rule.name, body: message, url },
      );
      return;
    }

    const userId = await resolveTargetUserId(config.target, context.agentId);
    if (!userId) return;
    await db.notification.create({
      data: {
        userId,
        type: "AUTOMATION_RULE",
        payload: { ruleName: rule.name, message, leadId: ref.leadId, policyId: ref.policyId },
      },
    });
    await sendPushToUser(userId, { title: rule.name, body: message, url });
  }
}

/** Fired right after a brand-new Lead is created (see POST
 *  app/api/agent/leads/route.ts) — every enabled LEAD-phase RECORD_CREATED
 *  rule runs against it once. */
export async function runLeadCreatedAutomations(leadId: string) {
  const rules = await db.automationRule.findMany({
    where: { phase: "LEAD", enabled: true, triggerType: "RECORD_CREATED" },
  });
  if (rules.length === 0) return;
  const context = await resolveContext({ leadId });
  if (!context) return;
  for (const rule of rules) {
    await applyAction(rule, { leadId }, context);
  }
}

/** Fired right after a brand-new Policy is created (see POST
 *  app/api/portal/policies/route.ts) — every enabled CLIENT-phase
 *  RECORD_CREATED rule runs unconditionally, and every FIELD_THRESHOLD
 *  rule runs only once its configured annualPremium check passes (the
 *  generalized version of lib/bigDealNotification.ts's fixed $5,000
 *  threshold). */
export async function runPolicyCreatedAutomations(policyId: string) {
  const rules = await db.automationRule.findMany({
    where: { phase: "CLIENT", enabled: true, triggerType: { in: ["RECORD_CREATED", "FIELD_THRESHOLD"] } },
  });
  if (rules.length === 0) return;

  const policy = await db.policy.findUnique({
    where: { id: policyId },
    select: { clientName: true, agentId: true, annualPremium: true },
  });
  if (!policy) return;
  const context: RecordContext = { name: policy.clientName, agentId: policy.agentId };

  for (const rule of rules) {
    if (rule.triggerType === "FIELD_THRESHOLD") {
      const config = rule.triggerConfig as { field?: string; operator?: "gte" | "lte"; value?: number };
      if (config.field !== "annualPremium" || !config.operator || config.value === undefined) continue;
      const annualPremium = Number(policy.annualPremium);
      const passes = config.operator === "gte" ? annualPremium >= config.value : annualPremium <= config.value;
      if (!passes) continue;
    }
    await applyAction(rule, { policyId }, context);
  }
}

/** Fired from every stage-change call site right after logStageChanges
 *  itself (see lib/pipelineSync.ts) — deliberately a separate call next to
 *  it rather than folded into logStageChanges, so an automation's own
 *  action (e.g. NOTIFY) can never re-enter logStageChanges and loop.
 *  Takes the exact same `records` array already being passed to
 *  logStageChanges (same call site, same variable) and applies the same
 *  "only records actually moving" filter it does internally, so a batch
 *  that includes records already sitting in the target stage doesn't
 *  re-fire a STAGE_ENTERED rule for them. Each enabled rule configured for
 *  that exact stage runs against every record that's truly entering it. */
export async function runStageEnteredAutomations(
  stageId: string,
  records: { leadId?: string; policyId?: string; fromStageId: string | null }[],
) {
  const moving = records.filter((r) => r.fromStageId !== stageId);
  if (moving.length === 0) return;

  const stage = await getStageTarget(stageId);
  if (!stage) return;

  const rules = await db.automationRule.findMany({
    where: { phase: stage.phase, enabled: true, triggerType: "STAGE_ENTERED" },
  });
  const matching = rules.filter((rule) => (rule.triggerConfig as { stageId?: string }).stageId === stageId);
  if (matching.length === 0) return;

  for (const record of moving) {
    const context = await resolveContext(record);
    if (!context) continue;
    for (const rule of matching) {
      await applyAction(rule, record, context);
    }
  }
}

type TimeInStageCandidate = RecordRef & { enteredFallback: Date } & RecordContext;

/** Shared by runTimeInStageAutomations for both phases: figures out, per
 *  candidate, when it actually entered the triggering stage (its latest
 *  PipelineStageHistory row snapshotted with that stage's current name,
 *  falling back to createdAt if it's never moved — same lookup
 *  lib/staleStageFollowup.ts already does), skips anything not yet past
 *  the threshold, and dedupes against AutomationRun so a record already
 *  fired for its current stay in the stage isn't fired again — it
 *  re-arms only once it leaves and re-enters (a fresh, later
 *  PipelineStageHistory row beats the old AutomationRun row). */
async function fireTimeInStageForRecords(
  rule: AutomationRule,
  stageName: string,
  threshold: Date,
  candidates: TimeInStageCandidate[],
) {
  if (candidates.length === 0) return;

  const leadIds = candidates.map((c) => c.leadId).filter((id): id is string => !!id);
  const policyIds = candidates.map((c) => c.policyId).filter((id): id is string => !!id);
  const keyOf = (r: { leadId?: string | null; policyId?: string | null }) => r.leadId ?? r.policyId ?? "";

  const [history, runs] = await Promise.all([
    db.pipelineStageHistory.findMany({
      where: {
        toStageName: stageName,
        OR: [
          ...(leadIds.length ? [{ leadId: { in: leadIds } }] : []),
          ...(policyIds.length ? [{ policyId: { in: policyIds } }] : []),
        ],
      },
      orderBy: { createdAt: "desc" },
      select: { leadId: true, policyId: true, createdAt: true },
    }),
    db.automationRun.findMany({
      where: {
        ruleId: rule.id,
        OR: [
          ...(leadIds.length ? [{ leadId: { in: leadIds } }] : []),
          ...(policyIds.length ? [{ policyId: { in: policyIds } }] : []),
        ],
      },
      orderBy: { firedAt: "desc" },
      select: { leadId: true, policyId: true, firedAt: true },
    }),
  ]);

  const lastEnteredByKey = new Map<string, Date>();
  for (const h of history) {
    const key = keyOf(h);
    if (key && !lastEnteredByKey.has(key)) lastEnteredByKey.set(key, h.createdAt);
  }
  const lastFiredByKey = new Map<string, Date>();
  for (const run of runs) {
    const key = keyOf(run);
    if (key && !lastFiredByKey.has(key)) lastFiredByKey.set(key, run.firedAt);
  }

  for (const candidate of candidates) {
    const key = keyOf(candidate);
    const enteredStageAt = lastEnteredByKey.get(key) ?? candidate.enteredFallback;
    if (enteredStageAt > threshold) continue;
    const lastFired = lastFiredByKey.get(key);
    if (lastFired && lastFired >= enteredStageAt) continue;

    await applyAction(
      rule,
      { leadId: candidate.leadId, policyId: candidate.policyId },
      { name: candidate.name, agentId: candidate.agentId },
    );
    await db.automationRun.create({
      data: { ruleId: rule.id, leadId: candidate.leadId ?? null, policyId: candidate.policyId ?? null },
    });
  }
}

/** Cron entry point (see app/api/cron/run-automations/route.ts) — the only
 *  trigger type re-checked on a schedule rather than fired off a single
 *  event, since "has this sat in this stage for N+ days" isn't a one-time
 *  event the way a stage move or record creation is. */
export async function runTimeInStageAutomations(now: Date = new Date()) {
  const rules = await db.automationRule.findMany({
    where: { enabled: true, triggerType: "TIME_IN_STAGE" },
  });
  if (rules.length === 0) return;

  for (const rule of rules) {
    const config = rule.triggerConfig as { stageId?: string; days?: number };
    if (!config.stageId || !config.days) continue;

    const stage = await db.pipelineStage.findUnique({ where: { id: config.stageId }, select: { name: true } });
    if (!stage) continue;
    const threshold = new Date(now.getTime() - config.days * MS_PER_DAY);

    if (rule.phase === "LEAD") {
      const leads = await db.lead.findMany({
        where: { pipelineStageId: config.stageId, isArchived: false },
        select: { id: true, createdAt: true, assignedAgentId: true, firstName: true, lastName: true },
      });
      await fireTimeInStageForRecords(
        rule,
        stage.name,
        threshold,
        leads.map((l) => ({
          leadId: l.id,
          enteredFallback: l.createdAt,
          name: `${l.firstName} ${l.lastName}`,
          agentId: l.assignedAgentId,
        })),
      );
    } else {
      const policies = await db.policy.findMany({
        where: { pipelineStageId: config.stageId },
        select: { id: true, createdAt: true, agentId: true, clientName: true },
      });
      await fireTimeInStageForRecords(
        rule,
        stage.name,
        threshold,
        policies.map((p) => ({
          policyId: p.id,
          enteredFallback: p.createdAt,
          name: p.clientName,
          agentId: p.agentId,
        })),
      );
    }
  }
}
