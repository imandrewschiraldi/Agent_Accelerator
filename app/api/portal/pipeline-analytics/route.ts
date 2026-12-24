import { NextRequest, NextResponse } from "next/server";
import { requireAnyRole } from "@/lib/apiAuth";
import { db } from "@/lib/db";
import { isLeadType } from "@/lib/leadType";
import {
  leadFilterGroupToWhere,
  policyFilterGroupToWhere,
  type BobFilterGroup,
  type BobLeadFilterField,
  type BobPolicyFilterField,
} from "@/lib/bobFilters";
import { Prisma } from "@prisma/client";

const MS_PER_DAY = 1000 * 60 * 60 * 24;

// Every stat here is reconstructed in JS from the raw record + history
// rows, not a SQL aggregate — fine at normal volume, but a pipeline that's
// grown into the tens of thousands (a bulk-assigned/imported book) made
// both unbounded findManys below (and the history lookup's resulting
// `id IN (...)` with tens of thousands of entries) take minutes or fail
// outright. Caps the sample to the most recently created records and
// reports the true total separately, so the numbers read as "based on the
// most recent N of M" instead of silently timing out.
const SAMPLE_CAP = 5000;

export const maxDuration = 300;

function mergeFilterWhere<W extends object>(base: W, extra: W | null): W {
  return extra ? ({ AND: [base, extra] } as unknown as W) : base;
}

// Mirrors /api/portal/opportunities' own scoping comment — Book of Business
// is always the viewing agent's own book, admin/manager roles included, so
// these numbers are always "my pipeline," never the whole agency's.
const TERMINAL_SYSTEM_KEY: Record<"LEAD" | "CLIENT", string> = {
  LEAD: "SOLD",
  CLIENT: "ISSUED",
};

/** Reconstructs how many days each record spent in each stage it passed
 *  through, purely from PipelineStageHistory (see that model's own doc
 *  comment) plus the record's own createdAt for the time before its first
 *  recorded move. A record with no history at all has sat in its current
 *  stage since creation — counted toward "ever reached" but not toward the
 *  average (it's still ongoing, not a completed dwell). */
