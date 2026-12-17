import type { SocialPlatform } from "@prisma/client";
import { instagramAdapter, facebookAdapter, threadsAdapter } from "@/lib/socials/oauth/meta";
import { linkedinAdapter } from "@/lib/socials/oauth/linkedin";
import { xAdapter } from "@/lib/socials/oauth/x";
import { tiktokAdapter } from "@/lib/socials/oauth/tiktok";
import type { PlatformOAuthAdapter } from "@/lib/socials/oauth/types";

export const OAUTH_ADAPTERS: Record<SocialPlatform, PlatformOAuthAdapter> = {
  INSTAGRAM: instagramAdapter,
  FACEBOOK: facebookAdapter,
  THREADS: threadsAdapter,
  LINKEDIN: linkedinAdapter,
  X: xAdapter,
  TIKTOK: tiktokAdapter,
};

// The lowercase URL segment each platform's /start and /callback routes
// use (app/api/socials/oauth/[platform]/...) — kept as an explicit map
// rather than `.toLowerCase()`'ing the enum so a route typo 404s instead
// of silently resolving to the wrong platform.
export const PLATFORM_SLUGS: Record<SocialPlatform, string> = {
  INSTAGRAM: "instagram",
  FACEBOOK: "facebook",
  THREADS: "threads",
  LINKEDIN: "linkedin",
  X: "x",
  TIKTOK: "tiktok",
};

export function platformFromSlug(slug: string): SocialPlatform | null {
  const entry = (Object.entries(PLATFORM_SLUGS) as [SocialPlatform, string][]).find(([, s]) => s === slug);
  return entry ? entry[0] : null;
}

export type { PlatformOAuthAdapter, OAuthTokenResult, ConnectedProfile } from "@/lib/socials/oauth/types";
