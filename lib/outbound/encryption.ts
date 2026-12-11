import { createCipheriv, createDecipheriv, randomBytes } from "crypto";

// No encryption-at-rest pattern exists anywhere else in this app (even the
// Lead model's SSN/bank fields are plain columns, by explicit prior
// decision — see Lead's own doc comment) — this is the first one, scoped
// to Outbound Suite's OutboundSecret table only.
const ALGORITHM = "aes-256-gcm";
const IV_LENGTH = 12; // 96-bit nonce, the GCM-recommended size

function getKey(): Buffer {
  const base64 = process.env.APP_ENCRYPTION_KEY;
  if (!base64) {
    throw new Error(
      "APP_ENCRYPTION_KEY is not set — required to read/write Outbound Suite secrets.",
    );
  }
  const key = Buffer.from(base64, "base64");
  if (key.length !== 32) {
    throw new Error(
      `APP_ENCRYPTION_KEY must decode to exactly 32 bytes (got ${key.length}) — generate one with: openssl rand -base64 32`,
    );
  }
  return key;
}

export type EncryptedSecret = {
  iv: string;
  authTag: string;
  ciphertext: string;
};

/** Encrypts `plaintext` with AES-256-GCM under a fresh random IV every
 *  call — the three parts are stored as OutboundSecret's own iv/authTag/
 *  ciphertext columns rather than packed into one string, so each is
 *  independently inspectable (e.g. for a future key-rotation migration). */
export function encryptSecret(plaintext: string): EncryptedSecret {
  const iv = randomBytes(IV_LENGTH);
  const cipher = createCipheriv(ALGORITHM, getKey(), iv);
  const ciphertext = Buffer.concat([
    cipher.update(plaintext, "utf8"),
    cipher.final(),
  ]);
  return {
    iv: iv.toString("base64"),
    authTag: cipher.getAuthTag().toString("base64"),
    ciphertext: ciphertext.toString("base64"),
  };
}

/** Throws if `authTag` doesn't verify (tampered/corrupt ciphertext, or the
 *  wrong key) — GCM's whole point, never silently returns garbage. */
export function decryptSecret(encrypted: EncryptedSecret): string {
  const decipher = createDecipheriv(
    ALGORITHM,
    getKey(),
    Buffer.from(encrypted.iv, "base64"),
  );
  decipher.setAuthTag(Buffer.from(encrypted.authTag, "base64"));
  const plaintext = Buffer.concat([
    decipher.update(Buffer.from(encrypted.ciphertext, "base64")),
    decipher.final(),
  ]);
  return plaintext.toString("utf8");
}