export async function GET(req: NextRequest) {
  const guard = await requireAnyRole();
  if ("error" in guard) return guard.error;
  const agentId = guard.session.user.id;

  const { searchParams } = new URL(req.url);
  const phase = searchParams.get("phase");
  const leadType = searchParams.get("leadType");
  if (phase !== "LEAD" && phase !== "CLIENT") {
    return NextResponse.json({ error: "A valid phase is required." }, { status: 400 });
  }
  if (!leadType || !isLeadType(leadType)) {
    return NextResponse.json({ error: "A valid leadType is required." }, { status: 400 });
  }

  // Same Advanced Filters / Smart List conditions as
  // /api/portal/opportunities — analytics should reflect the same subset of
  // records the board/list view is actually showing, not the whole pipeline.
  const filtersParam = searchParams.get("filters");
  let filterGroup: BobFilterGroup<BobLeadFilterField | BobPolicyFilterField> | null = null;
  if (filtersParam) {
    try {
      filterGroup = JSON.parse(filtersParam);
    } catch {
      return NextResponse.json({ error: "Invalid filters" }, { status: 400 });
    }
  }

  const stages = await db.pipelineStage.findMany({
    where: { phase },
    orderBy: { order: "asc" },
    select: { id: true, name: true, systemKey: true },
  });
  const stageNameById = new Map(stages.map((s) => [s.id, s.name]));

  const leadWhere = mergeFilterWhere<Prisma.LeadWhereInput>(
    { leadType, assignedAgentId: agentId },
    leadFilterGroupToWhere(filterGroup as BobFilterGroup<BobLeadFilterField> | null),
  );
  const policyWhere = mergeFilterWhere<Prisma.PolicyWhereInput>(
    { leadType, agentId },
    policyFilterGroupToWhere(filterGroup as BobFilterGroup<BobPolicyFilterField> | null),
  );

  const [records, trueTotal] =
    phase === "LEAD"
      ? await Promise.all([
          db.lead.findMany({
            where: leadWhere,
            orderBy: { createdAt: "desc" },
            take: SAMPLE_CAP,
            select: { id: true, createdAt: true, pipelineStageId: true },
          }),
          db.lead.count({ where: leadWhere }),
        ])
      : await Promise.all([
          db.policy.findMany({
            where: policyWhere,
            orderBy: { createdAt: "desc" },
            take: SAMPLE_CAP,
            select: { id: true, createdAt: true, pipelineStageId: true },
          }),
          db.policy.count({ where: policyWhere }),
        ]);
  const recordIds = records.map((r) => r.id);

  const history =
    recordIds.length === 0
      ? []
      : await db.pipelineStageHistory.findMany({
          where:
            phase === "LEAD" ? { leadId: { in: recordIds } } : { policyId: { in: recordIds } },
          orderBy: { createdAt: "asc" },
          select: {
            leadId: true,
            policyId: true,
            fromStageName: true,
            toStageName: true,
            createdAt: true,
            lostReason: true,
          },
        });

  const historyByRecord = new Map<string, typeof history>();
  for (const h of history) {
    const id = (phase === "LEAD" ? h.leadId : h.policyId) ?? "";
    if (!historyByRecord.has(id)) historyByRecord.set(id, []);
    historyByRecord.get(id)!.push(h);
  }

  const everReached = new Map<string, Set<string>>();
  const dwell = new Map<string, { totalDays: number; segments: number }>();

  function markReached(stageName: string, recordId: string) {
    if (!everReached.has(stageName)) everReached.set(stageName, new Set());
    everReached.get(stageName)!.add(recordId);
  }
  function addDwell(stageName: string, days: number) {
    if (days < 0) return;
    if (!dwell.has(stageName)) dwell.set(stageName, { totalDays: 0, segments: 0 });
    const d = dwell.get(stageName)!;
    d.totalDays += days;
    d.segments += 1;
  }

  for (const record of records) {
    const events = historyByRecord.get(record.id) ?? [];
    if (events.length === 0) {
      const currentStageName = record.pipelineStageId
        ? stageNameById.get(record.pipelineStageId)
        : undefined;
      if (currentStageName) markReached(currentStageName, record.id);
      continue;
    }

    const first = events[0];
    if (first.fromStageName) {
      markReached(first.fromStageName, record.id);
      addDwell(
        first.fromStageName,
        (first.createdAt.getTime() - record.createdAt.getTime()) / MS_PER_DAY,
      );
    }
    for (let i = 0; i < events.length; i++) {
      const stageName = events[i].toStageName;
      markReached(stageName, record.id);
      const next = events[i + 1];
      if (next) {
        addDwell(
          stageName,
          (next.createdAt.getTime() - events[i].createdAt.getTime()) / MS_PER_DAY,
        );
      }
    }
  }

  const stageStats = stages.map((s) => {
    const d = dwell.get(s.name);
    return {
      name: s.name,
      everReached: everReached.get(s.name)?.size ?? 0,
      avgDaysInStage: d ? Math.round((d.totalDays / d.segments) * 10) / 10 : null,
    };
  });

  const terminalStage = stages.find((s) => s.systemKey === TERMINAL_SYSTEM_KEY[phase]);
  const convertedCount = terminalStage ? (everReached.get(terminalStage.name)?.size ?? 0) : 0;
  const conversionRate =
    records.length > 0 ? Math.round((convertedCount / records.length) * 1000) / 10 : 0;

  // Every reason an agent typed in on a move into an admin-marked "Lost"
  // stage (see PipelineStage.isLostStage) — most-common first, so an admin
  // can see at a glance why deals are actually being lost.
  const lostReasonCounts = new Map<string, number>();
  for (const h of history) {
    const reason = h.lostReason?.trim();
    if (reason) lostReasonCounts.set(reason, (lostReasonCounts.get(reason) ?? 0) + 1);
  }
  const topLostReasons = [...lostReasonCounts.entries()]
    .map(([reason, count]) => ({ reason, count }))
    .sort((a, b) => b.count - a.count)
    .slice(0, 10);

  return NextResponse.json({
    totalRecords: trueTotal,
    // Every stat above is computed only over the capped sample (`records`)
    // — true at any volume, but worth calling out once the real total
    // exceeds what was sampled, since the numbers are only representative
    // of that slice rather than the whole pipeline at that point.
    sampledCount: records.length,
    sampled: trueTotal > records.length,
    stageStats,
    conversion: {
      terminalStageName: terminalStage?.name ?? null,
      convertedCount,
      conversionRate,
    },
    topLostReasons,
  });
}
