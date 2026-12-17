import type { Prisma, SocialPlatform } from "@prisma/client";
import { db } from "@/lib/db";
import { encryptTokens } from "@/lib/socials/tokenCrypto";
import type { ConnectedProfile, OAuthTokenResult } from "@/lib/socials/oauth/types";

/** Creates or refreshes one agent's own connected account after a
 * successful OAuth callback — keyed on (userId, platform, externalId), so
 * reconnecting the same account updates its tokens in place rather than
 * creating a duplicate row. */
export async function upsertSocialAccount({
  userId,
  platform,
  profile,
  tokens,
}: {
  userId: string;
  platform: SocialPlatform;
  profile: ConnectedProfile;
  tokens: OAuthTokenResult;
}) {
  // Facebook's own posting token is the linked Page's access token
  // (profile.metadata.pageAccessToken) rather than the user token
  // exchangeCode actually returned — every other platform posts with the
  // user token itself, so this only ever substitutes for Facebook.
  const accessTokenToStore =
    typeof profile.metadata?.pageAccessToken === "string" ? profile.metadata.pageAccessToken : tokens.accessToken;

  const encrypted = encryptTokens(accessTokenToStore, tokens.refreshToken ?? null);
  const tokenExpiresAt = tokens.expiresInSeconds ? new Date(Date.now() + tokens.expiresInSeconds * 1000) : null;
  const metadata = profile.metadata as Prisma.InputJsonValue | undefined;

  await db.socialAccount.upsert({
    where: { userId_platform_externalId: { userId, platform, externalId: profile.externalId } },
    create: {
      userId,
      platform,
      externalId: profile.externalId,
      displayName: profile.displayName,
      avatarUrl: profile.avatarUrl,
      scopes: tokens.grantedScopes ?? [],
      status: "ACTIVE",
      metadata,
      tokenExpiresAt,
      ...encrypted,
    },
    update: {
      displayName: profile.displayName,
      avatarUrl: profile.avatarUrl,
      status: "ACTIVE",
      metadata,
      tokenExpiresAt,
      ...encrypted,
    },
  });
}

export async function listSocialAccounts(userId: string) {
  return db.socialAccount.findMany({
    where: { userId },
    select: {
      id: true,
      platform: true,
      externalId: true,
      displayName: true,
      avatarUrl: true,
      status: true,
      tokenExpiresAt: true,
      createdAt: true,
    },
    orderBy: { createdAt: "asc" },
  });
}

export async function disconnectSocialAccount(userId: string, accountId: string) {
  // Scoped by userId too, not just the row id — an agent can only ever
  // disconnect their own account, never guess another agent's id into
  // this call.
  await db.socialAccount.deleteMany({ where: { id: accountId, userId } });
}
