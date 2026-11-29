import { NextRequest, NextResponse } from "next/server";
import Papa from "papaparse";
import { format } from "date-fns";
import { requireAnyRole } from "@/lib/apiAuth";
import { db } from "@/lib/db";
import { isLeadType } from "@/lib/leadType";
import { LEAD_STATUS_LABELS } from "@/lib/leadStatus";
import {
  leadFilterGroupToWhere,
  policyFilterGroupToWhere,
  type BobFilterGroup,
  type BobLeadFilterField,
  type BobPolicyFilterField,
} from "@/lib/bobFilters";
import { formatPhone } from "@/lib/formatPhone";
import { PipelinePhase, Prisma } from "@prisma/client";

const PHASES: PipelinePhase[] = ["LEAD", "CLIENT"];

// Mirrors PolicySubmitForm.tsx / BobFiltersDrawer.tsx's own copy of these
// labels — the Prisma enum's 3 values rarely change, so a shared constant
// isn't worth the indirection over this small, already-duplicated map.
const POLICY_STATUS_LABELS: Record<string, string> = {
  SUBMITTED: "Submitted",
  ISSUED: "Issued",
  CHARGEBACK: "Chargeback",
};

// The Book of Business list view's own "Export" button — same shape as
// the Contacts page's GET /api/agent/leads/export: an optional `ids` param
// exports exactly those rows (the current selection), otherwise every row
// matching the active phase/leadType/filters exports in full.
export async function GET(req: NextRequest) {
  const guard = await requireAnyRole();
  if ("error" in guard) return guard.error;
  const agentId = guard.session.user.id;

  const { searchParams } = new URL(req.url);
  const phase = searchParams.get("phase") as PipelinePhase | null;
  const leadType = searchParams.get("leadType");
  const ids = searchParams.get("ids")?.split(",").filter(Boolean) ?? null;

  if (!phase || !PHASES.includes(phase)) {
    return NextResponse.json({ error: "A valid phase is required." }, { status: 400 });
  }
  if (!leadType || !isLeadType(leadType)) {
    return NextResponse.json({ error: "A valid leadType is required." }, { status: 400 });
  }

  const filtersParam = searchParams.get("filters");
  let filterGroup: BobFilterGroup<BobLeadFilterField | BobPolicyFilterField> | null = null;
  if (filtersParam) {
    try {
      filterGroup = JSON.parse(filtersParam);
    } catch {
      return NextResponse.json({ error: "Invalid filters" }, { status: 400 });
    }
  }

  if (phase === "LEAD") {
    const where: Prisma.LeadWhereInput = ids
      ? { id: { in: ids }, assignedAgentId: agentId }
      : (() => {
          const baseWhere: Prisma.LeadWhereInput = { leadType, assignedAgentId: agentId };
          const extraWhere = leadFilterGroupToWhere(
            filterGroup as BobFilterGroup<BobLeadFilterField> | null,
          );
          return extraWhere ? { AND: [baseWhere, extraWhere] } : baseWhere;
        })();

    const leads = await db.lead.findMany({
      where,
      orderBy: { updatedAt: "desc" },
      include: { pipelineStage: { select: { name: true } } },
    });

    const csv = Papa.unparse(
      leads.map((lead) => ({
        "Lead Number": lead.leadNumber ?? "",
        "First Name": lead.firstName,
        "Last Name": lead.lastName,
        Phone: formatPhone(lead.phone),
        State: lead.state,
        City: lead.city ?? "",
        Age: lead.age ?? "",
        Status: lead.pipelineStage?.name ?? LEAD_STATUS_LABELS[lead.status],
        Employer: lead.employer ?? "",
        "Mortgage Lender": lead.mortgageLender ?? "",
        "Mortgage Amount": lead.mortgageAmount ?? "",
        Email: lead.email ?? "",
        "Created Date": format(lead.createdAt, "MM/dd/yyyy"),
        "Last Activity Date": format(lead.updatedAt, "MM/dd/yyyy"),
      })),
    );

    return csvResponse(csv, "leads");
  }

  const where: Prisma.PolicyWhereInput = ids
    ? { id: { in: ids }, agentId }
    : (() => {
        const baseWhere: Prisma.PolicyWhereInput = { leadType, agentId };
        const extraWhere = policyFilterGroupToWhere(
          filterGroup as BobFilterGroup<BobPolicyFilterField> | null,
        );
        return extraWhere ? { AND: [baseWhere, extraWhere] } : baseWhere;
      })();

  const policies = await db.policy.findMany({
    where,
    orderBy: { updatedAt: "desc" },
    include: { pipelineStage: { select: { name: true } } },
  });

  const csv = Papa.unparse(
    policies.map((policy) => ({
      "Client Name": policy.clientName,
      Phone: policy.clientPhone ? formatPhone(policy.clientPhone) : "",
      State: policy.state ?? "",
      Carrier: policy.carrier,
      Product: policy.product ?? "",
      "Policy Number": policy.policyNumber ?? "",
      Status: policy.pipelineStage?.name ?? POLICY_STATUS_LABELS[policy.status] ?? policy.status,
      "Annual Premium": policy.annualPremium.toString(),
      "Monthly Premium": policy.monthlyPremium?.toString() ?? "",
      Commission: policy.commissionAmount?.toString() ?? "",
      "Effective Date": policy.effectiveDate ? format(policy.effectiveDate, "MM/dd/yyyy") : "",
      "Submitted Date": format(policy.submittedAt, "MM/dd/yyyy"),
      "Issued Date": policy.issuedAt ? format(policy.issuedAt, "MM/dd/yyyy") : "",
      "Follow Up Date": policy.followUpAt ? format(policy.followUpAt, "MM/dd/yyyy") : "",
      "Beneficiary Name": policy.beneficiaryName ?? "",
      "Beneficiary Relationship": policy.beneficiaryRelationship ?? "",
    })),
  );

  return csvResponse(csv, "clients");
}

function csvResponse(csv: string, label: string) {
  const filename = `${label}-${format(new Date(), "yyyy-MM-dd")}.csv`;
  return new NextResponse(csv, {
    headers: {
      "Content-Type": "text/csv; charset=utf-8",
      "Content-Disposition": `attachment; filename="${filename}"`,
    },
  });
}
