import type { SocialAccount, SocialPlatform } from "@prisma/client";
import { db } from "@/lib/db";
import { decryptAccessToken } from "@/lib/socials/tokenCrypto";

export type AccountInsights = { followerCount: number; profileViews: number };
export type PostInsights = { views: number; likes: number; comments: number; shares: number };

async function safeJson(res: Response): Promise<Record<string, unknown> | null> {
  return (await res.json().catch(() => null)) as Record<string, unknown> | null;
}

function num(value: unknown): number {
  const n = Number(value);
  return Number.isFinite(n) ? n : 0;
}

// --- Instagram (Instagram API with Unified Login) --------------------------
// graph.facebook.com, not graph.instagram.com — a Unified Login token
// (see lib/socials/oauth/meta.ts) only works against the former. Insights
// metric names are the ones documented for this product as of late 2026;
// a metric this account's media type doesn't support just comes back
// missing from the response rather than failing the whole call, so these
// read with ?? 0 rather than throwing on a gap.
async function instagramAccountInsights(accessToken: string, externalId: string): Promise<AccountInsights> {
  const profileUrl = new URL(`https://graph.facebook.com/v21.0/${externalId}`);
  profileUrl.searchParams.set("fields", "followers_count");
  profileUrl.searchParams.set("access_token", accessToken);
  const profileRes = await fetch(profileUrl);
  const profile = await safeJson(profileRes);

  const insightsUrl = new URL(`https://graph.facebook.com/v21.0/${externalId}/insights`);
  insightsUrl.searchParams.set("metric", "profile_views");
  insightsUrl.searchParams.set("period", "day");
  insightsUrl.searchParams.set("access_token", accessToken);
  const insightsRes = await fetch(insightsUrl);
  const insights = await safeJson(insightsRes);
  const profileViews = (insights?.data as Array<{ name: string; values?: { value: number }[] }> | undefined)?.find(
    (m) => m.name === "profile_views",
  )?.values?.[0]?.value;

  return { followerCount: num(profile?.followers_count), profileViews: num(profileViews) };
}

async function instagramPostInsights(accessToken: string, mediaId: string): Promise<PostInsights> {
  const mediaUrl = new URL(`https://graph.facebook.com/v21.0/${mediaId}`);
  mediaUrl.searchParams.set("fields", "like_count,comments_count");
  mediaUrl.searchParams.set("access_token", accessToken);
  const mediaRes = await fetch(mediaUrl);
  const media = await safeJson(mediaRes);

  const insightsUrl = new URL(`https://graph.facebook.com/v21.0/${mediaId}/insights`);
  insightsUrl.searchParams.set("metric", "reach");
  insightsUrl.searchParams.set("access_token", accessToken);
  const insightsRes = await fetch(insightsUrl);
  const insights = await safeJson(insightsRes);
  const reach = (insights?.data as Array<{ name: string; values?: { value: number }[] }> | undefined)?.find(
    (m) => m.name === "reach",
  )?.values?.[0]?.value;

  return { views: num(reach), likes: num(media?.like_count), comments: num(media?.comments_count), shares: 0 };
}

// --- Threads ----------------------------------------------------------------
async function threadsAccountInsights(accessToken: string, externalId: string): Promise<AccountInsights> {
  const url = new URL(`https://graph.threads.net/v1.0/${externalId}/threads_insights`);
  url.searchParams.set("metric", "followers_count,views");
  url.searchParams.set("access_token", accessToken);
  const res = await fetch(url);
  const data = await safeJson(res);
  const metrics = data?.data as Array<{ name: string; values?: { value: number }[]; total_value?: { value: number } }> | undefined;
  const followerCount = metrics?.find((m) => m.name === "followers_count")?.total_value?.value;
  const views = metrics?.find((m) => m.name === "views")?.values?.[0]?.value;
  return { followerCount: num(followerCount), profileViews: num(views) };
}

async function threadsPostInsights(accessToken: string, mediaId: string): Promise<PostInsights> {
  const url = new URL(`https://graph.threads.net/v1.0/${mediaId}/insights`);
  url.searchParams.set("metric", "views,likes,replies,reposts,quotes");
  url.searchParams.set("access_token", accessToken);
  const res = await fetch(url);
  const data = await safeJson(res);
  const metrics = data?.data as Array<{ name: string; values?: { value: number }[] }> | undefined;
  const pick = (name: string) => num(metrics?.find((m) => m.name === name)?.values?.[0]?.value);
  return { views: pick("views"), likes: pick("likes"), comments: pick("replies"), shares: pick("reposts") + pick("quotes") };
}

// --- X ------------------------------------------------------------------
async function xAccountInsights(accessToken: string): Promise<AccountInsights> {
  const res = await fetch("https://api.twitter.com/2/users/me?user.fields=public_metrics", {
    headers: { authorization: `Bearer ${accessToken}` },
  });
  const data = await safeJson(res);
  const metrics = (data?.data as { public_metrics?: { followers_count?: number } } | undefined)?.public_metrics;
  // X has no "profile views" concept exposed via the public API.
  return { followerCount: num(metrics?.followers_count), profileViews: 0 };
}

async function xPostInsights(accessToken: string, tweetId: string): Promise<PostInsights> {
  const res = await fetch(`https://api.twitter.com/2/tweets/${tweetId}?tweet.fields=public_metrics`, {
    headers: { authorization: `Bearer ${accessToken}` },
  });
  const data = await safeJson(res);
  const metrics = (data?.data as { public_metrics?: Record<string, number> } | undefined)?.public_metrics;
  return {
    views: num(metrics?.impression_count),
    likes: num(metrics?.like_count),
    comments: num(metrics?.reply_count),
    shares: num(metrics?.retweet_count) + num(metrics?.quote_count),
  };
}

