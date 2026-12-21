import { cn } from "@/lib/cn";

// No longer a fixed set of known slugs (that was for the old PNG lookup
// table) — any string works now, since sizing only keys off whether it
// starts with "socials-". Kept as a named type since PageLoadingSkeleton
// imports it for its own optional `slug` prop.
export type PageHeadingSlug = string;

/**
 * A page's title, rendered as live gradient text — reusing the same
 * --copper-metal* tokens every other branded element reads from (see
 * .metal-copper-text in globals.css) — instead of a fixed-color PNG
 * wordmark. These used to be ~40 individually cropped PNGs (one per slug,
 * sampled pixel-by-pixel off the real logo mark's gradient), which could
 * never follow a manager's custom accent color (see lib/branding.ts) no
 * matter what the rest of their downline's view did; live text recolors
 * along with everything else automatically.
 *
 * Desktop vertical centering (measured live in the browser, not derived —
 * the overlay-card layout's own `pt-2` plus this wrapper's margin stack on
 * top of the card's own visible top edge, so the two don't net out to a
 * round number): the card's visible top edge sits 16px above where its
 * own `pt-2` content box starts, and the copper accent line sits ~67px
 * below that content box start. The wrapper's own `mb-8` below the title
 * is clearance AFTER the line — the page's real content (whatever follows
 * PageHeading) starts there, not at the title's own bottom edge, so it
 * needs enough room that it visibly starts below the line instead of
 * butting up against it.
 *
 * Socials suite headings (slug starting with "socials-") render larger,
 * matching that suite's own bigger-than-the-rest-of-the-app heading
 * treatment the original PNGs had (double the pixel height of every other
 * slug).
 */
export function PageHeading({
  slug,
  alt,
  wrapperClassName,
}: {
  slug: string;
  alt: string;
  // Lets one page sit closer to (or further from) the line than the shared
  // default, without changing every other page's heading.
  wrapperClassName?: string;
}) {
  const large = slug.startsWith("socials-");
  return (
    <div className={wrapperClassName ?? "mb-8 mt-3 flex justify-center lg:mt-[16px]"}>
      <h1
        className={cn(
          "metal-copper-text font-condensed font-extrabold tracking-wide uppercase",
          large ? "text-3xl lg:text-6xl" : "text-xl lg:text-4xl",
        )}
      >
        {alt}
      </h1>
    </div>
  );
}
