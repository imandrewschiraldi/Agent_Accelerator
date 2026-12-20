import { db } from "@/lib/db";
import { decryptAccessToken } from "@/lib/socials/tokenCrypto";
import { publishToPlatform } from "@/lib/socials/publish";

/** Fires every due SocialPost — called from the cron route
 * (app/api/cron/socials-publish/route.ts). A post is "due" once its
 * scheduledAt has passed and it isn't sitting behind a manager-approval
 * gate (requiresManagerApproval=false, or an approval already recorded —
 * enforced by only ever selecting SCHEDULED rows, never
 * PENDING_APPROVAL ones, since approveSocialPost is what moves a post out
 * of that status in the first place). */
export async function processDueSocialPosts(): Promise<{ processed: number }> {
  const duePosts = await db.socialPost.findMany({
    where: { status: "SCHEDULED", scheduledAt: { lte: new Date() } },
    include: { targets: { where: { status: "PENDING" }, include: { account: true } } },
    take: 25,
  });

  for (const post of duePosts) {
    await db.socialPost.update({ where: { id: post.id }, data: { status: "PUBLISHING" } });

    let anySucceeded = false;
    let anyFailed = false;

    for (const target of post.targets) {
      try {
        const accessToken = decryptAccessToken(target.account);
        const result = await publishToPlatform(target.account.platform, {
          accessToken,
          externalId: target.account.externalId,
          content: appendUtm(post.content, post.utmCampaignTag),
          mediaUrls: post.mediaUrls,
          format: post.format,
        });
        await db.socialPostTarget.update({
          where: { id: target.id },
          data: { status: "PUBLISHED", externalPostId: result.externalPostId, publishedAt: new Date() },
        });
        anySucceeded = true;
      } catch (err) {
        const message = err instanceof Error ? err.message : "Unknown publish error.";
        await db.socialPostTarget.update({ where: { id: target.id }, data: { status: "FAILED", errorMessage: message } });
        anyFailed = true;
      }
    }

    await db.socialPost.update({
      where: { id: post.id },
      data: {
        status: anySucceeded ? "PUBLISHED" : anyFailed ? "FAILED" : "PUBLISHED",
        publishedAt: anySucceeded ? new Date() : undefined,
      },
    });
  }

  return { processed: duePosts.length };
}

/** Appended at publish time, not stored pre-joined into `content` — an
 * edit to the agent's own funnel link only needs to change
 * utmCampaignTag, not rewrite every past post. */
function appendUtm(content: string, utmCampaignTag: string | null): string {
  if (!utmCampaignTag) return content;
  return `${content}\n\n${utmCampaignTag}`;
}
