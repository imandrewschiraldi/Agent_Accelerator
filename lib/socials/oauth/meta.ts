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

/** Instagram API with Unified Login — built on Facebook Login for
 * Business (confirmed against this app's own Meta dashboard: newer
 * business-portfolio apps only offer "API setup with Unified login", not
 * the older standalone "Instagram Login" product — using that old flow's
 * instagram.com/oauth/authorize against one of these apps fails every
 * time with "Invalid platform app", regardless of app config, since the
 * app simply doesn't support that product at all).
 *
 * Login goes through facebook.com/dialog/oauth with a `config_id` (the
 * Login Configuration created in the App Dashboard's "API setup with
 * Unified login" tab — bundles the requested permissions/assets, not a
 * secret itself) instead of a `scope` param. The resulting token is a
 * Business Integration System User Access Token, valid only against
 * graph.facebook.com (never graph.instagram.com, which only understands
 * the old standalone flow's tokens) — see lib/socials/publish.ts and
 * lib/socials/analytics.ts, both updated to match.
 *
 * A client can share more than one Instagram account per token; this
 * adapter's one-profile-per-connect shape (PlatformOAuthAdapter.fetchProfile)
 * only models a single connected account, so it takes the first one
 * returned — the expected case for a single agent connecting their own
 * one account. */
export const instagramAdapter: PlatformOAuthAdapter = {
  platform: "INSTAGRAM",
  usesPkce: false,
  clientIdEnvVar: "META_APP_ID",
  clientSecretEnvVar: "META_APP_SECRET",
  // Documentary only for this adapter — Unified Login has no `scope`
  // query param (see buildAuthorizeUrl); these must instead be added to
  // the Login Configuration itself in the App Dashboard's "API setup
  // with Unified login" tab (Edit permissions), matching what this app
  // actually calls: instagram_basic (required for fetchProfile's
  // /assigned_instagram_accounts), instagram_content_publish
  // (lib/socials/publish.ts), instagram_manage_insights
  // (lib/socials/analytics.ts).
  scopes: ["instagram_basic", "instagram_content_publish", "instagram_manage_insights"],
  buildAuthorizeUrl({ redirectUri, state }) {
    const url = new URL("https://www.facebook.com/dialog/oauth");
    url.searchParams.set("client_id", requireEnv("META_APP_ID"));
    url.searchParams.set("config_id", requireEnv("META_INSTAGRAM_CONFIG_ID"));
    url.searchParams.set("redirect_uri", redirectUri);
    url.searchParams.set("response_type", "code");
    url.searchParams.set("display", "popup");
    url.searchParams.set("prompt", "login");
    url.searchParams.set("state", state);
    return url.toString();
  },
  async exchangeCode({ code }): Promise<OAuthTokenResult> {
    // No redirect_uri on this call — Meta's own Unified Login docs show
    // it omitted here (unlike the authorize step), and the config_id
    // already ties the flow to one redirect URL.
    const url = new URL(`https://graph.facebook.com/${GRAPH_VERSION}/oauth/access_token`);
    url.searchParams.set("client_id", requireEnv("META_APP_ID"));
    url.searchParams.set("client_secret", requireEnv("META_APP_SECRET"));
    url.searchParams.set("code", code);
    const res = await fetch(url);
    const data = await parseJsonOrThrow(res, "Instagram token exchange failed");
    return {
      accessToken: String(data.access_token),
      // Business Integration System User tokens' expiry depends entirely
      // on the Login Configuration (can be set to never expire) — left
      // undefined (not a made-up duration) when Meta doesn't return one,
      // same as upsertSocialAccount already treats a falsy value (no
      // tracked expiry) rather than a guessed one.
      expiresInSeconds: data.expires_in ? Number(data.expires_in) : undefined,
    };
  },
  // No refreshToken: a Business Integration System User token is managed
  // through the separate BISU Token Management API (keyed by the
  // client's business ID, which this app doesn't store yet) rather than
  // the old ig_refresh_token call — not wired up yet. If a token does
  // expire, the account falls back to NEEDS_REAUTH like any other
  // platform's expired connection, prompting a reconnect.
  async fetchProfile(accessToken): Promise<ConnectedProfile> {
    const url = new URL(`https://graph.facebook.com/${GRAPH_VERSION}/me/assigned_instagram_accounts`);
    url.searchParams.set("fields", "id,username,profile_picture_url");
    url.searchParams.set("access_token", accessToken);
    const res = await fetch(url);
    const data = await parseJsonOrThrow(res, "Couldn't read the connected Instagram accounts");
    const accounts = (data.data as Array<{ id: string; username: string; profile_picture_url?: string }> | undefined) ?? [];
    const account = accounts[0];
    if (!account) {
      throw new Error("No Instagram account was shared with this app — share at least one during login.");
    }
    return {
      externalId: account.id,
      displayName: `@${account.username}`,
      avatarUrl: account.profile_picture_url,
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
