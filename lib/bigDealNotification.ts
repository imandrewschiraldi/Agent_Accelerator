import { db } from "@/lib/db";
import { sendPushToUser } from "@/lib/push";
import type { Policy } from "@prisma/client";

// Annual premium at or above this amount counts as a "big deal" worth
// flagging to the submitting agent's manager — a fixed threshold, not
// admin-configurable (same convention as lib/staleStageFollowup.ts's own
// STALE_STAGE_DAYS) rather than a settings UI for one number.
export const BIG_DEAL_PREMIUM_THRESHOLD = 5000;

/** One of this app's 3 specific hardcoded automations: when a just-submitted
 *  policy's annual premium clears BIG_DEAL_PREMIUM_THRESHOLD, the submitting
 *  agent's manager (User.managerId) gets an in-app Notification + push, the
 *  same way lib/assignment.ts notifies an agent of newly assigned leads. A
 *  no-op for an agentless policy or an agent with no manager set — there's
 *  no one to notify. */
export async function notifyManagerOfBigDeal(policy: Policy) {
  if (!policy.agentId || Number(policy.annualPremium) < BIG_DEAL_PREMIUM_THRESHOLD) return;

  const agent = await db.user.findUnique({
    where: { id: policy.agentId },
    select: { name: true, email: true, managerId: true },
  });
  if (!agent?.managerId) return;

  const agentName = agent.name ?? agent.email ?? "An agent";
  const annualPremium = Number(policy.annualPremium);

  await db.notification.create({
    data: {
      userId: agent.managerId,
      type: "BIG_DEAL_SUBMITTED",
      payload: { agentName, clientName: policy.clientName, annualPremium },
    },
  });

  await sendPushToUser(agent.managerId, {
    title: "Big Deal Submitted",
    body: `${agentName} just submitted a $${annualPremium.toLocaleString()} AP policy for ${policy.clientName}`,
    url: "/agent/book-of-business",
  });
}
