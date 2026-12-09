import { subDays } from "date-fns";
import { db } from "@/lib/db";
import { sendPushToUser } from "@/lib/push";
import { notifyAllAdmins } from "@/lib/adminNotify";

const DIGEST_WINDOW_DAYS = 7;

/** Weekly summary to anyone who personally has direct reports — not just
 *  role=MANAGER. An admin can also personally run a downline (same as the
 *  Hierarchy page allows), so they get this too for their own direct
 *  reports. Reports how many direct reports (not a full downline rollup —
 *  same "direct reports only" rule as the Agency Dashboard's My Team
 *  toggle) actually submitted a policy in the last 7 days, and who didn't.
 *  Fires one Notification + push per qualifying user; anyone with no
 *  direct reports is skipped rather than sent an empty digest. */
export async function runDownlineActivationDigest(now: Date = new Date()) {
  const since = subDays(now, DIGEST_WINDOW_DAYS);

  const managerIdRows = await db.user.findMany({
    where: { managerId: { not: null } },
    select: { managerId: true },
    distinct: ["managerId"],
  });
  const candidateIds = [...new Set(managerIdRows.map((r) => r.managerId).filter((id): id is string => !!id))];
  const managers =
    candidateIds.length > 0
      ? await db.user.findMany({ where: { id: { in: candidateIds }, active: true }, select: { id: true, name: true } })
      : [];

  let sent = 0;
  const teamSummaries: { managerName: string; active: number; total: number }[] = [];

  for (const manager of managers) {
    const downline = await db.user.findMany({
      where: { managerId: manager.id, role: "AGENT" },
      select: { id: true, name: true },
    });
    if (downline.length === 0) continue;

    const writers = await db.policy.findMany({
      where: { agentId: { in: downline.map((a) => a.id) }, submittedAt: { gte: since } },
      select: { agentId: true },
      distinct: ["agentId"],
    });
    const writerIds = new Set(writers.map((w) => w.agentId));
    const zeroProduction = downline.filter((a) => !writerIds.has(a.id)).map((a) => a.name);

    await db.notification.create({
      data: {
        userId: manager.id,
        type: "DOWNLINE_DIGEST",
        payload: {
          count: writerIds.size,
          totalAgents: downline.length,
          zeroProductionNames: zeroProduction,
        },
      },
    });
    await sendPushToUser(manager.id, {
      title: "Weekly Downline Digest",
      body: `${writerIds.size} of ${downline.length} agents on your team submitted business this week.`,
      url: "/hierarchy",
    });
    sent++;
    teamSummaries.push({ managerName: manager.name, active: writerIds.size, total: downline.length });
  }

  // A separate agency-wide rollup across every team, for admin — distinct
  // from the per-team digest above (which an admin only gets personally if
  // they themselves have direct reports).
  if (teamSummaries.length > 0) {
    const totalActive = teamSummaries.reduce((sum, t) => sum + t.active, 0);
    const totalAgents = teamSummaries.reduce((sum, t) => sum + t.total, 0);
    const body = `${totalActive} of ${totalAgents} agents agency-wide submitted business this week, across ${teamSummaries.length} team${teamSummaries.length === 1 ? "" : "s"}.`;
    await notifyAllAdmins(
      "AGENCY_DIGEST",
      { count: totalActive, totalAgents, teams: teamSummaries },
      { title: "Weekly Agency Digest", body, url: "/hierarchy" },
    );
  }

  return { sent };
}
