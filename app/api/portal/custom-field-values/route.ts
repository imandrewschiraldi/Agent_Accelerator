import { NextRequest, NextResponse } from "next/server";
import { requireAnyRole } from "@/lib/apiAuth";
import { db } from "@/lib/db";
import { agentHasVaultAccess } from "@/lib/vault";

// Checks the same access a viewer already has to see this Lead/Policy's
// other record-detail sections (Activity Timeline, Tasks) — admin, the
// assigned agent, or (leads only) anyone with vault access to a still-
// shared lead. Returns the record's own phase so callers can filter which
// CustomFieldDefinitions apply, or null if access is denied/not found.
async function resolveScope(
  isAdmin: boolean,
  userId: string,
  leadId: string | null,
  policyId: string | null,
): Promise<{ phase: "LEAD" | "CLIENT" } | null> {
  if (leadId) {
    const lead = await db.lead.findUnique({
      where: { id: leadId },
      select: { assignedAgentId: true, isVaulted: true },
    });
    if (!lead) return null;
    const canView =
      isAdmin ||
      lead.assignedAgentId === userId ||
      (lead.isVaulted && (await agentHasVaultAccess(userId)));
    return canView ? { phase: "LEAD" } : null;
  }
  const policy = await db.policy.findUnique({
    where: { id: policyId! },
    select: { agentId: true },
  });
  if (!policy) return null;
  return isAdmin || policy.agentId === userId ? { phase: "CLIENT" } : null;
}

export async function GET(req: NextRequest) {
  const guard = await requireAnyRole();
  if ("error" in guard) return guard.error;
  const isAdmin = guard.session.user.role === "ADMIN";
  const userId = guard.session.user.id;

  const { searchParams } = new URL(req.url);
  const leadId = searchParams.get("leadId");
  const policyId = searchParams.get("policyId");
  if (!leadId && !policyId) {
    return NextResponse.json(
      { error: "A leadId or policyId is required." },
      { status: 400 },
    );
  }

  const scope = await resolveScope(isAdmin, userId, leadId, policyId);
  if (!scope) {
    return NextResponse.json({ error: "Record not found" }, { status: 404 });
  }

  const [definitions, values] = await Promise.all([
    db.customFieldDefinition.findMany({
      where: { phase: scope.phase },
      orderBy: { order: "asc" },
    }),
    db.customFieldValue.findMany({
      where: leadId ? { leadId } : { policyId },
    }),
  ]);
  const valueByFieldId = new Map(values.map((v) => [v.fieldId, v.value]));

  return NextResponse.json({
    fields: definitions.map((d) => ({
      id: d.id,
      name: d.name,
      type: d.type,
      options: d.options,
      value: valueByFieldId.get(d.id) ?? null,
    })),
  });
}

export async function PATCH(req: NextRequest) {
  const guard = await requireAnyRole();
  if ("error" in guard) return guard.error;
  const isAdmin = guard.session.user.role === "ADMIN";
  const userId = guard.session.user.id;

  const body = await req.json().catch(() => null);
  const fieldId = typeof body?.fieldId === "string" ? body.fieldId : "";
  const leadId = typeof body?.leadId === "string" ? body.leadId : null;
  const policyId = typeof body?.policyId === "string" ? body.policyId : null;
  const value =
    body?.value === null || body?.value === undefined ? null : String(body.value);

  if (!fieldId || (!leadId && !policyId) || (leadId && policyId)) {
    return NextResponse.json(
      { error: "fieldId and exactly one of leadId/policyId are required." },
      { status: 400 },
    );
  }

  const scope = await resolveScope(isAdmin, userId, leadId, policyId);
  if (!scope) {
    return NextResponse.json({ error: "Record not found" }, { status: 404 });
  }

  const field = await db.customFieldDefinition.findUnique({ where: { id: fieldId } });
  if (!field || field.phase !== scope.phase) {
    return NextResponse.json({ error: "Invalid field" }, { status: 400 });
  }

  const normalizedValue = value === "" ? null : value;

  const updated = await db.customFieldValue.upsert({
    where: leadId
      ? { fieldId_leadId: { fieldId, leadId } }
      : { fieldId_policyId: { fieldId, policyId: policyId! } },
    create: { fieldId, leadId, policyId, value: normalizedValue },
    update: { value: normalizedValue },
  });

  return NextResponse.json({ value: updated.value });
}
