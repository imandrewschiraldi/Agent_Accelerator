import { db } from "@/lib/db";
import { decryptSecret, encryptSecret } from "@/lib/outbound/encryption";

/** Keys this app actually writes — kept as a union of string literals
 *  (not a Prisma enum) since OutboundSecret.key is plain text in the DB;
 *  this is just the compile-time list of values this code itself uses. */
export type OutboundSecretKey =
  | "sendblue_api_key"
  | "sendblue_api_secret"
  | "google_service_account"
  | "opusclip_api_key";

/** `agentUserId` null means the agency-wide secret (the Google service
 *  account) — see OutboundSecret's own doc comment on why that's not a
 *  DB-level unique constraint. */
export async function getOutboundSecret(
  key: OutboundSecretKey,
  agentUserId: string | null,
): Promise<string | null> {
  const row = await db.outboundSecret.findFirst({ where: { key, agentUserId } });
  if (!row) return null;
  return decryptSecret({
    iv: row.iv,
    authTag: row.authTag,
    ciphertext: row.ciphertext,
  });
}

export async function setOutboundSecret(
  key: OutboundSecretKey,
  agentUserId: string | null,
  plaintext: string,
): Promise<void> {
  const encrypted = encryptSecret(plaintext);
  const existing = await db.outboundSecret.findFirst({
    where: { key, agentUserId },
    select: { id: true },
  });
  if (existing) {
    await db.outboundSecret.update({ where: { id: existing.id }, data: encrypted });
  } else {
    await db.outboundSecret.create({ data: { key, agentUserId, ...encrypted } });
  }
}

export async function deleteOutboundSecret(
  key: OutboundSecretKey,
  agentUserId: string | null,
): Promise<void> {
  await db.outboundSecret.deleteMany({ where: { key, agentUserId } });
}
