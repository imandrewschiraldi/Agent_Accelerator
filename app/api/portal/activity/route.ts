import { NextRequest, NextResponse } from "next/server";
import { requireAnyRole } from "@/lib/apiAuth";
import { db } from "@/lib/db";
import { agentHasVaultAccess } from "@/lib/vault";
import type { ActivityEntry } from "@/lib/activity";

// One merged, chronological feed per Lead or Policy record — every signal
// this app already tracks separately (notes, contact-log touches, stage
// moves, policy status changes, submitted policies, linked appointments)
// collapsed into a single timeline, the way GoHighLevel's own Opportunity
// activity feed works. Read-only: every entry here is derived from rows
// written elsewhere (LeadNote, ContactLogEntry, PipelineStageHistory,
// PolicyStatusHistory, CalendarEvent, Policy itself) — this route adds no
// writes of its own.

// `includePolicies` is false when called from policyActivity below — a
// policy's own POLICY_SUBMITTED entry already covers it, and listing it a
// second time (sourced from its originating lead's own policies list)
// would double it up on the Policy's own timeline.
async function leadActivity(
  leadId: string,
  includePolicies = true,
): Promise<ActivityEntry[]> {
  const [lead, notes, contactLog, stageHistory, events, policies] =
    await Promise.all([
      db.lead.findUnique({ where: { id: leadId }, select: { createdAt: true } }),
      db.leadNote.findMany({
        where: { leadId },
        include: { author: { select: { name: true } } },
      }),
      db.contactLogEntry.findMany({
        where: { leadId },
        include: { agent: { select: { name: true } } },
      }),
      db.pipelineStageHistory.findMany({
        where: { leadId },
        include: { changedBy: { select: { name: true } } },
      }),
      db.calendarEvent.findMany({
        where: { leadId },
        select: { title: true, startAt: true, allDay: true },
      }),
      includePolicies
        ? db.policy.findMany({
            where: { leadId },
            select: {
              clientName: true,
              carrier: true,
              annualPremium: true,
              createdAt: true,
            },
          })
        : Promise.resolve([]),
    ]);
  if (!lead) return [];

  return [
    { type: "CREATED", at: lead.createdAt.toISOString(), label: "Lead created" },
    ...notes.map((n) => ({
      type: "NOTE" as const,
      at: n.createdAt.toISOString(),
      body: n.body,
      author: n.author?.name ?? null,
    })),
    ...contactLog.map((c) => ({
      type: "CONTACT" as const,
      at: c.createdAt.toISOString(),
      status: c.status,
      actor: c.agent?.name ?? null,
    })),
    ...stageHistory.map((s) => ({
      type: "STAGE" as const,
      at: s.createdAt.toISOString(),
      fromStage: s.fromStageName,
      toStage: s.toStageName,
      actor: s.changedBy?.name ?? null,
      lostReason: s.lostReason,
    })),
    ...events.map((e) => ({
      type: "EVENT" as const,
      at: e.startAt.toISOString(),
      title: e.title,
      allDay: e.allDay,
    })),
    ...policies.map((p) => ({
      type: "POLICY_SUBMITTED" as const,
      at: p.createdAt.toISOString(),
      clientName: p.clientName,
      carrier: p.carrier,
      annualPremium: Number(p.annualPremium),
    })),
  ];
}

// A Policy's timeline is its own history PLUS whatever its originating
// Lead already went through before it converted — same person, same
// journey, just split across two phases of the pipeline (see Lead/Policy's
// own pipelineStageId doc comments for that split).
async function policyActivity(policyId: string): Promise<ActivityEntry[]> {
  const policy = await db.policy.findUnique({
    where: { id: policyId },
    select: {
      leadId: true,
      createdAt: true,
      clientName: true,
      carrier: true,
      annualPremium: true,
    },
  });
  if (!policy) return [];

  const [statusHistory, stageHistory, events, leadEntries] = await Promise.all([
    db.policyStatusHistory.findMany({
      where: { policyId },
      include: { changedBy: { select: { name: true } } },
    }),
    db.pipelineStageHistory.findMany({
      where: { policyId },
      include: { changedBy: { select: { name: true } } },
    }),
    db.calendarEvent.findMany({
      where: { policyId },
      select: { title: true, startAt: true, allDay: true },
    }),
    policy.leadId ? leadActivity(policy.leadId, false) : Promise.resolve([]),
  ]);

  return [
    {
      type: "POLICY_SUBMITTED",
      at: policy.createdAt.toISOString(),
      clientName: policy.clientName,
      carrier: policy.carrier,
      annualPremium: Number(policy.annualPremium),
    },
    ...statusHistory.map((s) => ({
      type: "POLICY_STATUS" as const,
      at: s.createdAt.toISOString(),
      fromStatus: s.fromStatus,
      toStatus: s.toStatus,
      actor: s.changedBy?.name ?? null,
    })),
    ...stageHistory.map((s) => ({
      type: "STAGE" as const,
      at: s.createdAt.toISOString(),
      fromStage: s.fromStageName,
      toStage: s.toStageName,
      actor: s.changedBy?.name ?? null,
      lostReason: s.lostReason,
    })),
    ...events.map((e) => ({
      type: "EVENT" as const,
      at: e.startAt.toISOString(),
      title: e.title,
      allDay: e.allDay,
    })),
    ...leadEntries,
  ];
}

export async function GET(req: NextRequest) {
  const guard = await requireAnyRole();
  if ("error" in guard) return guard.error;

  const { searchParams } = new URL(req.url);
  const leadId = searchParams.get("leadId");
  const policyId = searchParams.get("policyId");
  if (!leadId && !policyId) {
    return NextResponse.json(
      { error: "A leadId or policyId is required." },
      { status: 400 },
    );
  }

  const isAdmin = guard.session.user.role === "ADMIN";
  const userId = guard.session.user.id;

  if (leadId) {
    const lead = await db.lead.findUnique({
      where: { id: leadId },
      select: { assignedAgentId: true, isVaulted: true },
    });
    if (!lead) {
      return NextResponse.json({ error: "Lead not found" }, { status: 404 });
    }
    const canView =
      isAdmin ||
      lead.assignedAgentId === userId ||
      (lead.isVaulted && (await agentHasVaultAccess(userId)));
    if (!canView) {
      return NextResponse.json({ error: "Forbidden" }, { status: 403 });
    }
    const entries = await leadActivity(leadId);
    return NextResponse.json({ entries: sortDesc(entries) });
  }

  const policy = await db.policy.findUnique({
    where: { id: policyId! },
    select: { agentId: true },
  });
  if (!policy) {
    return NextResponse.json({ error: "Policy not found" }, { status: 404 });
  }
  if (!isAdmin && policy.agentId !== userId) {
    return NextResponse.json({ error: "Forbidden" }, { status: 403 });
  }
  const entries = await policyActivity(policyId!);
  return NextResponse.json({ entries: sortDesc(entries) });
}

function sortDesc(entries: ActivityEntry[]) {
  return [...entries].sort(
    (a, b) => new Date(b.at).getTime() - new Date(a.at).getTime(),
  );
}
