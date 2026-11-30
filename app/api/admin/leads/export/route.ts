import { NextRequest, NextResponse } from "next/server";
import Papa from "papaparse";
import { format } from "date-fns";
import { requireAdmin } from "@/lib/apiAuth";
import { db } from "@/lib/db";
import {
  LEAD_STATUSES,
  LEAD_STATUS_LABELS,
  LeadStatus,
} from "@/lib/leadStatus";
import { isLeadType } from "@/lib/leadType";
import { resolveLeadTypeLabel } from "@/lib/agencyOptions";
import { getStageTarget } from "@/lib/pipelineSync";
import { formatPhone } from "@/lib/formatPhone";
import { formatDob } from "@/lib/formatDob";
import { Prisma } from "@prisma/client";

export async function GET(req: NextRequest) {
  const guard = await requireAdmin();
  if ("error" in guard) return guard.error;

  const { searchParams } = new URL(req.url);
  const state = searchParams.get("state");
  const statesParam = searchParams.get("states");
  const states = statesParam
    ? statesParam.split(",").filter(Boolean)
    : undefined;
  const status = searchParams.get("status") as LeadStatus | null;
  const pipelineStageId = searchParams.get("pipelineStageId");
  const leadType = searchParams.get("leadType");
  const agentId = searchParams.get("agentId");
  const unassignedOnly = searchParams.get("unassignedOnly") === "true";
  const archivedParam = searchParams.get("archived");
  const isVaultedParam = searchParams.get("isVaulted");
  const vaultOriginParam = searchParams.get("vaultOrigin");

  const where: Prisma.LeadWhereInput =
    archivedParam === "any" ? {} : { isArchived: archivedParam === "true" };

  if (states && states.length > 0) where.state = { in: states };
  else if (state) where.state = state;
  // Mirrors /api/admin/leads' own stage resolution — the Export CSV button
  // sends whatever All Leads is currently filtered to, which is now a
  // PipelineStage id rather than the legacy status enum (see
  // AllLeadsPanel's buildFilterParams).
  if (pipelineStageId) {
    const target = await getStageTarget(pipelineStageId);
    if (!target || target.phase !== "LEAD") {
      return NextResponse.json({ error: "Invalid stage" }, { status: 400 });
    }
    where.OR = target.systemKey
      ? [
          { pipelineStageId },
          { pipelineStageId: null, status: target.systemKey as LeadStatus },
        ]
      : [{ pipelineStageId }];
  } else if (status && LEAD_STATUSES.includes(status)) {
    where.status = status;
  }
  if (leadType && isLeadType(leadType)) where.leadType = leadType;
  if (unassignedOnly) where.assignedAgentId = null;
  else if (agentId) where.assignedAgentId = agentId;
  if (isVaultedParam === "true" || isVaultedParam === "false")
    where.isVaulted = isVaultedParam === "true";
  if (vaultOriginParam === "true" || vaultOriginParam === "false")
    where.vaultOrigin = vaultOriginParam === "true";

  const leads = await db.lead.findMany({
    where,
    // Grouped by state first so a multi-state export reads as one block
    // per state rather than every state's leads interleaved by date.
    orderBy:
      states && states.length > 1
        ? [{ state: "asc" }, { createdAt: "desc" }]
        : { createdAt: "desc" },
    include: {
      assignedAgent: { select: { name: true } },
      pipelineStage: { select: { name: true } },
      leadTypeOption: { select: { label: true } },
    },
  });

  const csv = Papa.unparse(
    leads.map((lead) => ({
      "Lead Number": lead.leadNumber ?? "",
      "Date Added": format(lead.createdAt, "MM/dd/yyyy"),
      "First Name": lead.firstName,
      "Last Name": lead.lastName,
      Phone: formatPhone(lead.phone),
      State: lead.state,
      "Date of Birth": formatDob(lead.dateOfBirth),
      "Lead Type": resolveLeadTypeLabel(lead) ?? "",
      Status: lead.pipelineStage?.name ?? LEAD_STATUS_LABELS[lead.status],
      "Assigned Agent": lead.assignedAgent?.name ?? "Unassigned",
      Vault: lead.isVaulted ? "Yes" : "No",
      Archived: lead.isArchived ? "Yes" : "No",
      Email: lead.email ?? "",
      Address: lead.address ?? "",
      Zip: lead.zip ?? "",
      County: lead.county ?? "",
      Beneficiary: lead.beneficiary ?? "",
      "Beneficiary Relationship": lead.beneficiaryRelationship ?? "",
      Gender: lead.gender ?? "",
      "Marital Status": lead.maritalStatus ?? "",
      Height: lead.height ?? "",
      Weight: lead.weight ?? "",
      "Tobacco Use":
        lead.tobaccoUse == null ? "" : lead.tobaccoUse ? "Yes" : "No",
      Occupation: lead.occupation ?? "",
      Income: lead.income ?? "",
      "Existing Coverage": lead.existingCoverage ?? "",
      "Coverage Requested": lead.coverageAmountRequested ?? "",
      "Military Branch": lead.militaryBranch ?? "",
      "Source Notes": lead.vendorNotes ?? "",
    })),
  );

  const stateLabel =
    states && states.length > 0
      ? states.length <= 5
        ? `-${states.join("_")}`
        : `-${states.length}-states`
      : state
        ? `-${state}`
        : "";
  const filename = `leads${stateLabel}${unassignedOnly ? "-unassigned" : ""}-${format(new Date(), "yyyy-MM-dd")}.csv`;

  return new NextResponse(csv, {
    headers: {
      "Content-Type": "text/csv; charset=utf-8",
      "Content-Disposition": `attachment; filename="${filename}"`,
    },
  });
}
