import { NextRequest, NextResponse } from "next/server";
import { requireAnyRole } from "@/lib/apiAuth";
import { db } from "@/lib/db";
import { checkAndAwardGoals, checkAndAwardIssuedPremiumMilestones } from "@/lib/personalDashboard";
import { checkAndAlertPromotionThreshold } from "@/lib/promotionThresholds";
import { postDailySaleAnnouncement } from "@/lib/chatBot";
import { resolveCommissionAmount } from "@/lib/commissionServer";
import { generateDemoPolicies, demoPoliciesAsApiRows } from "@/lib/demoData";
import { stageIdForSystemKey } from "@/lib/pipelineSync";
import { computeVaultAwareStatusUpdate } from "@/lib/vault";
import { createAnnualReviewEvent } from "@/lib/calendarEvents";
import { isLeadType } from "@/lib/leadType";
import { notifyManagerOfBigDeal } from "@/lib/bigDealNotification";
import { runPolicyCreatedAutomations } from "@/lib/automationEngine";
import { PolicyLine, PolicyStatus } from "@prisma/client";

const POLICY_STATUSES: PolicyStatus[] = ["SUBMITTED", "ISSUED", "CHARGEBACK"];

// Matches the admin Leads browser's own page size (see
// GET /api/admin/leads) — this route's org-wide branch below has no
// current caller yet, but shouldn't carry the same "fetch the whole table"
// shape an eventual admin policy browser would inherit unchanged.
const PAGE_SIZE = 50;

export async function GET(req: NextRequest) {
  const guard = await requireAnyRole();
  if ("error" in guard) return guard.error;

  const { searchParams } = new URL(req.url);
  const mine = searchParams.get("mine") === "true";
  // Only true when this response can only ever contain the requester's own
  // policies — an admin/manager browsing org-wide (no `mine`, not an
  // AGENT) always sees real data, never faked.
  const ownScopeOnly = mine || guard.session.user.role === "AGENT";

  if (ownScopeOnly) {
    const user = await db.user.findUnique({
      where: { id: guard.session.user.id },
      select: { name: true, demoModeEnabled: true },
    });
    if (user?.demoModeEnabled) {
      return NextResponse.json({
        policies: demoPoliciesAsApiRows(generateDemoPolicies(), user.name),
      });
    }

    const policies = await db.policy.findMany({
      where: { agentId: guard.session.user.id },
      orderBy: { submittedAt: "desc" },
      include: { agent: { select: { name: true } } },
    });
    return NextResponse.json({ policies });
  }

  // Org-wide browsing (admin/manager, no `mine`) — paginated, same
  // page/pageSize convention as GET /api/admin/leads.
  const page = Math.max(1, Number(searchParams.get("page") ?? "1"));
  const [policies, total] = await Promise.all([
    db.policy.findMany({
      where: {},
      orderBy: { submittedAt: "desc" },
      skip: (page - 1) * PAGE_SIZE,
      take: PAGE_SIZE,
      include: { agent: { select: { name: true } } },
    }),
    db.policy.count({ where: {} }),
  ]);

  return NextResponse.json({ policies, total, page, pageSize: PAGE_SIZE });
}

