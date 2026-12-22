import { NextResponse } from "next/server";
import { startOfMonth } from "date-fns";
import { requireAdminOrManager } from "@/lib/apiAuth";
import { db } from "@/lib/db";
import { getFullDownlineIds } from "@/lib/orgTree";

/** One shared Hierarchy tree for both admin and manager: admin gets
 *  everyone; a manager gets their FULL downline (every level, not just
 *  direct reports) — never their own row, so the client naturally renders
 *  their direct reports as the tree's roots. Each node carries its comp
 *  level, resident state, NPN, phone and account-created-at (tenure)
 *  alongside this-month submitted/issued production inline, computed in
 *  one batched query rather than one per agent. */
export async function GET() {
  const guard = await requireAdminOrManager();
  if ("error" in guard) return guard.error;

  const isAdmin = guard.session.user.role === "ADMIN";

  const users = isAdmin
    ? await db.user.findMany({
        where: { role: { in: ["ADMIN", "MANAGER", "AGENT"] } },
        select: {
          id: true,
          name: true,
          email: true,
          role: true,
          managerId: true,
          compLevel: true,
          active: true,
          residentState: true,
          npn: true,
          phone: true,
          createdAt: true,
        },
      })
    : await (async () => {
        const downlineIds = await getFullDownlineIds(guard.session.user.id);
        if (downlineIds.length === 0) return [];
        return db.user.findMany({
          where: { id: { in: downlineIds } },
          select: {
            id: true,
            name: true,
            email: true,
            role: true,
            managerId: true,
            compLevel: true,
            active: true,
            residentState: true,
            npn: true,
            phone: true,
            createdAt: true,
          },
        });
      })();

  const ids = users.map((u) => u.id);
  const monthStart = startOfMonth(new Date());
  const groups =
    ids.length > 0
      ? await db.policy.groupBy({
          by: ["agentId", "status"],
          where: { agentId: { in: ids }, submittedAt: { gte: monthStart } },
          _sum: { annualPremium: true },
          _count: { _all: true },
        })
      : [];

  type Metrics = { submittedAP: number; submittedCount: number; issuedAP: number; issuedCount: number };
  const metricsByAgent = new Map<string, Metrics>();
  for (const g of groups) {
    if (!g.agentId) continue;
    const m: Metrics = metricsByAgent.get(g.agentId) ?? { submittedAP: 0, submittedCount: 0, issuedAP: 0, issuedCount: 0 };
    const ap = Number(g._sum.annualPremium ?? 0);
    m.submittedAP += ap;
    m.submittedCount += g._count._all;
    if (g.status === "ISSUED") {
      m.issuedAP += ap;
      m.issuedCount += g._count._all;
    }
    metricsByAgent.set(g.agentId, m);
  }

  const nodes = users.map((u) => ({
    ...u,
    metrics: metricsByAgent.get(u.id) ?? { submittedAP: 0, submittedCount: 0, issuedAP: 0, issuedCount: 0 },
  }));

  return NextResponse.json({ nodes, viewerIsAdmin: isAdmin });
}
