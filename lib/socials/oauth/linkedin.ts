import { requireEnv } from "@/lib/socials/oauth/env";
import type { ConnectedProfile, OAuthTokenResult, PlatformOAuthAdapter } from "@/lib/socials/oauth/types";

async function parseJsonOrThrow(res: Response, context: string): Promise<Record<string, unknown>> {
  const data = (await res.json().catch(() => null)) as Record<string, unknown> | null;
  if (!res.ok || !data) {
    throw new Error(`${context}: ${res.statusText}`);
  }
  return data;
}

/** LinkedIn OAuth 2.0 + OpenID Connect — `w_member_social` (post as
 * yourself) is available to a standard app without the partner-program
 * approval LinkedIn requires for posting to a Company Page, so this is
 * the most straightforward of the six platforms to get working. */
export const linkedinAdapter: PlatformOAuthAdapter = {
  platform: "LINKEDIN",
  usesPkce: false,
  clientIdEnvVar: "LINKEDIN_CLIENT_ID",
  clientSecretEnvVar: "LINKEDIN_CLIENT_SECRET",
  scopes: ["openid", "profile", "w_member_social"],
  buildAuthorizeUrl({ redirectUri, state }) {
    const url = new URL("https://www.linkedin.com/oauth/v2/authorization");
    url.searchParams.set("response_type", "code");
    url.searchParams.set("client_id", requireEnv("LINKEDIN_CLIENT_ID"));
    url.searchParams.set("redirect_uri", redirectUri);
    url.searchParams.set("scope", linkedinAdapter.scopes.join(" "));
    url.searchParams.set("state", state);
    return url.toString();
  },
  async exchangeCode({ code, redirectUri }): Promise<OAuthTokenResult> {
    const res = await fetch("https://www.linkedin.com/oauth/v2/accessToken", {
      method: "POST",
      headers: { "content-type": "application/x-www-form-urlencoded" },
      body: new URLSearchParams({
        grant_type: "authorization_code",
        code,
        redirect_uri: redirectUri,
        client_id: requireEnv("LINKEDIN_CLIENT_ID"),
        client_secret: requireEnv("LINKEDIN_CLIENT_SECRET"),
      }),
    });
    const data = await parseJsonOrThrow(res, "LinkedIn token exchange failed");
    return {
      accessToken: String(data.access_token),
      refreshToken: data.refresh_token ? String(data.refresh_token) : undefined,
      expiresInSeconds: Number(data.expires_in ?? 60 * 24 * 60 * 60),
    };
  },
  async refreshToken(refreshTokenValue): Promise<OAuthTokenResult> {
    const res = await fetch("https://www.linkedin.com/oauth/v2/accessToken", {
      method: "POST",
      headers: { "content-type": "application/x-www-form-urlencoded" },
      body: new URLSearchParams({
        grant_type: "refresh_token",
        refresh_token: refreshTokenValue,
        client_id: requireEnv("LINKEDIN_CLIENT_ID"),
        client_secret: requireEnv("LINKEDIN_CLIENT_SECRET"),
      }),
    });
    const data = await parseJsonOrThrow(res, "LinkedIn token refresh failed");
    return {
      accessToken: String(data.access_token),
      refreshToken: data.refresh_token ? String(data.refresh_token) : refreshTokenValue,
      expiresInSeconds: Number(data.expires_in ?? 60 * 24 * 60 * 60),
    };
  },
  async fetchProfile(accessToken): Promise<ConnectedProfile> {
    const res = await fetch("https://api.linkedin.com/v2/userinfo", {
      headers: { authorization: `Bearer ${accessToken}` },
    });
    const data = await parseJsonOrThrow(res, "Couldn't read the LinkedIn profile");
    return {
      // `sub` is the member's own id — posts are authored as
      // urn:li:person:{sub}, built where this id is actually used
      // (lib/socials/publish.ts), not stored pre-formatted here.
      externalId: String(data.sub),
      displayName: String(data.name ?? "LinkedIn member"),
      avatarUrl: data.picture ? String(data.picture) : undefined,
    };
  },
};
