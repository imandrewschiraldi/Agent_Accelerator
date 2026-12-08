import { auth } from "@/lib/auth";
import { db } from "@/lib/db";
import { AgentsPanel } from "@/components/admin/AgentsPanel";
import { agentStatusRank } from "@/lib/agentStatus";

export const dynamic = "force-dynamic";

export default async function AgentsPage() {
  const session = await auth();
  const agents = await db.user.findMany({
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
  });

  return (
    <div>
      <h1 className="mb-10 text-2xl font-extrabold tracking-wide text-white uppercase">Agents</h1>
      <AgentsPanel
        currentUserId={session?.user.id ?? null}
        initialAgents={agents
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
          })}
      />
    </div>
  );
}
