import { createHash, randomBytes } from "crypto";
import { requireEnv } from "@/lib/socials/oauth/env";
import type { ConnectedProfile, OAuthTokenResult, PlatformOAuthAdapter } from "@/lib/socials/oauth/types";

async function parseJsonOrThrow(res: Response, context: string): Promise<Record<string, unknown>> {
  const data = (await res.json().catch(() => null)) as Record<string, unknown> | null;
  if (!res.ok || !data) {
    throw new Error(`${context}: ${res.statusText}`);
  }
  return data;
}

function base64url(input: Buffer): string {
  return input.toString("base64").replace(/\+/g, "-").replace(/\//g, "_").replace(/=+$/, "");
}

/** PKCE is mandatory for X's OAuth 2.0 user-context flow — the verifier is
 * generated per attempt (never reused) and kept only in a short-lived,
 * HttpOnly cookie between /start and /callback (see the oauth route
 * handlers), never in the public `state` param. */
export function generatePkcePair(): { codeVerifier: string; codeChallenge: string } {
  const codeVerifier = base64url(randomBytes(32));
  const codeChallenge = base64url(createHash("sha256").update(codeVerifier).digest());
  return { codeVerifier, codeChallenge };
}

/** Posting via the official X API v2 needs at least a paid API tier
 * (the free tier's write access is too limited for reliable scheduled
 * posting) on top of this OAuth setup — a billing decision only the user
 * can make in their own X Developer Portal, not something this code can
 * route around. */
export const xAdapter: PlatformOAuthAdapter = {
  platform: "X",
  usesPkce: true,
  clientIdEnvVar: "X_CLIENT_ID",
  clientSecretEnvVar: "X_CLIENT_SECRET",
  scopes: ["tweet.read", "tweet.write", "users.read", "offline.access"],
  buildAuthorizeUrl({ redirectUri, state, codeChallenge }) {
    const url = new URL("https://twitter.com/i/oauth2/authorize");
    url.searchParams.set("response_type", "code");
    url.searchParams.set("client_id", requireEnv("X_CLIENT_ID"));
    url.searchParams.set("redirect_uri", redirectUri);
    url.searchParams.set("scope", xAdapter.scopes.join(" "));
    url.searchParams.set("state", state);
    url.searchParams.set("code_challenge", codeChallenge ?? "");
    url.searchParams.set("code_challenge_method", "S256");
    return url.toString();
  },
  async exchangeCode({ code, redirectUri, codeVerifier }): Promise<OAuthTokenResult> {
    if (!codeVerifier) throw new Error("Missing PKCE code_verifier for X's token exchange.");
    const clientId = requireEnv("X_CLIENT_ID");
    const clientSecret = requireEnv("X_CLIENT_SECRET");
    const res = await fetch("https://api.twitter.com/2/oauth2/token", {
      method: "POST",
      headers: {
        "content-type": "application/x-www-form-urlencoded",
        authorization: `Basic ${Buffer.from(`${clientId}:${clientSecret}`).toString("base64")}`,
      },
      body: new URLSearchParams({
        grant_type: "authorization_code",
        code,
        redirect_uri: redirectUri,
        code_verifier: codeVerifier,
        client_id: clientId,
      }),
    });
    const data = await parseJsonOrThrow(res, "X token exchange failed");
    return {
      accessToken: String(data.access_token),
      refreshToken: data.refresh_token ? String(data.refresh_token) : undefined,
      expiresInSeconds: Number(data.expires_in ?? 7200),
    };
  },
  async refreshToken(refreshTokenValue): Promise<OAuthTokenResult> {
    const clientId = requireEnv("X_CLIENT_ID");
    const clientSecret = requireEnv("X_CLIENT_SECRET");
    const res = await fetch("https://api.twitter.com/2/oauth2/token", {
      method: "POST",
      headers: {
        "content-type": "application/x-www-form-urlencoded",
        authorization: `Basic ${Buffer.from(`${clientId}:${clientSecret}`).toString("base64")}`,
      },
      body: new URLSearchParams({ grant_type: "refresh_token", refresh_token: refreshTokenValue, client_id: clientId }),
    });
    const data = await parseJsonOrThrow(res, "X token refresh failed");
    return {
      accessToken: String(data.access_token),
      refreshToken: data.refresh_token ? String(data.refresh_token) : refreshTokenValue,
      expiresInSeconds: Number(data.expires_in ?? 7200),
    };
  },
  async fetchProfile(accessToken): Promise<ConnectedProfile> {
    const res = await fetch("https://api.twitter.com/2/users/me?user.fields=profile_image_url", {
      headers: { authorization: `Bearer ${accessToken}` },
    });
    const data = await parseJsonOrThrow(res, "Couldn't read the X profile");
    const user = data.data as { id: string; username: string; profile_image_url?: string };
    return {
      externalId: user.id,
      displayName: `@${user.username}`,
      avatarUrl: user.profile_image_url,
    };
  },
};
