import "server-only";
import { createHash, timingSafeEqual } from "node:crypto";

/** Constant-time check of a webhook ?token= against its secret. False if the secret isn't set. */
export function tokenMatches(token: string | null, secret: string | undefined): boolean {
  if (!secret || !token) return false;
  const a = createHash("sha256").update(token).digest();
  const b = createHash("sha256").update(secret).digest();
  return timingSafeEqual(a, b);
}
