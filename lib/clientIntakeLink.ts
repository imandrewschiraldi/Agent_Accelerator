import { randomBytes, createHash } from "node:crypto";
import { db } from "@/lib/db";

// Same 7-day convention as lib/invite.ts's own INVITE_EXPIRY_MS.
const INTAKE_LINK_EXPIRY_MS = 7 * 24 * 60 * 60 * 1000;

export function hashIntakeToken(token: string) {
  return createHash("sha256").update(token).digest("hex");
}

/** Issues a fresh single-use secure-info link for a lead and returns its
 *  full URL — same shape as lib/invite.ts's createAndSendInvite, except the
 *  agent copies/sends this one themselves (no SMS/email automation here).
 *  Only the token's sha256 is ever persisted (ClientIntakeLink.tokenHash),
 *  so the usable link exists only in this return value and wherever the
 *  agent pastes it.
 *
 *  Any still-valid, unused link already issued for this lead is expired
 *  first — re-sending the link should retire the old one rather than leave
 *  two live capabilities for the same lead. */
export async function createClientIntakeLink(leadId: string, agentId: string): Promise<string> {
  const token = randomBytes(32).toString("hex");
  const tokenHash = hashIntakeToken(token);
  const expiresAt = new Date(Date.now() + INTAKE_LINK_EXPIRY_MS);

  await db.clientIntakeLink.updateMany({
    where: { leadId, usedAt: null, expiresAt: { gt: new Date() } },
    data: { expiresAt: new Date() },
  });
  await db.clientIntakeLink.create({
    data: { tokenHash, leadId, createdById: agentId, expiresAt },
  });

  const baseUrl = process.env.NEXTAUTH_URL ?? "http://localhost:3000";
  return `${baseUrl}/secure-info/${token}`;
}
