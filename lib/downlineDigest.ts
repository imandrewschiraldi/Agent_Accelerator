import { subDays } from "date-fns";
import { db } from "@/lib/db";
import { sendPushToUser } from "@/lib/push";

const DIGEST_WINDOW_DAYS = 7;

/** Weekly summary to every manager: how many of their direct reports (not
 *  a full downline rollup — same "direct reports only" rule as the Agency
 *  Dashboard's My Team toggle) actually submitted a policy in the last 7
 *  days, and who didn't. Fires one Notification + push per manager who
 *  has at least one direct report; a manager with none is skipped rather
 *  than sent an empty digest. */
export async function runDownlineActivationDigest(now: Date = new Date()) {
  const since = subDays(now, DIGEST_WINDOW_DAYS);

  const managers = await db.user.findMany({
    where: { role: "MANAGER", active: true },
    select: { id: true },
  });

  let sent = 0;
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
  }

  return { sent };
}
