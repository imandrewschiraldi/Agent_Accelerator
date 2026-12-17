import type { SocialPlatform } from "@prisma/client";

/** Plain display labels only (no icons/colors — those live on
 * SOCIALS_PLATFORM_META in components/portal/Sidebar.tsx, a client
 * component) — kept here too so server-only code (AI captions,
 * compliance, publish/analytics calls) never has to import from
 * components/ just to print a platform's name. */
export const PLATFORM_LABELS: Record<SocialPlatform, string> = {
  INSTAGRAM: "Instagram",
  FACEBOOK: "Facebook",
  THREADS: "Threads",
  LINKEDIN: "LinkedIn",
  X: "X (Twitter)",
  TIKTOK: "TikTok",
};
