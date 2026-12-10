"use client";

import { Info } from "lucide-react";

/** Label row shared by every Overview widget that has something worth
 *  explaining — an Info icon with a real hover tooltip. Pure CSS
 *  (group-hover), not the native `title` attribute: a browser's own title
 *  tooltip is slow to appear, inconsistently timed across browsers, and
 *  never shows at all on a touch device — none of which is "actually show
 *  on hover." Left-anchored under the label (not centered on the icon)
 *  since every one of these sits at the left edge of its own row — the
 *  tooltip then opens rightward into that card's own interior instead of
 *  spilling toward whatever's to the left (the sidebar, for the leftmost
 *  card in a grid). */
export function SectionLabel({ children, explain }: { children: React.ReactNode; explain: string }) {
  return (
    <span className="group relative inline-flex items-center gap-1 text-sm font-semibold text-white">
      {children}
      <Info className="h-3.5 w-3.5 text-muted" />
      <span
        role="tooltip"
        className="pointer-events-none absolute bottom-full left-0 z-50 mb-1.5 w-56 max-w-[16rem] rounded-md border border-border bg-surface2 px-2.5 py-1.5 text-xs leading-snug font-normal text-foreground opacity-0 shadow-lg transition-opacity duration-150 group-hover:opacity-100"
      >
        {explain}
      </span>
    </span>
  );
}
