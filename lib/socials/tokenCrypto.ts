import { encryptSecret, decryptSecret, type EncryptedSecret } from "@/lib/outbound/encryption";

/** Encrypts an OAuth access/refresh token pair the same way OutboundSecret
 * already does (AES-256-GCM, see lib/outbound/encryption.ts) — reused
 * directly rather than inventing a second encryption scheme. SocialAccount
 * stores the three ciphertext parts as its own columns (accessToken* /
 * refreshToken*) instead of OutboundSecret's generic key/value shape,
 * since a connected account needs both tokens side by side at once rather
 * than one named secret at a time. */
export function encryptTokens(accessToken: string, refreshToken: string | null) {
  const access = encryptSecret(accessToken);
  const refresh = refreshToken ? encryptSecret(refreshToken) : null;
  return {
    accessTokenIv: access.iv,
    accessTokenAuthTag: access.authTag,
    accessTokenCiphertext: access.ciphertext,
    refreshTokenIv: refresh?.iv ?? null,
    refreshTokenAuthTag: refresh?.authTag ?? null,
    refreshTokenCiphertext: refresh?.ciphertext ?? null,
  };
}

export function decryptAccessToken(row: {
  accessTokenIv: string;
  accessTokenAuthTag: string;
  accessTokenCiphertext: string;
}): string {
  return decryptSecret(toEncryptedSecret(row.accessTokenIv, row.accessTokenAuthTag, row.accessTokenCiphertext));
}

export function decryptRefreshToken(row: {
  refreshTokenIv: string | null;
  refreshTokenAuthTag: string | null;
  refreshTokenCiphertext: string | null;
}): string | null {
  if (!row.refreshTokenIv || !row.refreshTokenAuthTag || !row.refreshTokenCiphertext) return null;
  return decryptSecret(toEncryptedSecret(row.refreshTokenIv, row.refreshTokenAuthTag, row.refreshTokenCiphertext));
}

function toEncryptedSecret(iv: string, authTag: string, ciphertext: string): EncryptedSecret {
  return { iv, authTag, ciphertext };
}
