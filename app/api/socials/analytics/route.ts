import { NextRequest, NextResponse } from "next/server";
import type { SocialPlatform } from "@prisma/client";
import { requireAnyRole } from "@/lib/apiAuth";
import { db } from "@/lib/db";
import { ANALYTICS_SUPPORTED } from "@/lib/socials/analytics";

export const dynamic = "force-dynamic";

const PLATFORM_ENUM: Record<string, SocialPlatform> = {
  instagram: "INSTAGRAM",
  linkedin: "LINKEDIN",
  x: "X",
  threads: "THREADS",
  tiktok: "TIKTOK",
};

const RANGE_DAYS: Record<string, number> = { "7d": 7, "30d": 30, "90d": 90 };

function startOfWeek(d: Date): Date {
  const copy = new Date(d);
  copy.setHours(0, 0, 0, 0);
  copy.setDate(copy.getDate() - copy.getDay());
  return copy;
}

/** Real per-platform analytics — see lib/socials/analytics.ts for how the
 * numbers underneath this get synced from each platform's own API. No
 * mock data: a number that genuinely isn't available (LinkedIn, or a
 * platform with no synced history yet) comes back as null/empty instead
 * of a fabricated placeholder. */
export async function GET(request: NextRequest) {
  const guard = await requireAnyRole();
  if ("error" in guard) return guard.error;
  const userId = guard.session.user.id;

  const url = new URL(request.url);
  const platformParam = url.searchParams.get("platform") ?? "all";
  const rangeParam = url.searchParams.get("range") ?? "30d";
  const rangeDays = RANGE_DAYS[rangeParam] ?? 30;
  const platform = PLATFORM_ENUM[platformParam];

  const now = new Date();
  const periodStart = new Date(now);
  periodStart.setDate(periodStart.getDate() - rangeDays);
  const priorStart = new Date(periodStart);
  priorStart.setDate(priorStart.getDate() - rangeDays);

  const accounts = await db.socialAccount.findMany({
    where: { userId, status: "ACTIVE", ...(platform ? { platform } : {}) },
  });

  if (accounts.length === 0) {
    return NextResponse.json({
      connected: false,
      unavailablePlatform: platform && !ANALYTICS_SUPPORTED[platform] ? platform : null,
      followers: 0,
      syncedMinutesAgo: null,
      reach: 0,
      reachDeltaPct: 0,
      engagementRatePct: 0,
      engagementRateDeltaPts: 0,
      newFollowers: 0,
      newFollowersDelta: 0,
      profileVisits: 0,
      profileVisitsDeltaPct: 0,
      weeklyViews: [],
      byPlatform: [],
      topPosts: [],
      mostRecent: [],
    });
  }

  const accountIds = accounts.map((a) => a.id);

  const [snapshotsInRange, snapshotsBeforeRange, currentTargets, priorTargets] = await Promise.all([
    db.socialAccountSnapshot.findMany({
      where: { accountId: { in: accountIds }, takenAt: { gte: periodStart } },
      orderBy: { takenAt: "asc" },
    }),
    db.socialAccountSnapshot.findMany({
      where: { accountId: { in: accountIds }, takenAt: { lt: periodStart } },
      orderBy: { takenAt: "desc" },
      distinct: ["accountId"],
    }),
    db.socialPostTarget.findMany({
      where: { accountId: { in: accountIds }, status: "PUBLISHED", publishedAt: { gte: periodStart } },
      include: { analytics: true, account: { select: { platform: true } }, post: { select: { content: true, publishedAt: true } } },
    }),
    db.socialPostTarget.findMany({
      where: { accountId: { in: accountIds }, status: "PUBLISHED", publishedAt: { gte: priorStart, lt: periodStart } },
      include: { analytics: true },
    }),
  ]);

  // --- Followers: latest snapshot per account in-range minus the one
  // right before the range started (falls back to 0 for an account with
  // no history yet before this range — reads as "no change" rather than
  // a fabricated number).
  const latestInRangeByAccount = new Map<string, number>();
  for (const s of snapshotsInRange) latestInRangeByAccount.set(s.accountId, s.followerCount);
  const beforeRangeByAccount = new Map(snapshotsBeforeRange.map((s) => [s.accountId, s.followerCount]));
  let newFollowers = 0;
  let followers = 0;
  for (const account of accounts) {
    const current = latestInRangeByAccount.get(account.id) ?? account.followerCount ?? 0;
    const before = beforeRangeByAccount.get(account.id) ?? current;
    newFollowers += current - before;
    followers += account.followerCount ?? current;
  }

  // Same shape, shifted one period back, for the "vs prior" deltas.
  const priorSnapshots = await db.socialAccountSnapshot.findMany({
    where: { accountId: { in: accountIds }, takenAt: { gte: priorStart, lt: periodStart } },
    orderBy: { takenAt: "asc" },
  });
  const priorBefore = await db.socialAccountSnapshot.findMany({
    where: { accountId: { in: accountIds }, takenAt: { lt: priorStart } },
    orderBy: { takenAt: "desc" },
    distinct: ["accountId"],
  });
  const priorLatestByAccount = new Map<string, number>();
  for (const s of priorSnapshots) priorLatestByAccount.set(s.accountId, s.followerCount);
  const priorBeforeByAccount = new Map(priorBefore.map((s) => [s.accountId, s.followerCount]));
  let priorNewFollowers = 0;
  for (const account of accounts) {
    const current = priorLatestByAccount.get(account.id);
    if (current === undefined) continue;
    const before = priorBeforeByAccount.get(account.id) ?? current;
    priorNewFollowers += current - before;
  }
  const newFollowersDelta = newFollowers - priorNewFollowers;

  const profileVisits = snapshotsInRange.reduce((sum, s) => sum + s.profileViews, 0);
  const priorProfileVisits = priorSnapshots.reduce((sum, s) => sum + s.profileViews, 0);
  const profileVisitsDeltaPct = priorProfileVisits > 0 ? Math.round(((profileVisits - priorProfileVisits) / priorProfileVisits) * 1000) / 10 : 0;

  // --- Reach + engagement, from real synced post analytics.
  type AnalyticsBearing = { analytics: { views: number; likes: number; comments: number; shares: number } | null };
  const sumViews = (rows: AnalyticsBearing[]) => rows.reduce((sum, t) => sum + (t.analytics?.views ?? 0), 0);
  const sumEngagement = (rows: AnalyticsBearing[]) =>
    rows.reduce((sum, t) => sum + (t.analytics ? t.analytics.likes + t.analytics.comments + t.analytics.shares : 0), 0);

  const reach = sumViews(currentTargets);
  const priorReach = sumViews(priorTargets);
  const reachDeltaPct = priorReach > 0 ? Math.round(((reach - priorReach) / priorReach) * 1000) / 10 : 0;

  const engagementRatePct = reach > 0 ? Math.round((sumEngagement(currentTargets) / reach) * 1000) / 10 : 0;
  const priorEngagementRatePct = priorReach > 0 ? Math.round((sumEngagement(priorTargets) / priorReach) * 1000) / 10 : 0;
  const engagementRateDeltaPts = Math.round((engagementRatePct - priorEngagementRatePct) * 10) / 10;

  // --- Weekly views, from real published-post analytics.
  const weekBuckets = new Map<string, number>();
  for (const t of currentTargets) {
    if (!t.post.publishedAt) continue;
    const weekLabel = startOfWeek(t.post.publishedAt).toLocaleDateString("en-US", { month: "short", day: "numeric" });
    weekBuckets.set(weekLabel, (weekBuckets.get(weekLabel) ?? 0) + (t.analytics?.views ?? 0));
  }
  const weeklyViews = Array.from(weekBuckets.entries())
    .map(([week, views]) => ({ week, views }))
    .sort((a, b) => new Date(a.week).getTime() - new Date(b.week).getTime());

  // --- By platform (replaces the old mock "by audience" split — a real
  // breakdown this app can actually back, instead of a demographic split
  // no platform here exposes consistently).
  const byPlatformMap = new Map<SocialPlatform, { views: number; reach: number }>();
  for (const t of currentTargets) {
    const key = t.account.platform;
    const entry = byPlatformMap.get(key) ?? { views: 0, reach: 0 };
    entry.views += t.analytics?.views ?? 0;
    entry.reach += t.analytics?.views ?? 0;
    byPlatformMap.set(key, entry);
  }
  const byPlatform = Array.from(byPlatformMap.entries()).map(([key, v]) => ({ label: key, views: v.views, reach: v.reach }));

  // --- Posts, newest and top by views — real SocialPost rows.
  const toPost = (t: (typeof currentTargets)[number]) => ({
    id: t.id,
    caption: t.post.content,
    publishedAt: t.post.publishedAt,
    views: t.analytics?.views ?? 0,
    likes: t.analytics?.likes ?? 0,
    comments: t.analytics?.comments ?? 0,
    platform: t.account.platform,
  });
  const mostRecent = [...currentTargets]
    .sort((a, b) => (b.post.publishedAt?.getTime() ?? 0) - (a.post.publishedAt?.getTime() ?? 0))
    .slice(0, 5)
    .map(toPost);
  const topPosts = [...currentTargets]
    .sort((a, b) => (b.analytics?.views ?? 0) - (a.analytics?.views ?? 0))
    .slice(0, 5)
    .map(toPost);

  const mostRecentSync = accounts.reduce<Date | null>((latest, a) => {
    if (!a.followerCountSyncedAt) return latest;
    return !latest || a.followerCountSyncedAt > latest ? a.followerCountSyncedAt : latest;
  }, null);

  return NextResponse.json({
    connected: true,
    unavailablePlatform: platform && !ANALYTICS_SUPPORTED[platform] ? platform : null,
    followers,
    syncedMinutesAgo: mostRecentSync ? Math.round((Date.now() - mostRecentSync.getTime()) / 60000) : null,
    reach,
    reachDeltaPct,
    engagementRatePct,
    engagementRateDeltaPts,
    newFollowers,
    newFollowersDelta,
    profileVisits,
    profileVisitsDeltaPct,
    weeklyViews,
    byPlatform,
    topPosts,
    mostRecent,
  });
}
