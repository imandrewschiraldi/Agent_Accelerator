import { randomBytes } from "crypto";
import { beforeAll, describe, expect, it } from "vitest";
import { decryptSecret, encryptSecret } from "@/lib/outbound/encryption";

beforeAll(() => {
  process.env.APP_ENCRYPTION_KEY = randomBytes(32).toString("base64");
});

describe("encryptSecret / decryptSecret", () => {
  it("round-trips a plaintext value", () => {
    const encrypted = encryptSecret("sb_live_abc123");
    expect(decryptSecret(encrypted)).toBe("sb_live_abc123");
  });

  it("uses a fresh IV every call, so the same plaintext never looks the same twice", () => {
    const a = encryptSecret("same-secret");
    const b = encryptSecret("same-secret");
    expect(a.iv).not.toBe(b.iv);
    expect(a.ciphertext).not.toBe(b.ciphertext);
  });

  it("throws on a tampered ciphertext instead of returning garbage", () => {
    const encrypted = encryptSecret("sb_live_abc123");
    const tampered = { ...encrypted, ciphertext: Buffer.from("tampered-data").toString("base64") };
    expect(() => decryptSecret(tampered)).toThrow();
  });

  it("throws when decrypted under the wrong key", () => {
    const encrypted = encryptSecret("sb_live_abc123");
    process.env.APP_ENCRYPTION_KEY = randomBytes(32).toString("base64");
    expect(() => decryptSecret(encrypted)).toThrow();
  });
});
