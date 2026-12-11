import { db } from "@/lib/db";
import { getTelephonyProviderForAgent } from "@/lib/outbound/telephony";
import { isWithinCampaignWindow, isWithinLegalWindow } from "@/lib/outbound/legalWindow";
import { scheduleNextStep } from "@/lib/outbound/queue";

const DEFAULT_WINDOW = { sendStartHour: 8, sendEndHour: 21, sendDays: [0, 1, 2, 3, 4, 5, 6] };

type DispatchOutcome = {
  sent: number;
  skipped: number;
  deferred: number;
  errors: { queueItemId: string; message: string }[];
};

function startOfToday(): Date {
  const d = new Date();
  d.setUTCHours(0, 0, 0, 0);
  return d;
}

/** One dispatch pass across every agent with at least one due queue item.
 *  Call on a short recurring cron tick (see app/api/cron/outbound-send).
 *  Sends at most one item per agent per call — the cron's own tick
 *  interval is what actually paces sends within an agent's configured
 *  sendIntervalMinSec/MaxSec window, not a sleep() inside this function,
 *  since a server request holding a timer open for up to a minute isn't a
 *  pattern this app uses anywhere else. */
export async function dispatchDueOutboundMessages(): Promise<DispatchOutcome> {
  const outcome: DispatchOutcome = { sent: 0, skipped: 0, deferred: 0, errors: [] };
  const now = new Date();

  const dueAgentIds = await db.contact.findMany({
    where: { queueItems: { some: { status: "PENDING", scheduledFor: { lte: now } } } },
    select: { agentId: true },
    distinct: ["agentId"],
  });

  for (const { agentId } of dueAgentIds) {
    await dispatchForAgent(agentId, now, outcome);
  }
  return outcome;
}

async function dispatchForAgent(agentId: string, now: Date, outcome: DispatchOutcome): Promise<void> {
  const [settings, agent, lastSent, todaysSentCount] = await Promise.all([
    db.outboundAgentSettings.findUnique({ where: { userId: agentId } }),
    db.user.findUnique({ where: { id: agentId }, select: { name: true } }),
    db.communication.findFirst({
      where: { direction: "OUTBOUND", contact: { agentId } },
      orderBy: { createdAt: "desc" },
      select: { createdAt: true },
    }),
    db.communication.count({
      where: { direction: "OUTBOUND", contact: { agentId }, createdAt: { gte: startOfToday() } },
    }),
  ]);

  const dailyCap = settings?.dailySendCap ?? 150;
  if (todaysSentCount >= dailyCap) return; // cap hit for today — try again tomorrow

  const minGapMs = (settings?.sendIntervalMinSec ?? 30) * 1000;
  if (lastSent && now.getTime() - lastSent.createdAt.getTime() < minGapMs) {
    outcome.deferred++;
    return; // pacing — the next cron tick will reconsider
  }

  const provider = await getTelephonyProviderForAgent(agentId);
  if (!provider || !settings?.sendblueNumber) return; // no telephony configured for this agent yet

  const item = await db.outboundQueueItem.findFirst({
    where: { status: "PENDING", scheduledFor: { lte: now }, contact: { agentId } },
    orderBy: { scheduledFor: "asc" },
    include: {
      contact: true,
      phone: true,
      enrollment: { include: { campaign: true } },
    },
  });
  if (!item) return;

  const campaignWindow = item.enrollment?.campaign ?? DEFAULT_WINDOW;
  if (!isWithinCampaignWindow(now, item.contact.state, campaignWindow) || !isWithinLegalWindow(now, item.contact.state)) {
    outcome.deferred++;
    return;
  }

  // Defensive re-checks — the contact could have opted out or had a phone
  // invalidated any time between enrollment/queueing and this exact send.
  const optOut = await db.optOut.findFirst({ where: { phoneE164: item.phone.phoneE164 } });
  if (optOut || item.phone.status !== "ACTIVE" || item.contact.textingStatus === "OPTED_OUT") {
    await db.outboundQueueItem.update({ where: { id: item.id }, data: { status: "SKIPPED" } });
    outcome.skipped++;
    return;
  }

  try {
    const result = await provider.sendMessage({
      to: item.phone.phoneE164,
      from: settings.sendblueNumber,
      body: item.body,
      agentUserId: agentId,
    });

    await db.$transaction([
      db.outboundQueueItem.update({ where: { id: item.id }, data: { status: "SENT" } }),
      db.communication.create({
        data: {
          contactId: item.contactId,
          phoneId: item.phoneId,
          direction: "OUTBOUND",
          body: item.body,
          status: "queued",
          providerId: result.providerId,
          aiGenerated: item.kind === "AI_REPLY",
        },
      }),
      db.contact.update({
        where: { id: item.contactId },
        data: { textingStatus: "TEXTED", lastOutboundAt: now },
      }),
    ]);

    if (item.kind === "CAMPAIGN_STEP" && item.enrollment && item.enrollment.campaign) {
      await scheduleNextStep(item.enrollment, item.enrollment.campaign, agent?.name ?? "");
    }
    outcome.sent++;
  } catch (err) {
    const message = err instanceof Error ? err.message : String(err);
    await db.outboundQueueItem.update({ where: { id: item.id }, data: { status: "FAILED", error: message } });
    outcome.errors.push({ queueItemId: item.id, message });
  }
}
