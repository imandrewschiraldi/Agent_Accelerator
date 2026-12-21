import { NextResponse } from "next/server";
import { requireAnyRole } from "@/lib/apiAuth";
import { db } from "@/lib/db";

export const dynamic = "force-dynamic";

/** Powers the Social Suite's own Dashboard (see SocialsDashboard.tsx) —
 * every number here is real (connected accounts, actual posts/clips/quote
 * queue), not the mockup's illustrative sample data. Engagement-rate and
 * the AI-suggestions feed need per-platform analytics this app doesn't
 * pull yet (see socialsMockData.ts's own "mock data" label on the
 * Analytics page) — left out here rather than faked. */
export async function GET() {
  const guard = await requireAnyRole();
  if ("error" in guard) return guard.error;
  const userId = guard.session.user.id;

  const now = new Date();
  const startOfWeek = new Date(now);
  startOfWeek.setHours(0, 0, 0, 0);
  startOfWeek.setDate(startOfWeek.getDate() - startOfWeek.getDay());

  const [platformsConnected, postsThisWeek, clipSegments, sourceVideos, quoteQueueRemaining, queue] =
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
    ]);

  return NextResponse.json({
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
  });
}
