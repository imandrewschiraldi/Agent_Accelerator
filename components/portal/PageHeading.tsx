"use client";

import Image from "next/image";

// Intrinsic pixel size of each cropped wordmark in public/headings/ — needed
// by next/image to reserve layout space before the file loads. Add an entry
// here (and drop the matching PNG in public/headings/) as more of these
// graphic titles replace a page's plain-text heading.
const HEADINGS = {
  reports: { width: 327, height: 43 },
  hierarchy: { width: 421, height: 43 },
  training: { width: 348, height: 43 },
  "lead-vault": { width: 416, height: 42 },
  "my-leads": { width: 366, height: 43 },
  contacts: { width: 372, height: 43 },
  "trusted-lead-vendors": { width: 869, height: 43 },
  "submit-policy": { width: 535, height: 43 },
  "book-of-business": { width: 661, height: 43 },
  "agency-dashboard": { width: 748, height: 43 },
  leaderboard: { width: 538, height: 43 },
  dashboard: { width: 446, height: 43 },
  "team-chat": { width: 412, height: 43 },
  leads: { width: 238, height: 43 },
  "import-leads": { width: 524, height: 43 },
  "all-leads": { width: 389, height: 43 },
  "assign-leads": { width: 509, height: 43 },
  "quote-tool": { width: 420, height: 45 },
  "carrier-resources": { width: 737, height: 43 },
  "recruiting-radar": { width: 686, height: 43 },
  "job-applications": { width: 519, height: 43 },
  "underwriting-genie": { width: 771, height: 43 },
  notifications: { width: 538, height: 43 },
  "agent-accelerator": { width: 765, height: 43 },
  "kpi-tracker": { width: 478, height: 43 },
  calendar: { width: 396, height: 43 },
  "first-90": { width: 294, height: 43 },
  "outbound-overview": { width: 594, height: 43 },
  "outbound-inbox": { width: 222, height: 43 },
  "outbound-leads": { width: 634, height: 43 },
  "outbound-campaigns": { width: 434, height: 43 },
  "outbound-ai-agent": { width: 373, height: 43 },
  "outbound-manage": { width: 326, height: 43 },
  "socials-composer": { width: 457, height: 86 },
  "socials-calendar": { width: 891, height: 86 },
  "socials-clips": { width: 244, height: 86 },
  "socials-connections": { width: 605, height: 86 },
  "socials-platforms-all": { width: 704, height: 86 },
  "socials-platforms-instagram": { width: 501, height: 86 },
  "socials-platforms-linkedin": { width: 406, height: 86 },
  "socials-platforms-x": { width: 476, height: 86 },
  "socials-platforms-threads": { width: 396, height: 86 },
  "socials-platforms-tiktok": { width: 321, height: 86 },
} as const;

export type PageHeadingSlug = keyof typeof HEADINGS;

/**
 * A page's title, rendered as its graphic copper wordmark instead of plain
 * text — sitting cleanly above the shell's copper accent line (never
 * straddling it) with even breathing room on both sides.
 *
 * One PNG per slug, sampled directly off the real logo mark (a copper-to-
 * bronze gradient on a transparent background) and used unconditionally
 * across dark, light and green theme alike — no per-theme variant, since
 * the gradient reads fine against any of this app's three backgrounds.
 *
 * A branded manager's accent color re-tints these same images via CSS
 * `filter: hue-rotate()` instead of swapping in a different asset — the
 * amount to rotate by (`--heading-hue-rotate`) is set as a CSS custom
 * property on the branded subtree's root (see brandingColorsToCssVars),
 * defaulting to 0deg here when it's absent, so an unbranded viewer's
 * images render byte-for-byte as before.
 *
 * Desktop vertical centering (measured live in the browser, not derived —
 * the overlay-card layout's own `pt-2` plus this wrapper's margin stack on
 * top of the card's own visible top edge, so the two don't net out to a
 * round number): the card's visible top edge sits 16px above where its
 * own `pt-2` content box starts, and the copper accent line sits ~67px
 * below that content box start. A 26px-tall image wants a 16px margin-top
 * from there — 24px of visible space above the image (16 + 8), 25px of
 * visible space below it (down to the line) — not the 20px this used to
 * be, which read as a visibly bigger gap above than below. The wrapper's
 * own `mb-8` below that is clearance AFTER the line — the page's real
 * content (whatever follows PageHeading) starts there, not at the image's
 * own bottom edge, so it needs enough room that it visibly starts below
 * the line instead of butting up against it. */
export function PageHeading({
  slug,
  alt,
  wrapperClassName,
}: {
  slug: PageHeadingSlug;
  alt: string;
  // Lets one page sit closer to (or further from) the line than the shared
  // default, without changing every other page's heading.
  wrapperClassName?: string;
}) {
  const { width, height } = HEADINGS[slug];
  return (
    <div
      className={
        wrapperClassName ?? "mb-8 mt-3 flex justify-center lg:mt-[16px]"
      }
    >
      <Image
        src={`/headings/${slug}.png`}
        alt={alt}
        width={width}
        height={height}
        className="h-[17px] w-auto lg:h-[26px]"
        style={{ filter: "hue-rotate(var(--heading-hue-rotate, 0deg))" }}
        priority
      />
    </div>
  );
}
