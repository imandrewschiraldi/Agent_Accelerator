import { NextResponse } from "next/server";
import { requireAnyRole } from "@/lib/apiAuth";
import { db } from "@/lib/db";

export const dynamic = "force-dynamic";

/** Powers the Social Suite's own Dashboard (see SocialsDashboard.tsx) —
 * every number here is real (connected accounts, actual posts/clips/quote
 * queue). Real per-platform engagement rate now exists too (see
 * /api/socials/analytics and lib/socials/analytics.ts) but isn't
 * surfaced on this particular page yet — left out here rather than
 * faked. */
export async function GET() {
  const guard = await requireAnyRole();
  if ("error" in guard) return guard.error;
  const userId = guard.session.user.id;

  const now = new Date();
  const startOfWeek = new Date(now);
  startOfWeek.setHours(0, 0, 0, 0);
  startOfWeek.setDate(startOfWeek.getDate() - startOfWeek.getDay());

  const [platformsConnected, postsThisWeek, clipSegments, sourceVideos, quoteQueueRemaining, queue, recentClips] =
    await Promise.all([
      db.socialAccount.count({ where: { userId, status: "ACTIVE" } }),
      db.socialPost.count({
        where: { userId, OR: [{ publishedAt: { gte: startOfWeek } }, { scheduledAt: { gte: startOfWeek } }] },
      }),
      db.clipSegment.count({ where: { clip: { userId } } }),
      db.clip.count({ where: { userId, status: "COMPLETED" } }),
      db.quoteBankItem.count({ where: { usedAt: null } }),
      db.socialPost.findMany({
        where: { userId, status: { in: ["SCHEDULED", "PENDING_APPROVAL"] } },
        orderBy: { scheduledAt: "asc" },
        take: 4,
        include: {
          targets: { include: { account: { select: { platform: true } } } },
        },
      }),
      db.clipSegment.findMany({
        where: { clip: { userId } },
        orderBy: { createdAt: "desc" },
        take: 4,
        include: { posts: { include: { targets: { include: { account: { select: { platform: true } } } } }, take: 1 } },
      }),
    ]);

  return NextResponse.json({
    userName: guard.session.user.name ?? null,
    platformsConnected,
    postsThisWeek,
    clipSegments,
    sourceVideos,
    quoteQueueRemaining,
    queue: queue.map((p) => ({
      id: p.id,
      content: p.content,
      status: p.status,
      scheduledAt: p.scheduledAt,
      platforms: p.targets.map((t) => t.account.platform),
    })),
    // Real — empty until the AI clip pipeline that actually fills
    // ClipSegment rows exists (see lib/socials/clipPipeline.ts); never
    // backfilled with sample content here.
    recentClips: recentClips.map((c) => ({
      id: c.id,
      caption: c.suggestedCaption ?? c.title,
      hookScore: c.hookScore,
      durationSeconds: Math.max(0, Math.round(c.endSeconds - c.startSeconds)),
      platforms: c.posts[0]?.targets.map((t) => t.account.platform) ?? [],
    })),
  });
}
