import { NextRequest, NextResponse } from "next/server";
import { requireAdmin } from "@/lib/apiAuth";
import { db } from "@/lib/db";
import { isPipelineStageColorToken } from "@/lib/pipelineStageColors";
import { computeVaultAwareStatusUpdate, shouldLogContact } from "@/lib/vault";
import { logStageChanges } from "@/lib/pipelineSync";
import type { LeadStatus } from "@/lib/leadStatus";
import type { PolicyStatus } from "@prisma/client";

const MAX_NAME = 60;

// Renaming/recoloring is allowed on every stage, system ones included (an
// admin can relabel "Not Interested" or change its color) — only the
// systemKey itself is immutable, and it's never accepted here.
export async function PATCH(
  req: NextRequest,
  { params }: { params: Promise<{ id: string }> },
) {
  const guard = await requireAdmin();
  if ("error" in guard) return guard.error;

  const { id } = await params;
  const existing = await db.pipelineStage.findUnique({ where: { id } });
  if (!existing) {
    return NextResponse.json({ error: "Stage not found" }, { status: 404 });
  }

  const body = await req.json().catch(() => null);
  const data: { name?: string; colorToken?: string; isLostStage?: boolean } = {};

  if (typeof body?.name === "string") {
    const name = body.name.trim().slice(0, MAX_NAME);
    if (!name)
      return NextResponse.json({ error: "Name is required." }, { status: 400 });
    data.name = name;
  }
  if (typeof body?.colorToken === "string") {
    if (!isPipelineStageColorToken(body.colorToken)) {
      return NextResponse.json(
        { error: "A valid color is required." },
        { status: 400 },
      );
    }
    data.colorToken = body.colorToken;
  }
  if (typeof body?.isLostStage === "boolean") {
    data.isLostStage = body.isLostStage;
  }

  const stage = await db.pipelineStage.update({ where: { id }, data });
  return NextResponse.json({ stage });
}

// A system stage (systemKey set) backs real business logic — the Vault
// state machine, Hall of Fame, the Leaderboard — and can never be removed,
// only relabeled/recolored/reordered above. Only purely organizational
// stages an admin added themselves can be deleted.
//
// Deleting a stage that still has leads/policies sitting on it would
// otherwise silently null out every one of their pipelineStageId values
// (see Lead.pipelineStage / Policy.pipelineStage's onDelete: SetNull) —
// they'd vanish from every Book of Business column with no record of
// where they went. So a stage with records on it can't be deleted without
// the admin picking a replacement stage (`reassignTo`) to move them onto
// first; passing none back just returns the affected counts so the UI can
// prompt for one.
export async function DELETE(
  req: NextRequest,
  { params }: { params: Promise<{ id: string }> },
) {
  const guard = await requireAdmin();
  if ("error" in guard) return guard.error;
  const adminId = guard.session.user.id;

  const { id } = await params;
  const existing = await db.pipelineStage.findUnique({ where: { id } });
  if (!existing) {
    return NextResponse.json({ error: "Stage not found" }, { status: 404 });
  }
  if (existing.systemKey) {
    return NextResponse.json(
      { error: "This stage is required and can't be deleted." },
      { status: 400 },
    );
  }

  const [leadCount, policyCount] = await Promise.all([
    db.lead.count({ where: { pipelineStageId: id } }),
    db.policy.count({ where: { pipelineStageId: id } }),
  ]);
  const affectedCount = leadCount + policyCount;

  const { searchParams } = new URL(req.url);
  const reassignTo = searchParams.get("reassignTo");

  if (affectedCount > 0 && !reassignTo) {
    return NextResponse.json(
      {
        error: `${affectedCount} ${affectedCount === 1 ? "record is" : "records are"} still on this stage.`,
        requiresReassignment: true,
        affectedCount,
        leadCount,
        policyCount,
      },
      { status: 409 },
    );
  }

  if (reassignTo) {
    const target = await db.pipelineStage.findUnique({ where: { id: reassignTo } });
    if (!target || target.phase !== existing.phase || target.id === existing.id) {
      return NextResponse.json({ error: "Invalid replacement stage." }, { status: 400 });
    }

    if (existing.phase === "LEAD" && leadCount > 0) {
      const leads = await db.lead.findMany({
        where: { pipelineStageId: id },
        select: { id: true, pipelineStageId: true, assignedAgentId: true },
      });
      const effectiveStatus = target.systemKey as LeadStatus | null;

      await db.$transaction(
        leads.map((lead) =>
          db.lead.update({
            where: { id: lead.id },
            data: {
              pipelineStageId: target.id,
              // Every lead that reached a pipeline stage already has an
              // assignedAgentId — see opportunities/route.ts's own comment
              // on why the vault-exit branch can never fire here.
              ...(effectiveStatus && lead.assignedAgentId
                ? computeVaultAwareStatusUpdate(
                    effectiveStatus,
                    { isVaulted: false },
                    lead.assignedAgentId,
                  )
                : {}),
            },
          }),
        ),
      );

      if (effectiveStatus && shouldLogContact(effectiveStatus)) {
        await db.contactLogEntry.createMany({
          data: leads
            .filter((l) => l.assignedAgentId)
            .map((l) => ({ leadId: l.id, agentId: l.assignedAgentId!, status: effectiveStatus })),
        });
      }

      await logStageChanges(
        target.id,
        adminId,
        leads.map((l) => ({ leadId: l.id, fromStageId: l.pipelineStageId })),
      );
    }

    if (existing.phase === "CLIENT" && policyCount > 0) {
      const policies = await db.policy.findMany({
        where: { pipelineStageId: id },
        select: { id: true, status: true, issuedAt: true, pipelineStageId: true },
      });
      const effectiveStatus = target.systemKey as PolicyStatus | null;

      await db.$transaction(
        policies.map((policy) =>
          db.policy.update({
            where: { id: policy.id },
            data: {
              pipelineStageId: target.id,
              ...(effectiveStatus
                ? {
                    status: effectiveStatus,
                    issuedAt:
                      effectiveStatus === "ISSUED" ? (policy.issuedAt ?? new Date()) : policy.issuedAt,
                  }
                : {}),
            },
          }),
        ),
      );

      const changed = effectiveStatus ? policies.filter((p) => p.status !== effectiveStatus) : [];
      if (changed.length > 0 && effectiveStatus) {
        await db.policyStatusHistory.createMany({
          data: changed.map((p) => ({
            policyId: p.id,
            fromStatus: p.status,
            toStatus: effectiveStatus,
            changedById: adminId,
          })),
        });
      }

      await logStageChanges(
        target.id,
        adminId,
        policies.map((p) => ({ policyId: p.id, fromStageId: p.pipelineStageId })),
      );
    }
  }

  await db.pipelineStage.delete({ where: { id } });
  return NextResponse.json({ ok: true, reassigned: affectedCount });
}
