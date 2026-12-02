import { NextRequest, NextResponse } from "next/server";
import { requireAgent } from "@/lib/apiAuth";
import { db } from "@/lib/db";
import { agentHasVaultAccess } from "@/lib/vault";
import { createClientIntakeLink } from "@/lib/clientIntakeLink";
import { Prisma } from "@prisma/client";

/** Issues a fresh secure-info link (see lib/clientIntakeLink.ts) for a lead
 *  the signed-in agent can reach — same access rule as GET /api/agent/leads/[id]
 *  (their own assignment, or Vault access). The agent copies/sends the
 *  returned URL themselves. */
export async function POST(
  _req: NextRequest,
  { params }: { params: Promise<{ id: string }> },
) {
  const guard = await requireAgent();
  if ("error" in guard) return guard.error;

  const { id } = await params;
  const agentId = guard.session.user.id;
  const canAccessVault = await agentHasVaultAccess(agentId);
  const or: Prisma.LeadWhereInput[] = [{ assignedAgentId: agentId }];
  if (canAccessVault) or.push({ isVaulted: true });

  const lead = await db.lead.findFirst({ where: { id, OR: or }, select: { id: true } });
  if (!lead) {
    return NextResponse.json({ error: "Lead not found" }, { status: 404 });
  }

  const url = await createClientIntakeLink(lead.id, agentId);
  return NextResponse.json({ url });
}
