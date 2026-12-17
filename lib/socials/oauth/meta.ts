import { requireEnv } from "@/lib/socials/oauth/env";
import type { ConnectedProfile, OAuthTokenResult, PlatformOAuthAdapter } from "@/lib/socials/oauth/types";

const GRAPH_VERSION = "v21.0";

async function parseJsonOrThrow(res: Response, context: string): Promise<Record<string, unknown>> {
  const data = (await res.json().catch(() => null)) as Record<string, unknown> | null;
  if (!res.ok || !data) {
    const message = data && typeof data.error === "object" && data.error && "message" in data.error
      ? String((data.error as { message?: unknown }).message)
      : res.statusText;
    throw new Error(`${context}: ${message}`);
  }
  return data;
}

/** Instagram API with Instagram Login — the newer, Page-free flow (no
 * Facebook Page link required, unlike the older Instagram Graph API via
 * Facebook Login). Unlike Threads, Instagram does NOT get its own
 * App ID/Secret in the Meta App Dashboard (confirmed against a real app) —
 * it reuses the main app's own credentials, the same ones Facebook Login
 * for Business uses, so this reads META_APP_ID/META_APP_SECRET too. */
export const instagramAdapter: PlatformOAuthAdapter = {
  platform: "INSTAGRAM",
  usesPkce: false,
  clientIdEnvVar: "META_APP_ID",
  clientSecretEnvVar: "META_APP_SECRET",
  scopes: ["instagram_business_basic", "instagram_business_content_publish", "instagram_business_manage_insights"],
  buildAuthorizeUrl({ redirectUri, state }) {
    const url = new URL("https://www.instagram.com/oauth/authorize");
    url.searchParams.set("client_id", requireEnv("META_APP_ID"));
    url.searchParams.set("redirect_uri", redirectUri);
    url.searchParams.set("response_type", "code");
    url.searchParams.set("scope", instagramAdapter.scopes.join(","));
    url.searchParams.set("state", state);
    return url.toString();
  },
  async exchangeCode({ code, redirectUri }): Promise<OAuthTokenResult> {
    const shortLivedRes = await fetch("https://api.instagram.com/oauth/access_token", {
      method: "POST",
      headers: { "content-type": "application/x-www-form-urlencoded" },
      body: new URLSearchParams({
        client_id: requireEnv("META_APP_ID"),
        client_secret: requireEnv("META_APP_SECRET"),
        grant_type: "authorization_code",
        redirect_uri: redirectUri,
        code,
      }),
    });
    const shortLived = await parseJsonOrThrow(shortLivedRes, "Instagram token exchange failed");

    // Short-lived tokens (~1hr) are exchanged immediately for a long-lived
    // one (~60 days, refreshable) — posting/analytics calls always use the
    // long-lived token, never the short-lived one from the step above.
    const longLivedUrl = new URL("https://graph.instagram.com/access_token");
    longLivedUrl.searchParams.set("grant_type", "ig_exchange_token");
    longLivedUrl.searchParams.set("client_secret", requireEnv("META_APP_SECRET"));
    longLivedUrl.searchParams.set("access_token", String(shortLived.access_token));
    const longLivedRes = await fetch(longLivedUrl);
    const longLived = await parseJsonOrThrow(longLivedRes, "Instagram long-lived token exchange failed");

    return {
      accessToken: String(longLived.access_token),
      expiresInSeconds: Number(longLived.expires_in ?? 60 * 24 * 60 * 60),
    };
  },
  async refreshToken(refreshTokenValue): Promise<OAuthTokenResult> {
    // Instagram has no separate refresh token — "refreshing" re-extends
    // the same long-lived access token, so refreshTokenValue here is
    // actually the current access token (see lib/socials/tokens.ts, which
    // passes the account's own access token through when this platform
    // has no distinct refresh token stored).
    const url = new URL("https://graph.instagram.com/refresh_access_token");
    url.searchParams.set("grant_type", "ig_refresh_token");
    url.searchParams.set("access_token", refreshTokenValue);
    const res = await fetch(url);
    const data = await parseJsonOrThrow(res, "Instagram token refresh failed");
    return { accessToken: String(data.access_token), expiresInSeconds: Number(data.expires_in ?? 60 * 24 * 60 * 60) };
  },
  async fetchProfile(accessToken): Promise<ConnectedProfile> {
    const url = new URL(`https://graph.instagram.com/${GRAPH_VERSION}/me`);
    url.searchParams.set("fields", "id,username,profile_picture_url");
    url.searchParams.set("access_token", accessToken);
    const res = await fetch(url);
    const data = await parseJsonOrThrow(res, "Couldn't read the Instagram profile");
    return {
      externalId: String(data.id),
      displayName: `@${String(data.username)}`,
      avatarUrl: data.profile_picture_url ? String(data.profile_picture_url) : undefined,
    };
  },
};

/** Classic Facebook Login for Business — posting always goes through a
 * Page (Meta doesn't allow posting to a personal profile via API), so
 * fetchProfile resolves the user's own Pages and stores the first one's
 * PAGE access token (which, unlike the user token, never expires on its
 * own as long as the user token it was minted from stays valid) as the
 * account's own accessToken — everything downstream posts with that, not
 * the user token this exchange actually returns first. */
