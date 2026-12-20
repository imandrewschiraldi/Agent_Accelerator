import { db } from "@/lib/db";
import { getAgencySettings } from "@/lib/agencySettings";
import { zonedWallTimeToInstant } from "@/lib/timeZoneMath";
import type { SocialAccount, SocialPlatform } from "@prisma/client";

const QUOTE_PLATFORMS: SocialPlatform[] = ["THREADS", "X"];
/** No per-agent timezone concept exists for this agency-wide auto-poster
 * (it isn't tied to any one agent's own Profile timeZone), so posting
 * times are computed in one fixed zone for the whole agency. */
const ZONE = "America/New_York";
const WINDOW_START_HOUR = 8;
const WINDOW_END_HOUR = 21;

function randomInt(min: number, max: number): number {
  return min + Math.floor(Math.random() * (max - min + 1));
}

/** A uniformly-random non-empty subset of `items` — enumerating every
 * subset is fine at the size this ever runs at (at most the 2 quote
 * platforms, per user). */
function randomNonEmptySubset<T>(items: T[]): T[] {
  if (items.length <= 1) return items;
  const subsets: T[][] = [];
  for (let mask = 1; mask < 1 << items.length; mask++) {
    subsets.push(items.filter((_, i) => mask & (1 << i)));
  }
  return subsets[randomInt(0, subsets.length - 1)];
}

function randomTimeToday(): Date {
  return zonedWallTimeToInstant(randomInt(WINDOW_START_HOUR, WINDOW_END_HOUR), randomInt(0, 59), ZONE);
}

/** Guards against the once-daily cron somehow firing more than once in the
 * same local day — true once any quote has been marked used since local
 * midnight. */
async function alreadyScheduledToday(): Promise<boolean> {
  const midnight = zonedWallTimeToInstant(0, 0, ZONE);
  const usedToday = await db.quoteBankItem.findFirst({ where: { usedAt: { gte: midnight } } });
  return usedToday !== null;
}

/** Fires once daily (see app/api/cron/socials-quote-schedule/route.ts):
 * picks 1-3 random times for today, and for each, the next unused quote
 * plus — independently for every agent with a connected Threads and/or X
 * account — a random non-empty subset of their connected ones among those
 * two, posting the same quote as plain text with no media. Agents with
 * neither connected are skipped entirely; this never touches Instagram,
 * LinkedIn, or TikTok. */
export async function scheduleQuotePostsForToday(): Promise<{ scheduled: number; skipped?: string }> {
  const settings = await getAgencySettings();
  if (!settings.quoteAutoPostEnabled) return { scheduled: 0, skipped: "auto-posting is disabled" };
  if (await alreadyScheduledToday()) return { scheduled: 0, skipped: "already scheduled today" };

  const accounts = await db.socialAccount.findMany({
    where: { platform: { in: QUOTE_PLATFORMS }, status: "ACTIVE" },
  });
  const accountsByUser = new Map<string, SocialAccount[]>();
  for (const account of accounts) {
    const list = accountsByUser.get(account.userId) ?? [];
    list.push(account);
    accountsByUser.set(account.userId, list);
  }
  if (accountsByUser.size === 0) return { scheduled: 0, skipped: "no agent has Threads or X connected" };

  const occurrences = randomInt(1, 3);
  let scheduled = 0;

  for (let i = 0; i < occurrences; i++) {
    const quote = await db.quoteBankItem.findFirst({ where: { usedAt: null }, orderBy: { sequence: "asc" } });
    if (!quote) break; // bank exhausted — nothing left to post

    const scheduledAt = randomTimeToday();
    let lastPostId: string | null = null;

    for (const [userId, userAccounts] of accountsByUser) {
      const chosen = randomNonEmptySubset(userAccounts);
      const post = await db.socialPost.create({
        data: {
          userId,
          content: quote.text,
          status: "SCHEDULED",
          scheduledAt,
          targets: { create: chosen.map((account) => ({ accountId: account.id })) },
        },
      });
      lastPostId = post.id;
    }

    // Best-effort reference for display — with more than one agent
    // connected, this only ever points at the last one's post, since the
    // field holds a single id. Good enough: it's informational, not relied
    // on for correctness.
    await db.quoteBankItem.update({ where: { id: quote.id }, data: { usedAt: new Date(), socialPostId: lastPostId } });
    scheduled++;
  }

  return { scheduled };
}
