import { createHash, randomBytes } from "crypto";
import { beforeAll, describe, expect, it } from "vitest";
import { platformFromSlug, PLATFORM_SLUGS, OAUTH_ADAPTERS } from "@/lib/socials/oauth";
import { generatePkcePair } from "@/lib/socials/oauth/x";
import { encryptTokens, decryptAccessToken, decryptRefreshToken } from "@/lib/socials/tokenCrypto";

beforeAll(() => {
  process.env.APP_ENCRYPTION_KEY = randomBytes(32).toString("base64");
});

describe("platformFromSlug", () => {
  it("resolves every known platform slug back to its enum value", () => {
    for (const [platform, slug] of Object.entries(PLATFORM_SLUGS)) {
      expect(platformFromSlug(slug)).toBe(platform);
    }
  });

  it("returns null for an unknown slug instead of guessing", () => {
    expect(platformFromSlug("myspace")).toBeNull();
  });
});

describe("OAUTH_ADAPTERS", () => {
  it("has an adapter for every platform, each with a non-empty scope list", () => {
    for (const platform of Object.keys(PLATFORM_SLUGS) as (keyof typeof OAUTH_ADAPTERS)[]) {
      const adapter = OAUTH_ADAPTERS[platform];
      expect(adapter.platform).toBe(platform);
      expect(adapter.scopes.length).toBeGreaterThan(0);
    }
  });

  it("only X declares itself as using PKCE", () => {
    expect(OAUTH_ADAPTERS.X.usesPkce).toBe(true);
    for (const platform of ["INSTAGRAM", "FACEBOOK", "THREADS", "LINKEDIN", "TIKTOK"] as const) {
      expect(OAUTH_ADAPTERS[platform].usesPkce).toBe(false);
    }
  });
});

describe("generatePkcePair", () => {
  it("produces a challenge that verifies against the verifier (S256)", () => {
    const { codeVerifier, codeChallenge } = generatePkcePair();
    const expected = createHash("sha256").update(codeVerifier).digest("base64").replace(/\+/g, "-").replace(/\//g, "_").replace(/=+$/, "");
    expect(codeChallenge).toBe(expected);
  });

  it("generates a fresh verifier every call", () => {
    const a = generatePkcePair();
    const b = generatePkcePair();
    expect(a.codeVerifier).not.toBe(b.codeVerifier);
  });
});

describe("encryptTokens / decryptAccessToken / decryptRefreshToken", () => {
  it("round-trips an access token with no refresh token", () => {
    const row = encryptTokens("ig-access-123", null);
    expect(decryptAccessToken(row)).toBe("ig-access-123");
    expect(decryptRefreshToken(row)).toBeNull();
  });

  it("round-trips both tokens when a refresh token is present", () => {
    const row = encryptTokens("li-access-456", "li-refresh-789");
    expect(decryptAccessToken(row)).toBe("li-access-456");
    expect(decryptRefreshToken(row)).toBe("li-refresh-789");
  });
});
