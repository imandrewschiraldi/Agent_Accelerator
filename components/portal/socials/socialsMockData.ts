import type { SocialsPlatformKey } from "@/components/portal/Sidebar";

export type SocialsPost = {
  id: string;
  caption: string;
  publishedDate: string;
  publishedAgo: string;
  views: number;
  engagementPct?: number;
  isTrial?: boolean;
  // Only set when a post's own source platform isn't already implied by
  // context — i.e. the "All platforms" aggregate view, where topPosts mixes
  // posts from every platform together (see getSocialsAnalyticsAll below).
  // A single-platform view already knows its own platform from the page
  // itself, so this stays undefined there.
  platform?: SocialsPlatformKey;
};

export type SocialsAnalytics = {
  weeklyViews: { week: string; views: number }[];
  audience: { label: string; views: number; reach: number }[];
  byFormat: { label: string; views: number; reach: number }[];
  topPosts: SocialsPost[];
  mostRecent: SocialsPost[];
  followers: number;
  syncedMinutesAgo: number;
  // The summary stat-card row (reach/engagement/new followers/profile
  // visits + each one's "vs prior period" delta) — same placeholder
  // status as everything else in this file, just a few more mock fields
  // to round out that row until real per-platform API data lands.
  engagementRatePct: number;
  engagementRateDeltaPts: number;
  reachDeltaPct: number;
  newFollowers: number;
  newFollowersDelta: number;
  profileVisits: number;
  profileVisitsDeltaPct: number;
};

/** Realistic placeholder numbers standing in for real platform analytics
 * until Instagram (the first platform wired up) has real OAuth
 * and the Graph API actually backs these pages — see Connections. Kept in
 * one file so every per-platform page and the "All Platforms" aggregate
 * page read from the same shape. */
