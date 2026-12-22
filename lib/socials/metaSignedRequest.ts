import crypto from "crypto";

function base64UrlDecode(input: string): Buffer {
  const normalized = input.replace(/-/g, "+").replace(/_/g, "/");
  const padded = normalized.padEnd(normalized.length + ((4 - (normalized.length % 4)) % 4), "=");
  return Buffer.from(padded, "base64");
}

/** Verifies and decodes a Meta "signed_request" form field — the payload
 * both the Instagram/Threads Deauthorize Callback and Data Deletion
 * Request Callback POST, each HMAC-SHA256-signed with that product's own
 * app secret (META_APP_SECRET for Instagram, THREADS_APP_SECRET for
 * Threads — see lib/socials/oauth/meta.ts for why they're separate).
 * Returns null on any signature mismatch or malformed payload rather than
 * throwing, since a webhook endpoint should fail closed/quietly, not
 * 500 on a malicious or malformed request. */
export function parseMetaSignedRequest(signedRequest: string, appSecret: string): { user_id?: string } | null {
  const [encodedSig, encodedPayload] = signedRequest.split(".");
  if (!encodedSig || !encodedPayload) return null;

  const signature = base64UrlDecode(encodedSig);
  const expectedSignature = crypto.createHmac("sha256", appSecret).update(encodedPayload).digest();
  if (signature.length !== expectedSignature.length || !crypto.timingSafeEqual(signature, expectedSignature)) {
    return null;
  }

  try {
    return JSON.parse(base64UrlDecode(encodedPayload).toString("utf8")) as { user_id?: string };
  } catch {
    return null;
  }
}
