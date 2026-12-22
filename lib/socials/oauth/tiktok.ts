import { requireEnv } from "@/lib/socials/oauth/env";
import type { ConnectedProfile, OAuthTokenResult, PlatformOAuthAdapter } from "@/lib/socials/oauth/types";

async function parseJsonOrThrow(res: Response, context: string): Promise<Record<string, unknown>> {
  const data = (await res.json().catch(() => null)) as Record<string, unknown> | null;
  if (!res.ok || !data) {
    throw new Error(`${context}: ${res.statusText}`);
  }
  return data;
}

/** TikTok's Content Posting API only lets an unaudited app post to a
 * user's inbox as a draft, not publish directly — direct publish needs
 * TikTok's own audit of the app first (see lib/socials/publish.ts, which
 * uses the draft/inbox endpoint until that audit clears). Nothing about
 * this OAuth setup changes once that happens — only the publish call
 * does. */
export const tiktokAdapter: PlatformOAuthAdapter = {
  platform: "TIKTOK",
  usesPkce: false,
  clientIdEnvVar: "TIKTOK_CLIENT_KEY",
  clientSecretEnvVar: "TIKTOK_CLIENT_SECRET",
  // video.list added for real per-video analytics (lib/socials/analytics.ts)
  // — only takes effect for accounts that reconnect after this change;
  // already-connected accounts keep whatever scopes they originally
  // granted, so their video-level stats stay unavailable until they
  // reconnect.
  scopes: ["user.info.basic", "video.publish", "video.upload", "video.list"],
  buildAuthorizeUrl({ redirectUri, state }) {
    const url = new URL("https://www.tiktok.com/v2/auth/authorize/");
    url.searchParams.set("client_key", requireEnv("TIKTOK_CLIENT_KEY"));
    url.searchParams.set("redirect_uri", redirectUri);
    url.searchParams.set("response_type", "code");
    url.searchParams.set("scope", tiktokAdapter.scopes.join(","));
    url.searchParams.set("state", state);
    return url.toString();
  },
  async exchangeCode({ code, redirectUri }): Promise<OAuthTokenResult> {
    const res = await fetch("https://open.tiktokapis.com/v2/oauth/token/", {
      method: "POST",
      headers: { "content-type": "application/x-www-form-urlencoded" },
      body: new URLSearchParams({
        client_key: requireEnv("TIKTOK_CLIENT_KEY"),
        client_secret: requireEnv("TIKTOK_CLIENT_SECRET"),
        code,
        grant_type: "authorization_code",
        redirect_uri: redirectUri,
      }),
    });
    const data = await parseJsonOrThrow(res, "TikTok token exchange failed");
    return {
      accessToken: String(data.access_token),
      refreshToken: data.refresh_token ? String(data.refresh_token) : undefined,
      expiresInSeconds: Number(data.expires_in ?? 86400),
    };
  },
  async refreshToken(refreshTokenValue): Promise<OAuthTokenResult> {
    const res = await fetch("https://open.tiktokapis.com/v2/oauth/token/", {
      method: "POST",
      headers: { "content-type": "application/x-www-form-urlencoded" },
      body: new URLSearchParams({
        client_key: requireEnv("TIKTOK_CLIENT_KEY"),
        client_secret: requireEnv("TIKTOK_CLIENT_SECRET"),
        grant_type: "refresh_token",
        refresh_token: refreshTokenValue,
      }),
    });
    const data = await parseJsonOrThrow(res, "TikTok token refresh failed");
    return {
      accessToken: String(data.access_token),
      refreshToken: data.refresh_token ? String(data.refresh_token) : refreshTokenValue,
      expiresInSeconds: Number(data.expires_in ?? 86400),
    };
  },
  async fetchProfile(accessToken): Promise<ConnectedProfile> {
    const url = new URL("https://open.tiktokapis.com/v2/user/info/");
    url.searchParams.set("fields", "open_id,display_name,avatar_url");
    const res = await fetch(url, { headers: { authorization: `Bearer ${accessToken}` } });
    const data = await parseJsonOrThrow(res, "Couldn't read the TikTok profile");
    const user = (data.data as { user?: { open_id: string; display_name: string; avatar_url?: string } })?.user;
    if (!user) throw new Error("TikTok didn't return a user profile.");
    return {
      externalId: user.open_id,
      displayName: user.display_name,
      avatarUrl: user.avatar_url,
    };
  },
};