const BASE: Record<SocialsPlatformKey, SocialsAnalytics> = {
  instagram: {
    weeklyViews: [
      { week: "Nov 17", views: 42000 },
      { week: "Nov 24", views: 61000 },
      { week: "Dec 1", views: 58000 },
      { week: "Dec 8", views: 94000 },
      { week: "Dec 15", views: 578900 },
    ],
    audience: [
      { label: "Followers", views: 5479, reach: 2803 },
      { label: "Non-followers", views: 663000, reach: 504700 },
      { label: "Total", views: 668500, reach: 505400 },
    ],
    byFormat: [
      { label: "Reels", views: 1400000, reach: 526400 },
      { label: "Stories", views: 339900, reach: 17300 },
      { label: "Carousels", views: 226700, reach: 120900 },
    ],
    topPosts: [
      { id: "ig-1", caption: "she had no idea", publishedDate: "Dec 15, 2026", publishedAgo: "33h ago", views: 578900, engagementPct: 7.7, isTrial: true },
      { id: "ig-2", caption: "now we're dog parents, thank you lord", publishedDate: "Dec 14, 2026", publishedAgo: "2d ago", views: 202500, engagementPct: 7.8 },
      { id: "ig-3", caption: "don't miss out", publishedDate: "Dec 12, 2026", publishedAgo: "5d ago", views: 13700, engagementPct: 1.3 },
    ],
    mostRecent: [
      { id: "ig-1", caption: "she had no idea", publishedDate: "Dec 15, 2026", publishedAgo: "33h ago", views: 578900, isTrial: true },
      { id: "ig-2", caption: "now we're dog parents, thank you lord", publishedDate: "Dec 14, 2026", publishedAgo: "2d ago", views: 202500 },
      { id: "ig-4", caption: "i swear i don't think i'm cool, i just like loud bangs and pops", publishedDate: "Dec 13, 2026", publishedAgo: "3d ago", views: 8078, isTrial: true },
    ],
    followers: 5479,
    syncedMinutesAgo: 34,
    engagementRatePct: 7.8,
    engagementRateDeltaPts: 1.1,
    reachDeltaPct: 18,
    newFollowers: 420,
    newFollowersDelta: 85,
    profileVisits: 9800,
    profileVisitsDeltaPct: -3,
  },
  linkedin: {
    weeklyViews: [
      { week: "Nov 17", views: 4200 },
      { week: "Nov 24", views: 5800 },
      { week: "Dec 1", views: 6100 },
      { week: "Dec 8", views: 9400 },
      { week: "Dec 15", views: 22300 },
    ],
    audience: [
      { label: "Connections", views: 1840, reach: 1120 },
      { label: "Off-network", views: 20900, reach: 16200 },
      { label: "Total", views: 22740, reach: 17320 },
    ],
    byFormat: [
      { label: "Text post", views: 12400, reach: 9800 },
      { label: "Document", views: 6200, reach: 4900 },
      { label: "Video", views: 4100, reach: 2600 },
    ],
    topPosts: [
      { id: "li-1", caption: "3 things every new agent should know about contract levels", publishedDate: "Dec 15, 2026", publishedAgo: "2d ago", views: 9400, engagementPct: 5.6 },
      { id: "li-2", caption: "Why I left captive and went independent", publishedDate: "Dec 11, 2026", publishedAgo: "6d ago", views: 5200, engagementPct: 4.9 },
    ],
    mostRecent: [
      { id: "li-1", caption: "3 things every new agent should know about contract levels", publishedDate: "Dec 15, 2026", publishedAgo: "2d ago", views: 9400 },
      { id: "li-3", caption: "Recruiting update: we're growing the team", publishedDate: "Dec 13, 2026", publishedAgo: "4d ago", views: 2100 },
    ],
    followers: 1840,
    syncedMinutesAgo: 34,
    engagementRatePct: 5.4,
    engagementRateDeltaPts: 0.4,
    reachDeltaPct: 9,
    newFollowers: 38,
    newFollowersDelta: 6,
    profileVisits: 1100,
    profileVisitsDeltaPct: -1,
  },
  x: {
    weeklyViews: [
      { week: "Nov 17", views: 2100 },
      { week: "Nov 24", views: 3400 },
      { week: "Dec 1", views: 2800 },
      { week: "Dec 8", views: 5100 },
      { week: "Dec 15", views: 11900 },
    ],
    audience: [
      { label: "Followers", views: 980, reach: 610 },
      { label: "Non-followers", views: 10920, reach: 8400 },
      { label: "Total", views: 11900, reach: 9010 },
    ],
    byFormat: [
      { label: "Text", views: 6800, reach: 5200 },
      { label: "Image", views: 3900, reach: 2900 },
      { label: "Video", views: 1200, reach: 910 },
    ],
    topPosts: [{ id: "x-1", caption: "Hot take: the 0% to 20K tier is the real grind", publishedDate: "Dec 16, 2026", publishedAgo: "1d ago", views: 5100, engagementPct: 2.8 }],
    mostRecent: [{ id: "x-1", caption: "Hot take: the 0% to 20K tier is the real grind", publishedDate: "Dec 16, 2026", publishedAgo: "1d ago", views: 5100 }],
    followers: 980,
    syncedMinutesAgo: 34,
    engagementRatePct: 3.1,
    engagementRateDeltaPts: 0.3,
    reachDeltaPct: 12,
    newFollowers: 22,
    newFollowersDelta: 4,
    profileVisits: 540,
    profileVisitsDeltaPct: 2,
  },
  threads: {
    weeklyViews: [
      { week: "Nov 17", views: 1200 },
      { week: "Nov 24", views: 2600 },
      { week: "Dec 1", views: 2100 },
      { week: "Dec 8", views: 4300 },
      { week: "Dec 15", views: 9800 },
    ],
    audience: [
      { label: "Followers", views: 620, reach: 410 },
      { label: "Non-followers", views: 9180, reach: 7100 },
      { label: "Total", views: 9800, reach: 7510 },
    ],
    byFormat: [
      { label: "Text", views: 7200, reach: 5600 },
      { label: "Image", views: 2600, reach: 1910 },
    ],
    topPosts: [{ id: "th-1", caption: "the one piece of advice every new agent ignores", publishedDate: "Dec 15, 2026", publishedAgo: "2d ago", views: 4300, engagementPct: 3.9 }],
    mostRecent: [{ id: "th-1", caption: "the one piece of advice every new agent ignores", publishedDate: "Dec 15, 2026", publishedAgo: "2d ago", views: 4300 }],
    followers: 620,
    syncedMinutesAgo: 34,
    engagementRatePct: 4.2,
    engagementRateDeltaPts: 0.5,
    reachDeltaPct: 15,
    newFollowers: 19,
    newFollowersDelta: 5,
    profileVisits: 410,
    profileVisitsDeltaPct: 4,
  },
  tiktok: {
    weeklyViews: [
      { week: "Nov 17", views: 51000 },
      { week: "Nov 24", views: 78000 },
      { week: "Dec 1", views: 69000 },
      { week: "Dec 8", views: 132000 },
      { week: "Dec 15", views: 341200 },
    ],
    audience: [
      { label: "Followers", views: 8900, reach: 5200 },
      { label: "Non-followers", views: 332300, reach: 281600 },
      { label: "Total", views: 341200, reach: 286800 },
    ],
    byFormat: [{ label: "Short video", views: 341200, reach: 286800 }],
    topPosts: [
      { id: "tt-1", caption: "pov: you just got your first 100% contract", publishedDate: "Dec 16, 2026", publishedAgo: "14h ago", views: 211400, engagementPct: 9.2, isTrial: true },
      { id: "tt-2", caption: "day in the life of a final expense agent", publishedDate: "Dec 15, 2026", publishedAgo: "2d ago", views: 92300, engagementPct: 6.1 },
    ],
    mostRecent: [
      { id: "tt-1", caption: "pov: you just got your first 100% contract", publishedDate: "Dec 16, 2026", publishedAgo: "14h ago", views: 211400, isTrial: true },
      { id: "tt-2", caption: "day in the life of a final expense agent", publishedDate: "Dec 15, 2026", publishedAgo: "2d ago", views: 92300 },
    ],
    followers: 8900,
    syncedMinutesAgo: 34,
    engagementRatePct: 9.1,
    engagementRateDeltaPts: 1.6,
    reachDeltaPct: 24,
    newFollowers: 610,
    newFollowersDelta: 140,
    profileVisits: 5200,
    profileVisitsDeltaPct: 6,
  },
};

