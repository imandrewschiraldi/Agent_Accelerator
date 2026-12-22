import { z } from "zod";
import { zodOutputFormat } from "@anthropic-ai/sdk/helpers/zod";
import { getAnthropicClient } from "@/lib/outbound/ai/client";
import { db } from "@/lib/db";
import { zonedWallTimeToInstant } from "@/lib/timeZoneMath";
import type { SocialPlatform } from "@prisma/client";

const PLATFORM_ENUM: Record<string, SocialPlatform> = {
  instagram: "INSTAGRAM",
  linkedin: "LINKEDIN",
  x: "X",
  threads: "THREADS",
  tiktok: "TIKTOK",
};

const ScheduleIntentSchema = z.object({
  understood: z
    .boolean()
    .describe("False if this message isn't a real, specific-enough scheduling request to act on (too vague, no platform named, off-topic, etc.)."),
  platformKeys: z.array(z.enum(["instagram", "linkedin", "x", "threads", "tiktok"])).describe("Which platforms to post to."),
  totalPosts: z.number().int().min(1).max(500).describe("Total number of Quote Bank quotes to schedule."),
  postsPerDay: z.number().int().min(1).max(10).describe("How many posts per day — infer from a stated duration if given instead of a rate."),
  reply: z
    .string()
    .describe(
      "A short (1-2 sentence) natural-language reply. If understood, describe the plan in plain terms. If not understood, say what's missing or ask a brief clarifying question instead.",
    ),
});

export type AskResult = { reply: string; scheduledCount?: number };

const ZONE = "America/New_York";
const DAY_START_HOUR = 9;
const DAY_END_HOUR = 20;

/** The Dashboard's own "Ask AI anything" bar (see Main.dc.html) — unlike
 * Composer's AI Scheduling Assistant (which only drafts a caption), this
 * one is a real, working bulk-scheduler: it parses a command like
 * "Schedule the next 100 quotes, 3x a day for the next month, to X and
 * Threads" into structured parameters, then actually creates the
 * SocialPost rows against the signed-in agent's own connected accounts —
 * same data path as Composer or the daily quote auto-scheduler, just
 * triggered by one typed instruction instead of a form. Every post this
 * creates lands as a normal SCHEDULED post, reviewable/cancelable from
 * Composer's own queue same as any other post — nothing posts instantly. */
export async function runSchedulingAssistant(userId: string, message: string): Promise<AskResult> {
  const system = `You help a final-expense insurance agent schedule Quote Bank content (short motivational/sales quotes) to their own already-connected social accounts, from one typed instruction.

Parse the request into:
- platformKeys: which of instagram/linkedin/x/threads/tiktok they mean (match "X"/"Twitter" to x, etc.)
- totalPosts: how many quotes total
- postsPerDay: how many per day — if they gave a duration ("for the next month") instead of a rate, work out a postsPerDay that roughly fits totalPosts into that duration
- reply: a short, friendly confirmation of the plan in your own words

Set understood=false only if the message isn't a real scheduling request at all (no platform mentioned, or clearly off-topic) — don't ask for exact numbers if the request is reasonably clear, just use sensible defaults (e.g. "a few quotes" -> 10, no stated cadence -> 1/day).`;

  const response = await getAnthropicClient().messages.parse({
    model: "claude-sonnet-5-5",
    max_tokens: 400,
    system,
    messages: [{ role: "user", content: message }],
    output_config: { format: zodOutputFormat(ScheduleIntentSchema) },
  });
  const intent = response.parsed_output;

  if (!intent || !intent.understood || intent.platformKeys.length === 0) {
    return {
      reply:
        intent?.reply ??
        'I didn\'t catch a schedulable request there — try something like "schedule the next 50 quotes, 2x a day, to Instagram and Threads."',
    };
  }

  const platforms = intent.platformKeys.map((k) => PLATFORM_ENUM[k]);
  const accounts = await db.socialAccount.findMany({ where: { userId, status: "ACTIVE", platform: { in: platforms } } });
  if (accounts.length === 0) {
    return { reply: "None of those platforms are connected yet — connect at least one in Accounts first." };
  }
  const connected = new Set(accounts.map((a) => a.platform));
  const missing = platforms.filter((p) => !connected.has(p));

  const quotes = await db.quoteBankItem.findMany({
    where: { usedAt: null },
    orderBy: { sequence: "asc" },
    take: intent.totalPosts,
  });
  if (quotes.length === 0) {
    return { reply: "The Quote Bank is empty right now — nothing left to schedule." };
  }

  let firstScheduledAt: Date | null = null;
  for (let i = 0; i < quotes.length; i++) {
    const quote = quotes[i];
    const dayIndex = Math.floor(i / intent.postsPerDay);
    const slotIndex = i % intent.postsPerDay;
    const slotFraction = intent.postsPerDay === 1 ? 0.5 : slotIndex / (intent.postsPerDay - 1);
    const hour = Math.round(DAY_START_HOUR + slotFraction * (DAY_END_HOUR - DAY_START_HOUR));
    const referenceDate = new Date();
    referenceDate.setDate(referenceDate.getDate() + dayIndex);
    const scheduledAt = zonedWallTimeToInstant(hour, 0, ZONE, referenceDate);

    const post = await db.socialPost.create({
      data: {
        userId,
        content: quote.text,
        status: "SCHEDULED",
        scheduledAt,
        targets: { create: accounts.map((a) => ({ accountId: a.id })) },
      },
    });
    await db.quoteBankItem.update({ where: { id: quote.id }, data: { usedAt: new Date(), socialPostId: post.id } });
    if (!firstScheduledAt || scheduledAt < firstScheduledAt) firstScheduledAt = scheduledAt;
  }

  const shortfall = intent.totalPosts - quotes.length;
  const shortfallNote = shortfall > 0 ? ` The Quote Bank only had ${quotes.length} left, so that's all that got scheduled.` : "";
  const missingNote = missing.length > 0 ? ` ${missing.join(", ")} isn't connected, so those were skipped.` : "";

  return {
    reply: `Scheduled ${quotes.length} post${quotes.length === 1 ? "" : "s"}.${missingNote}${shortfallNote} First one goes out ${firstScheduledAt?.toLocaleString() ?? "soon"}.`,
    scheduledCount: quotes.length,
  };
}
