import { db } from "@/lib/db";
import { deriveBrandingColors, type BrandingColors } from "@/lib/brandingColor";

export type EffectiveBranding = {
  logoUrl: string | null;
  colors: BrandingColors | null;
};

/** Resolves what a given user should actually see: walks up User.managerId
 *  starting at the user themselves, and returns the nearest ancestor's
 *  ManagerBranding row (so a sub-manager's own branding overrides their own
 *  manager's for that sub-manager's downline — the natural "closest
 *  override wins" rule for a nested org chart). Returns null the moment no
 *  branded ancestor exists anywhere up the chain, which is the common case
 *  and must cost nothing more than the walk itself — every default-look
 *  user still pays one query per level up to their first branded ancestor
 *  (or the top of the chain), same as any other per-request lookup in this
 *  app. A cap guards against an accidental managerId cycle. */
export async function getEffectiveBranding(userId: string): Promise<EffectiveBranding | null> {
  let currentId: string | null = userId;
  const visited = new Set<string>();

  while (currentId && !visited.has(currentId) && visited.size < 50) {
    visited.add(currentId);

    const user: {
      managerId: string | null;
      managerBranding: { logoUrl: string | null; accentColor: string | null } | null;
    } | null = await db.user.findUnique({
      where: { id: currentId },
      select: {
        managerId: true,
        managerBranding: { select: { logoUrl: true, accentColor: true } },
      },
    });
    if (!user) return null;

    if (user.managerBranding) {
      const { logoUrl, accentColor } = user.managerBranding;
      return {
        logoUrl,
        colors: accentColor ? deriveBrandingColors(accentColor) : null,
      };
    }

    currentId = user.managerId;
  }

  return null;
}
