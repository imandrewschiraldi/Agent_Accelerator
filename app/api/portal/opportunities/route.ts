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
import { PipelinePhase, Prisma } from "@prisma/client";

const PHASES: PipelinePhase[] = ["LEAD", "CLIENT"];

export async function GET(req: NextRequest) {
  const guard = await requireAnyRole();
  if ("error" in guard) return guard.error;

  const { searchParams } = new URL(req.url);
  const phase = searchParams.get("phase") as PipelinePhase | null;
  const leadType = searchParams.get("leadType");

  if (!phase || !PHASES.includes(phase)) {
    return NextResponse.json(
      { error: "A valid phase is required." },
      { status: 400 },
    );
  }
  if (!leadType || !isLeadType(leadType)) {
    return NextResponse.json(
      { error: "A valid leadType is required." },
      { status: 400 },
    );
  }

  // The Advanced Filters drawer's own saved/applied conditions (see
  // BobFiltersDrawer.tsx) — merged onto the base pipeline where below, same
  // pattern as the Contacts page's own "filters" param on GET
  // /api/agent/leads.
  const filtersParam = searchParams.get("filters");
  let filterGroup: BobFilterGroup<BobLeadFilterField | BobPolicyFilterField> | null = null;
  if (filtersParam) {
    try {
      filterGroup = JSON.parse(filtersParam);
    } catch {
      return NextResponse.json({ error: "Invalid filters" }, { status: 400 });
    }
  }

  // Count-only mode — the Advanced Filters drawer's live "Showing N
  // matching" readout just needs the count, not the full set of rows.
  const countOnly = searchParams.get("countOnly") === "true";

  // Book of Business is always the viewing agent's own book — whoever's
  // account this is, admin and manager roles included, only ever sees
  // leads/policies assigned to them here. A shared/unclaimed Vault lead
  // (no assignedAgentId yet) never matches this filter, so it only shows
  // up in a pipeline once that agent actually claims it.
  const agentId = guard.session.user.id;

  if (phase === "LEAD") {
    // Not isArchived: false — a Sold lead is the one case that flips
    // isArchived true (see lib/vault.ts), and it should still sit in this
    // pipeline's Sold stage rather than vanish from it. Selling it also
    // adds a Policy to the matching Client pipeline (see
    // /api/portal/policies' leadId handling) — the lead stays visible in
    // both at once, same as the rest of the Lead statuses already do.
    const baseWhere: Prisma.LeadWhereInput = {
      leadType,
      assignedAgentId: agentId,
    };
    const extraWhere = leadFilterGroupToWhere(
      filterGroup as BobFilterGroup<BobLeadFilterField> | null,
    );
    const where: Prisma.LeadWhereInput = extraWhere ? { AND: [baseWhere, extraWhere] } : baseWhere;

    if (countOnly) {
      const total = await db.lead.count({ where });
      return NextResponse.json({ total });
    }

    const leads = await db.lead.findMany({
      where,
      orderBy: { updatedAt: "desc" },
      include: {
        assignedAgent: { select: { name: true } },
        pipelineStage: true,
        leadTypeOption: { select: { label: true } },
        // Card icon-row counts (tags/notes/open tasks) — GHL-style glance
        // indicators on the opportunity card, cheap to aggregate since
        // Prisma counts these without fetching the actual rows.
        _count: { select: { notes: true, tasks: { where: { completed: false } } } },
      },
    });
    return NextResponse.json({ phase, leads });
  }

  const baseWhere: Prisma.PolicyWhereInput = { leadType, agentId };
  const extraWhere = policyFilterGroupToWhere(
    filterGroup as BobFilterGroup<BobPolicyFilterField> | null,
  );
  const where: Prisma.PolicyWhereInput = extraWhere ? { AND: [baseWhere, extraWhere] } : baseWhere;

  if (countOnly) {
    const total = await db.policy.count({ where });
    return NextResponse.json({ total });
  }

  const policies = await db.policy.findMany({
    where,
    orderBy: { updatedAt: "desc" },
    include: { agent: { select: { name: true } }, pipelineStage: true },
  });
  return NextResponse.json({ phase, policies });
}