export function getSocialsAnalytics(platform: SocialsPlatformKey): SocialsAnalytics {
  return BASE[platform];
}

/** "All Platforms" sums every platform's own series/tables together and
 * concatenates + re-sorts the post lists — not a separately hand-written
 * dataset, so it can never silently drift out of sync with the six
 * individual platforms' numbers above. */
export function getSocialsAnalyticsAll(): SocialsAnalytics {
  const all = Object.values(BASE);
  const weeks = all[0].weeklyViews.map((w, i) => ({
    week: w.week,
    views: all.reduce((sum, p) => sum + p.weeklyViews[i].views, 0),
  }));
  const sumRows = (key: "audience" | "byFormat") => {
    const labels = new Map<string, { views: number; reach: number }>();
    for (const platform of all) {
      for (const row of platform[key]) {
        const existing = labels.get(row.label) ?? { views: 0, reach: 0 };
        labels.set(row.label, { views: existing.views + row.views, reach: existing.reach + row.reach });
      }
    }
    return Array.from(labels, ([label, v]) => ({ label, ...v }));
  };
  // Stamped with each post's own source platform here (not in BASE itself)
  // since that's only ambiguous once posts from every platform are mixed
  // together — a single-platform view already knows its platform from the
  // page it's on.
  const taggedEntries = Object.entries(BASE) as [SocialsPlatformKey, SocialsAnalytics][];
  const posts = taggedEntries
    .flatMap(([platform, data]) => data.topPosts.map((post) => ({ ...post, platform })))
    .sort((a, b) => b.views - a.views)
    .slice(0, 5);
  const recent = taggedEntries
    .flatMap(([platform, data]) => data.mostRecent.map((post) => ({ ...post, platform })))
    .slice(0, 5);
  // Simple average across platforms for the rate-shaped fields (percentages
  // and point deltas don't sum meaningfully); everything else is a total.
  const avg = (key: "engagementRatePct" | "engagementRateDeltaPts" | "reachDeltaPct" | "profileVisitsDeltaPct") =>
    all.reduce((sum, p) => sum + p[key], 0) / all.length;
  return {
    weeklyViews: weeks,
    audience: sumRows("audience"),
    byFormat: sumRows("byFormat"),
    topPosts: posts,
    mostRecent: recent,
    followers: all.reduce((sum, p) => sum + p.followers, 0),
    syncedMinutesAgo: Math.min(...all.map((p) => p.syncedMinutesAgo)),
    engagementRatePct: avg("engagementRatePct"),
    engagementRateDeltaPts: avg("engagementRateDeltaPts"),
    reachDeltaPct: avg("reachDeltaPct"),
    newFollowers: all.reduce((sum, p) => sum + p.newFollowers, 0),
    newFollowersDelta: all.reduce((sum, p) => sum + p.newFollowersDelta, 0),
    profileVisits: all.reduce((sum, p) => sum + p.profileVisits, 0),
    profileVisitsDeltaPct: avg("profileVisitsDeltaPct"),
  };
}