// --- TikTok -----------------------------------------------------------------
async function tiktokAccountInsights(accessToken: string): Promise<AccountInsights> {
  const url = new URL("https://open.tiktokapis.com/v2/user/info/");
  url.searchParams.set("fields", "follower_count");
  const res = await fetch(url, { headers: { authorization: `Bearer ${accessToken}` } });
  const data = await safeJson(res);
  const user = (data?.data as { user?: { follower_count?: number } } | undefined)?.user;
  return { followerCount: num(user?.follower_count), profileViews: 0 };
}

// Needs the video.list scope — only accounts that reconnected after it was
// added to the adapter (see oauth/tiktok.ts) will have it, so callers must
// check account.scopes before calling this.
async function tiktokPostInsights(accessToken: string, videoId: string): Promise<PostInsights> {
  const res = await fetch("https://open.tiktokapis.com/v2/video/query/?fields=like_count,comment_count,share_count,view_count", {
    method: "POST",
    headers: { authorization: `Bearer ${accessToken}`, "content-type": "application/json" },
    body: JSON.stringify({ filters: { video_ids: [videoId] } }),
  });
  const data = await safeJson(res);
  const video = (data?.data as { videos?: Array<Record<string, number>> } | undefined)?.videos?.[0];
  return { views: num(video?.view_count), likes: num(video?.like_count), comments: num(video?.comment_count), shares: num(video?.share_count) };
}

/** Whether real analytics are obtainable for this platform at all — set
 * to false for LinkedIn since there's no public API for a personal
 * profile's own analytics (the Marketing Developer Platform that would
 * cover this is a separate, approval-gated partner program LinkedIn
 * reserves for much larger accounts than a single agent's). The
 * Analytics UI uses this to show "not available on LinkedIn" instead of
 * a silent zero. */
export const ANALYTICS_SUPPORTED: Record<SocialPlatform, boolean> = {
  INSTAGRAM: true,
  THREADS: true,
  X: true,
  TIKTOK: true,
  LINKEDIN: false,
};

async function fetchAccountInsights(platform: SocialPlatform, accessToken: string, externalId: string): Promise<AccountInsights | null> {
  switch (platform) {
    case "INSTAGRAM":
      return instagramAccountInsights(accessToken, externalId);
    case "THREADS":
      return threadsAccountInsights(accessToken, externalId);
    case "X":
      return xAccountInsights(accessToken);
    case "TIKTOK":
      return tiktokAccountInsights(accessToken);
    case "LINKEDIN":
      return null;
  }
}

async function fetchPostInsights(platform: SocialPlatform, accessToken: string, externalPostId: string, scopes: string[]): Promise<PostInsights | null> {
  switch (platform) {
    case "INSTAGRAM":
      return instagramPostInsights(accessToken, externalPostId);
    case "THREADS":
      return threadsPostInsights(accessToken, externalPostId);
    case "X":
      return xPostInsights(accessToken, externalPostId);
    case "TIKTOK":
      return scopes.includes("video.list") ? tiktokPostInsights(accessToken, externalPostId) : null;
    case "LINKEDIN":
      return null;
  }
}

/** Pulls one connected account's current follower count/profile views
 * (writing a new SocialAccountSnapshot + updating the account's own
 * cached followerCount), then refreshes SocialPostAnalytics for every
 * one of its published posts. Never throws — a platform hiccup for one
 * account shouldn't take down the sync for every other account, so
 * failures are swallowed here and surfaced only via how stale
 * followerCountSyncedAt gets. */
export async function syncAccountAnalytics(account: SocialAccount): Promise<void> {
  if (!ANALYTICS_SUPPORTED[account.platform]) return;
  const accessToken = decryptAccessToken(account);

  try {
    const insights = await fetchAccountInsights(account.platform, accessToken, account.externalId);
    if (insights) {
      await db.$transaction([
        db.socialAccount.update({
          where: { id: account.id },
          data: { followerCount: insights.followerCount, followerCountSyncedAt: new Date() },
        }),
        db.socialAccountSnapshot.create({
          data: { accountId: account.id, followerCount: insights.followerCount, profileViews: insights.profileViews },
        }),
      ]);
    }
  } catch (err) {
    console.error(`Analytics sync (account) failed for ${account.platform}/${account.id}`, err);
  }

  const targets = await db.socialPostTarget.findMany({
    where: { accountId: account.id, status: "PUBLISHED", externalPostId: { not: null } },
    select: { id: true, externalPostId: true },
  });

  for (const target of targets) {
    if (!target.externalPostId) continue;
    try {
      const post = await fetchPostInsights(account.platform, accessToken, target.externalPostId, account.scopes);
      if (!post) continue;
      await db.socialPostAnalytics.upsert({
        where: { postTargetId: target.id },
        create: { postTargetId: target.id, ...post, lastSyncedAt: new Date() },
        update: { ...post, lastSyncedAt: new Date() },
      });
    } catch (err) {
      console.error(`Analytics sync (post) failed for ${account.platform} target ${target.id}`, err);
    }
  }
}

/** Called from the daily cron (app/api/cron/socials-analytics-sync) and,
 * best-effort, right after a new account connects (see the OAuth
 * callback route) so there's at least one real data point without
 * waiting for the next scheduled run. */
export async function syncAllAccountsAnalytics(): Promise<{ synced: number }> {
  const accounts = await db.socialAccount.findMany({ where: { status: "ACTIVE" } });
  for (const account of accounts) {
    await syncAccountAnalytics(account);
  }
  return { synced: accounts.length };
}
