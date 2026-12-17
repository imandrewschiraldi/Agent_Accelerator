import { db } from "@/lib/db";

export type CreateSocialPostInput = {
  userId: string;
  content: string;
  mediaUrls: string[];
  accountIds: string[];
  clipSegmentId?: string | null;
  /** null/undefined means "publish as soon as possible" — set to now so
   * the cron engine (lib/socials/publishQueue.ts) picks it up on its next
   * run, same path as an explicitly scheduled future post. There is no
   * separate synchronous "publish immediately" code path; everything
   * flows through the queue. */
  scheduledAt?: string | null;
  requiresManagerApproval: boolean;
  utmCampaignTag?: string | null;
};

export async function createSocialPost(input: CreateSocialPostInput) {
  // Only the agent's own connected accounts can ever be targeted — never
  // trust accountIds from the client without this scoping check.
  const ownedAccounts = await db.socialAccount.findMany({
    where: { id: { in: input.accountIds }, userId: input.userId },
    select: { id: true },
  });
  if (ownedAccounts.length !== input.accountIds.length) {
    throw new Error("One or more selected accounts don't belong to you.");
  }
  if (ownedAccounts.length === 0) {
    throw new Error("Pick at least one connected account to post to.");
  }

  const scheduledAt = input.scheduledAt ? new Date(input.scheduledAt) : new Date();
  const status = input.requiresManagerApproval ? "PENDING_APPROVAL" : "SCHEDULED";

  return db.socialPost.create({
    data: {
      userId: input.userId,
      content: input.content,
      mediaUrls: input.mediaUrls,
      clipSegmentId: input.clipSegmentId ?? null,
      scheduledAt,
      requiresManagerApproval: input.requiresManagerApproval,
      utmCampaignTag: input.utmCampaignTag ?? null,
      status,
      targets: {
        create: ownedAccounts.map((account) => ({ accountId: account.id })),
      },
    },
    include: { targets: { include: { account: true } } },
  });
}

export async function listSocialPosts(userId: string) {
  return db.socialPost.findMany({
    where: { userId },
    orderBy: { scheduledAt: "desc" },
    include: {
      targets: {
        include: { account: { select: { platform: true, displayName: true, avatarUrl: true } } },
      },
    },
  });
}

/** Only a post that hasn't gone out yet can still be edited/cancelled —
 * once any target has started publishing, changing the content out from
 * under it would be confusing at best. */
function assertEditable(status: string) {
  if (status === "PUBLISHED" || status === "PUBLISHING") {
    throw new Error("This post has already gone out and can't be edited anymore.");
  }
}

export async function updateSocialPost(
  userId: string,
  postId: string,
  patch: Partial<Pick<CreateSocialPostInput, "content" | "mediaUrls" | "scheduledAt" | "utmCampaignTag">>,
) {
  const existing = await db.socialPost.findFirst({ where: { id: postId, userId } });
  if (!existing) throw new Error("Post not found.");
  assertEditable(existing.status);

  return db.socialPost.update({
    where: { id: postId },
    data: {
      ...(patch.content !== undefined && { content: patch.content }),
      ...(patch.mediaUrls !== undefined && { mediaUrls: patch.mediaUrls }),
      ...(patch.scheduledAt !== undefined && { scheduledAt: patch.scheduledAt ? new Date(patch.scheduledAt) : null }),
      ...(patch.utmCampaignTag !== undefined && { utmCampaignTag: patch.utmCampaignTag }),
    },
  });
}

export async function deleteSocialPost(userId: string, postId: string) {
  const existing = await db.socialPost.findFirst({ where: { id: postId, userId } });
  if (!existing) return;
  assertEditable(existing.status);
  await db.socialPost.delete({ where: { id: postId } });
}

/** Admin/manager approval for a post an agent flagged as needing it —
 * moves PENDING_APPROVAL to SCHEDULED so the publish cron will actually
 * pick it up on its next run; approving doesn't change scheduledAt, so a
 * post approved after its original time simply goes out on the very next
 * run instead of waiting for some later one. */
export async function approveSocialPost(approverId: string, postId: string) {
  const existing = await db.socialPost.findUnique({ where: { id: postId } });
  if (!existing) throw new Error("Post not found.");
  if (existing.status !== "PENDING_APPROVAL") {
    throw new Error("This post isn't waiting for approval.");
  }
  return db.socialPost.update({
    where: { id: postId },
    data: { status: "SCHEDULED", managerApprovedById: approverId, managerApprovedAt: new Date() },
  });
}
