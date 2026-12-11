import { randomBytes } from "crypto";
import { db } from "@/lib/db";

/** Lazily generates and persists this agent's inbound-webhook token (the
 *  /api/webhooks/sendblue/[token] URL segment) the first time Manage
 *  needs to show it — not at settings-row-creation time, since most
 *  settings rows exist long before an agent gets to the Sendblue step. */
export async function getOrCreateWebhookToken(agentUserId: string): Promise<string> {
  const existing = await db.outboundAgentSettings.findUnique({
    where: { userId: agentUserId },
    select: { webhookToken: true },
  });
  if (existing?.webhookToken) return existing.webhookToken;

  const token = randomBytes(24).toString("hex");
  const updated = await db.outboundAgentSettings.upsert({
    where: { userId: agentUserId },
    update: { webhookToken: token },
    create: { userId: agentUserId, webhookToken: token },
    select: { webhookToken: true },
  });
  return updated.webhookToken!;
}
