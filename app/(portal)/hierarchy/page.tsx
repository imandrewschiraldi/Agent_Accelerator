import { redirect } from "next/navigation";
import { Suspense } from "react";
import { auth } from "@/lib/auth";
import { db } from "@/lib/db";
import { agentStatusRank } from "@/lib/agentStatus";
import { TeamClient } from "@/components/portal/TeamClient";

export const dynamic = "force-dynamic";

export default async function HierarchyPage() {
  const session = await auth();
  if (session?.user.role !== "ADMIN" && session?.user.role !== "MANAGER") {
    redirect("/overview");
  }

  const isAdmin = session.user.role === "ADMIN";

  const agents = isAdmin
    ? await db.user.findMany({
        where: { role: { in: ["AGENT", "ADMIN"] } },
        select: {
          id: true,
          name: true,
          email: true,
          role: true,
          licensedStates: true,
          active: true,
          compLevel: true,
          vaultEnabled: true,
          vaultAccessStartedAt: true,
          assignmentEnabled: true,
          agencyDashboardEnabled: true,
          recruitingRadarEnabled: true,
          onFreeLeads: true,
          passwordHash: true,
          createdAt: true,
          _count: { select: { assignedLeads: true } },
        },
      })
    : null;

  const initialAgents = agents
    ? agents
        .map((a) => ({
          id: a.id,
          name: a.name,
          email: a.email,
          role: a.role,
          licensedStates: a.licensedStates,
          active: a.active,
          compLevel: a.compLevel,
          vaultEnabled: a.vaultEnabled,
          vaultAccessStartedAt: a.vaultAccessStartedAt ? a.vaultAccessStartedAt.toISOString() : null,
          assignmentEnabled: a.assignmentEnabled,
          agencyDashboardEnabled: a.agencyDashboardEnabled,
          recruitingRadarEnabled: a.recruitingRadarEnabled,
          onFreeLeads: a.onFreeLeads,
          inviteAccepted: a.passwordHash !== null,
          leadCount: a._count.assignedLeads,
          createdAt: a.createdAt.toISOString(),
        }))
        .sort((a, b) => {
          const rank = agentStatusRank(a);
          const diff = rank - agentStatusRank(b);
          return diff !== 0 ? diff : a.name.localeCompare(b.name);
        })
    : null;

  return (
    <Suspense>
      <TeamClient isAdmin={isAdmin} currentUserId={session.user.id} initialAgents={initialAgents} />
    </Suspense>
  );
}