export async function POST(req: NextRequest) {
  const guard = await requireAnyRole();
  if ("error" in guard) return guard.error;

  const body = await req.json();
  const {
    leadId,
    clientName,
    clientPhone,
    state,
    carrier,
    product,
    line,
    leadType,
    annualPremium,
    monthlyPremium,
    coverageAmount,
    policyNumber,
    effectiveDate,
    beneficiaryName,
    beneficiaryRelationship,
    status,
    carrierPlanId,
  } = body as {
    leadId?: string;
    clientName?: string;
    clientPhone?: string;
    state?: string;
    carrier?: string;
    product?: string;
    line?: PolicyLine;
    leadType?: string;
    annualPremium?: number;
    monthlyPremium?: number;
    coverageAmount?: number;
    policyNumber?: string;
    effectiveDate?: string;
    beneficiaryName?: string;
    beneficiaryRelationship?: string;
    status?: PolicyStatus;
    carrierPlanId?: string;
  };
  const resolvedLine: PolicyLine =
    line === "ANNUITY" ? "ANNUITY" : line === "HEALTH" ? "HEALTH" : "LIFE";

  let parsedEffectiveDate: Date | null = null;
  if (effectiveDate) {
    parsedEffectiveDate = new Date(effectiveDate);
    if (Number.isNaN(parsedEffectiveDate.getTime())) {
      return NextResponse.json(
        { error: "Invalid effective date" },
        { status: 400 },
      );
    }
  }

  if (
    !clientName?.trim() ||
    !carrier?.trim() ||
    !annualPremium ||
    annualPremium <= 0
  ) {
    return NextResponse.json(
      {
        error:
          "Client name, carrier, and a positive annual premium are required",
      },
      { status: 400 },
    );
  }

  let lead = null;
  if (leadId) {
    lead = await db.lead.findUnique({ where: { id: leadId } });
    if (!lead) {
      return NextResponse.json({ error: "Lead not found" }, { status: 404 });
    }
  }

  // A policy with no usable leadType is invisible everywhere in Book of
  // Business — every Client-phase list/count filters on an exact leadType,
  // which never matches a null column (see opportunities/route.ts and
  // opportunities/counts/route.ts, both of which require/skip on it the
  // same way). A linked lead always supplies one; only a standalone
  // submission (no leadId) can reach this without one, so this only
  // tightens that one path — it was already required client-side on the
  // standalone form, just never enforced server-side.
  if (!lead && !isLeadType(leadType)) {
    return NextResponse.json(
      { error: "A product line is required" },
      { status: 400 },
    );
  }

  const now = new Date();
  const resolvedStatus =
    status && POLICY_STATUSES.includes(status) ? status : "SUBMITTED";
  const resolvedCarrierPlanId = carrierPlanId || null;
  // Independent lookups — neither reads the other's result.
  const [commissionAmount, pipelineStageId] = await Promise.all([
    resolveCommissionAmount({
      agentId: guard.session.user.id,
      annualPremium,
      carrierPlanId: resolvedCarrierPlanId,
    }),
    stageIdForSystemKey("CLIENT", resolvedStatus),
  ]);
  const policy = await db.policy.create({
    data: {
      agentId: guard.session.user.id,
      leadId: leadId ?? null,
      clientName: clientName.trim(),
      clientPhone: clientPhone?.trim() || lead?.phone || null,
      state: state?.trim().toUpperCase() || lead?.state || null,
      carrier: carrier.trim(),
      product: product?.trim() || null,
      line: resolvedLine,
      // A linked lead's own leadType always wins — it's the more specific
      // signal (the "Link to a Sold Lead" picker isn't scoped to the
      // pipeline the Add Opportunity form was opened from, so a selected
      // lead could belong to a different product than the caller's leadType).
      leadType: lead?.leadType ?? (isLeadType(leadType) ? leadType : null),
      pipelineStageId,
      annualPremium,
      monthlyPremium: monthlyPremium ?? null,
      coverageAmount: coverageAmount ?? null,
      policyNumber: policyNumber?.trim() || null,
      effectiveDate: parsedEffectiveDate,
      beneficiaryName: beneficiaryName?.trim() || null,
      beneficiaryRelationship: beneficiaryRelationship?.trim() || null,
      status: resolvedStatus,
      issuedAt: resolvedStatus === "ISSUED" ? now : null,
      carrierPlanId: resolvedCarrierPlanId,
      commissionAmount,
    },
  });

  await db.policyStatusHistory.create({
    data: {
      policyId: policy.id,
      fromStatus: null,
      toStatus: resolvedStatus,
      changedById: guard.session.user.id,
    },
  });
  if (guard.session.user.id) {
    await checkAndAwardGoals(guard.session.user.id);
    await checkAndAwardIssuedPremiumMilestones(guard.session.user.id);
    await checkAndAlertPromotionThreshold(guard.session.user.id);
  }

  // Submitting a policy off a lead is what actually moves that opportunity
  // from the Lead pipeline to the Client pipeline — the lead itself needs
  // to transition to Sold here too, not just the new Policy row, or it'd
  // keep sitting in both pipelines at once. A lead reached via "Link to a
  // Sold Lead" is already Sold/archived, so this is a harmless no-op for
  // it; a lead Book of Business just popped this form open for (marked
  // Sold but not yet submitted) actually leaves the Lead pipeline here.
  if (lead) {
    const leadStageId = await stageIdForSystemKey("LEAD", "SOLD");
    await db.lead.update({
      where: { id: lead.id },
      data: {
        ...computeVaultAwareStatusUpdate("SOLD", lead, guard.session.user.id),
        ...(leadStageId ? { pipelineStageId: leadStageId } : {}),
      },
    });
  }

  if (guard.session.user.id) {
    await createAnnualReviewEvent({
      ownerId: guard.session.user.id,
      policyId: policy.id,
      clientName: policy.clientName,
      submittedAt: policy.submittedAt,
    });
  }

  await postDailySaleAnnouncement({
    agentName:
      guard.session.user.name ?? guard.session.user.email ?? "An agent",
    annualPremium,
    carrier: carrier.trim(),
  });

  await notifyManagerOfBigDeal(policy);
  await runPolicyCreatedAutomations(policy.id);

  return NextResponse.json({ policy }, { status: 201 });
}
