"use client";

import Link from "next/link";
import Image from "next/image";
import { Menu } from "lucide-react";
import { HEADER_HEIGHT } from "@/components/portal/Sidebar";
import { optimizableImageUrl } from "@/lib/profileImage";

/** Mobile-only top bar (hamburger + logo) shown in place of the desktop
 * sidebar's own logo, which the mobile drawer doesn't have room for. Desktop
 * is untouched — the sidebar keeps its logo exactly as before, and this
 * renders nothing at the lg breakpoint and up.
 *
 * Uses tier1-logo.jpg (the plain, uncut artwork on its own black backdrop)
 * rather than the transparent cutout — this bar's background is a fixed
 * `bg-black`, an exact match for the jpg's own backdrop, so there's no
 * reason to pay for the cutout's rough/noisy matted edges here. */
export function PageHeader({
  onOpenMenu,
  logoUrl = null,
}: {
  onOpenMenu: () => void;
  // See Sidebar's own `logoUrl` prop doc — same resolved value, passed down
  // separately since this bar is a sibling of Sidebar, not a child of it.
  logoUrl?: string | null;
}) {
  const customLogoUrl = optimizableImageUrl(logoUrl);

  return (
    <div
      className="sticky top-0 z-30 -mx-4 -mt-2 flex shrink-0 items-center gap-3 border-b border-white/[0.06] bg-black px-5 sm:-mx-6 sm:px-6 lg:hidden"
      style={{ height: HEADER_HEIGHT }}
    >
      <button
        type="button"
        onClick={onOpenMenu}
        aria-label="Open menu"
        className="text-muted transition-colors hover:text-foreground"
      >
        <Menu className="h-6 w-6" />
      </button>
      <Link href="/overview" className="block shrink-0">
        {customLogoUrl ? (
          // eslint-disable-next-line @next/next/no-img-element
          <img src={customLogoUrl} alt="" className="h-16 w-auto object-contain" />
        ) : (
          <Image
            // Holiday-only swap through Jan 1 — see the scheduled revert
            // task. Same reasoning as the normal logo (flattened onto black
            // to match this bar's own bg-black, no transparency needed) and
            // sized up to h-16 for the same reason as the Sidebar's version.
            src="/tier1-logo-holiday.jpg"
            alt="Tier 1 Financial"
            width={1560}
            height={558}
            className="h-16 w-auto"
            priority
          />
        )}
      </Link>
    </div>
  );
}
