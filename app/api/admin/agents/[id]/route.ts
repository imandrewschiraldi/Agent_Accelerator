import { NextRequest, NextResponse } from "next/server";
import { requireAdmin } from "@/lib/apiAuth";
import { db } from "@/lib/db";
import { logCommissionLevelChange } from "@/lib/commissionLevelHistory";

export async function PATCH(req: NextRequest, { params }: { params: Promise<{ id: string }> }) {
  const guard = await requireAdmin();
  if ("error" in guard) return guard.error;

  const { id } = await params;
  const body = await req.json();
  const {
    name,
    licensedStates,
    active,
    compLevel,
    vaultEnabled,
    restartVaultAccess,
    assignmentEnabled,
    agencyDashboardEnabled,
    recruitingRadarEnabled,
    onFreeLeads,
    f90Enroll,
  } = body as {
    name?: string;
    licensedStates?: string[];
    active?: boolean;
    compLevel?: string | null;
    vaultEnabled?: boolean;
    // Resets the 90-day Vault access window to start now, in the same
    // request as turning it back on — the server sets the timestamp itself
    // rather than trusting a client-supplied date.
    restartVaultAccess?: boolean;
    assignmentEnabled?: boolean;
    agencyDashboardEnabled?: boolean;
    recruitingRadarEnabled?: boolean;
    // Gates the 3-month hold on Promotion Threshold alerts — see the
    // field's own schema doc comment.
    onFreeLeads?: boolean;
    // true enrolls (server sets f90EnrolledAt to now, same reasoning as
    // restartVaultAccess above), false un-enrolls (clears it, hiding the
    // F90 tab) — f90CompletedSteps is left alone either way, so
    // re-enrolling later doesn't lose prior progress.
    f90Enroll?: boolean;
  };

  // Deactivating yourself would lock you out immediately (login rejects
  // inactive users) — blocked regardless of role, since an admin who also
  // produces can now appear in this same list.
  if (active === false && id === guard.session.user.id) {
    return NextResponse.json({ error: "You can't deactivate your own account." }, { status: 400 });
  }

  const existing = compLevel !== undefined ? await db.user.findUnique({ where: { id }, select: { compLevel: true } }) : null;

  const agent = await db.user.update({
    where: { id, role: { in: ["AGENT", "ADMIN"] } },
    data: {
      ...(name !== undefined ? { name } : {}),
      ...(licensedStates !== undefined ? { licensedStates: licensedStates.map((s) => s.toUpperCase()) } : {}),
      ...(active !== undefined ? { active } : {}),
      ...(compLevel !== undefined ? { compLevel } : {}),
      ...(vaultEnabled !== undefined ? { vaultEnabled } : {}),
      ...(restartVaultAccess ? { vaultEnabled: true, vaultAccessStartedAt: new Date() } : {}),
      ...(assignmentEnabled !== undefined ? { assignmentEnabled } : {}),
      ...(agencyDashboardEnabled !== undefined ? { agencyDashboardEnabled } : {}),
      ...(recruitingRadarEnabled !== undefined ? { recruitingRadarEnabled } : {}),
      ...(onFreeLeads !== undefined ? { onFreeLeads } : {}),
      ...(f90Enroll === true ? { f90EnrolledAt: new Date() } : {}),
      ...(f90Enroll === false ? { f90EnrolledAt: null } : {}),
    },
    select: {
      id: true,
      name: true,
      email: true,
      licensedStates: true,
      active: true,
      compLevel: true,
      vaultEnabled: true,
      vaultAccessStartedAt: true,
      assignmentEnabled: true,
      agencyDashboardEnabled: true,
      recruitingRadarEnabled: true,
      onFreeLeads: true,
      f90EnrolledAt: true,
      f90CompletedSteps: true,
    },
  });

  if (compLevel !== undefined && existing) {
    await logCommissionLevelChange(id, existing.compLevel, compLevel, guard.session.user.id);
  }

  return NextResponse.json({ agent });
}

export async function DELETE(_req: NextRequest, { params }: { params: Promise<{ id: string }> }) {
  const guard = await requireAdmin();
  if ("error" in guard) return guard.error;

  const { id } = await params;

  if (id === guard.session.user.id) {
    return NextResponse.json({ error: "You can't delete your own account." }, { status: 400 });
  }

  const agent = await db.user.findUnique({ where: { id } });
  if (!agent || (agent.role !== "AGENT" && agent.role !== "ADMIN")) {
    return NextResponse.json({ error: "Agent not found" }, { status: 404 });
  }
  if (agent.active) {
    return NextResponse.json({ error: "Deactivate this agent before deleting them" }, { status: 400 });
  }

  // Leads assigned to this agent fall back to unassigned (SET NULL); notes
  // they authored are kept but lose attribution (SET NULL) — deleting the
  // agent doesn't erase lead history.
  await db.user.delete({ where: { id } });

  return NextResponse.json({ deleted: true });
}