export const facebookAdapter: PlatformOAuthAdapter = {
  platform: "FACEBOOK",
  usesPkce: false,
  clientIdEnvVar: "META_APP_ID",
  clientSecretEnvVar: "META_APP_SECRET",
  scopes: ["pages_show_list", "pages_read_engagement", "pages_manage_posts", "business_management"],
  buildAuthorizeUrl({ redirectUri, state }) {
    const url = new URL(`https://www.facebook.com/${GRAPH_VERSION}/dialog/oauth`);
    url.searchParams.set("client_id", requireEnv("META_APP_ID"));
    url.searchParams.set("redirect_uri", redirectUri);
    url.searchParams.set("response_type", "code");
    url.searchParams.set("scope", facebookAdapter.scopes.join(","));
    url.searchParams.set("state", state);
    return url.toString();
  },
  async exchangeCode({ code, redirectUri }): Promise<OAuthTokenResult> {
    const shortLivedUrl = new URL(`https://graph.facebook.com/${GRAPH_VERSION}/oauth/access_token`);
    shortLivedUrl.searchParams.set("client_id", requireEnv("META_APP_ID"));
    shortLivedUrl.searchParams.set("redirect_uri", redirectUri);
    shortLivedUrl.searchParams.set("client_secret", requireEnv("META_APP_SECRET"));
    shortLivedUrl.searchParams.set("code", code);
    const shortLivedRes = await fetch(shortLivedUrl);
    const shortLived = await parseJsonOrThrow(shortLivedRes, "Facebook token exchange failed");

    const longLivedUrl = new URL(`https://graph.facebook.com/${GRAPH_VERSION}/oauth/access_token`);
    longLivedUrl.searchParams.set("grant_type", "fb_exchange_token");
    longLivedUrl.searchParams.set("client_id", requireEnv("META_APP_ID"));
    longLivedUrl.searchParams.set("client_secret", requireEnv("META_APP_SECRET"));
    longLivedUrl.searchParams.set("fb_exchange_token", String(shortLived.access_token));
    const longLivedRes = await fetch(longLivedUrl);
    const longLived = await parseJsonOrThrow(longLivedRes, "Facebook long-lived token exchange failed");

    return {
      accessToken: String(longLived.access_token),
      expiresInSeconds: Number(longLived.expires_in ?? 60 * 24 * 60 * 60),
    };
  },
  async fetchProfile(userAccessToken): Promise<ConnectedProfile> {
    const url = new URL(`https://graph.facebook.com/${GRAPH_VERSION}/me/accounts`);
    url.searchParams.set("access_token", userAccessToken);
    const res = await fetch(url);
    const data = await parseJsonOrThrow(res, "Couldn't list this Facebook user's Pages");
    const pages = (data.data as { id: string; name: string; access_token: string }[] | undefined) ?? [];
    if (pages.length === 0) {
      throw new Error(
        "No Facebook Pages found for this account — Facebook only allows posting through a Page, not a personal profile. Create or get added as an admin on a Page first.",
      );
    }
    // First page only for now — an agent who manages several Pages picks
    // among them in a later pass; this gets the common single-Page case
    // working without that UI yet.
    const page = pages[0];
    return {
      externalId: page.id,
      displayName: page.name,
      avatarUrl: `https://graph.facebook.com/${GRAPH_VERSION}/${page.id}/picture?type=square`,
      metadata: { pageAccessToken: page.access_token, pageId: page.id },
    };
  },
};

/** Threads API — a separate product/app-credential pair under the same
 * Meta Developer app as Facebook Login, with its own threads.net/
 * graph.threads.net hosts (not graph.facebook.com). */
export const threadsAdapter: PlatformOAuthAdapter = {
  platform: "THREADS",
  usesPkce: false,
  clientIdEnvVar: "THREADS_APP_ID",
  clientSecretEnvVar: "THREADS_APP_SECRET",
  scopes: ["threads_basic", "threads_content_publish", "threads_manage_insights"],
  buildAuthorizeUrl({ redirectUri, state }) {
    const url = new URL("https://threads.net/oauth/authorize");
    url.searchParams.set("client_id", requireEnv("THREADS_APP_ID"));
    url.searchParams.set("redirect_uri", redirectUri);
    url.searchParams.set("response_type", "code");
    url.searchParams.set("scope", threadsAdapter.scopes.join(","));
    url.searchParams.set("state", state);
    return url.toString();
  },
  async exchangeCode({ code, redirectUri }): Promise<OAuthTokenResult> {
    const shortLivedRes = await fetch("https://graph.threads.net/oauth/access_token", {
      method: "POST",
      headers: { "content-type": "application/x-www-form-urlencoded" },
      body: new URLSearchParams({
        client_id: requireEnv("THREADS_APP_ID"),
        client_secret: requireEnv("THREADS_APP_SECRET"),
        grant_type: "authorization_code",
        redirect_uri: redirectUri,
        code,
      }),
    });
    const shortLived = await parseJsonOrThrow(shortLivedRes, "Threads token exchange failed");

    const longLivedUrl = new URL("https://graph.threads.net/access_token");
    longLivedUrl.searchParams.set("grant_type", "th_exchange_token");
    longLivedUrl.searchParams.set("client_secret", requireEnv("THREADS_APP_SECRET"));
    longLivedUrl.searchParams.set("access_token", String(shortLived.access_token));
    const longLivedRes = await fetch(longLivedUrl);
    const longLived = await parseJsonOrThrow(longLivedRes, "Threads long-lived token exchange failed");

    return {
      accessToken: String(longLived.access_token),
      expiresInSeconds: Number(longLived.expires_in ?? 60 * 24 * 60 * 60),
    };
  },
  async fetchProfile(accessToken): Promise<ConnectedProfile> {
    const url = new URL("https://graph.threads.net/v1.0/me");
    url.searchParams.set("fields", "id,username,threads_profile_picture_url");
    url.searchParams.set("access_token", accessToken);
    const res = await fetch(url);
    const data = await parseJsonOrThrow(res, "Couldn't read the Threads profile");
    return {
      externalId: String(data.id),
      displayName: `@${String(data.username)}`,
      avatarUrl: data.threads_profile_picture_url ? String(data.threads_profile_picture_url) : undefined,
    };
  },
};
