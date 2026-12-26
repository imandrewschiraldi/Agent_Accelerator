"use client";

import Link from "next/link";
import Image from "next/image";
import { Menu } from "lucide-react";
import { HEADER_HEIGHT } from "@/components/portal/Sidebar";
import { optimizableImageUrl } from "@/lib/profileImage";

/** Mobile-only top bar (hamburger + logo) shown in place of the desktop
 * sidebar's own logo, which the mobile drawer doesn't have room for. Desktop
 * is untouched — the sidebar keeps its logo exactly as before, and this
 * renders nothing at the lg breakpoint and up. */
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
            src="/tier1-logo-home.png"
            alt="Tier 1 Financial"
            width={411}
            height={147}
            className="h-14 w-auto"
            priority
          />
        )}
      </Link>
    </div>
  );
}
