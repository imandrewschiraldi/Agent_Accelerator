import { db } from "@/lib/db";

/** Can the signed-in admin/manager view or edit this agent's Hierarchy
 *  drill-down? Admin: anyone. Manager: only their own direct reports (not
 *  a full downline rollup through sub-managers) — same "direct reports
 *  only" rule the Agency Dashboard's My Team toggle already uses. */
export async function canAccessHierarchyAgent(
  viewerId: string,
  viewerRole: "ADMIN" | "MANAGER" | "AGENT",
  targetAgentId: string,
): Promise<boolean> {
  if (viewerRole === "ADMIN") return true;
  if (viewerRole !== "MANAGER") return false;
  const target = await db.user.findUnique({ where: { id: targetAgentId }, select: { managerId: true } });
  return target?.managerId === viewerId;
}
