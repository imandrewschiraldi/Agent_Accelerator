import { cn } from "@/lib/cn";

/**
 * Generic pulsing placeholder for "this panel's data hasn't come back
 * yet" — swapped in everywhere a client component used to just render
 * plain `<p>Loading...</p>` text while its own `useEffect` fetch was in
 * flight. One row for a single stat/line, more for a list-like panel.
 *
 * Suite pages (Outbound/Social) pass `suite` to pick up the suite's own
 * card surface/radius (suite-mockup.css's --sm-surface-hi/--sm-radius-sm)
 * instead of Home's --surface2/rounded-xl, so the placeholder still looks
 * like it belongs to the page it's standing in for.
 */
export function Skeleton({
  rows = 2,
  rowHeight = 14,
  gap = 8,
  suite = false,
  cols,
  className,
}: {
  rows?: number;
  rowHeight?: number;
  gap?: number;
  suite?: boolean;
  // Renders `rows` equal-sized boxes in a `cols`-wide grid instead of a
  // single-column stack — for standing in for a tile/card grid (a KPI row,
  // a widget grid) rather than a block of text lines, so a whole-page
  // loading state reads as placeholder cards instead of a few giant bars.
  cols?: number;
  className?: string;
}) {
  if (cols) {
    return (
      <div
        className={cn("grid", className)}
        style={{ gap, gridTemplateColumns: `repeat(${cols}, minmax(0, 1fr))` }}
      >
        {Array.from({ length: rows }).map((_, i) => (
          <div
            key={i}
            className={cn("animate-pulse", !suite && "rounded-xl bg-surface2")}
            style={{
              height: rowHeight,
              animationDelay: `${i * 60}ms`,
              ...(suite
                ? { background: "var(--sm-surface-hi)", borderRadius: "var(--sm-radius-sm)" }
                : undefined),
            }}
          />
        ))}
      </div>
    );
  }

  return (
    <div className={cn("flex flex-col", className)} style={{ gap }}>
      {Array.from({ length: rows }).map((_, i) => (
        <div
          key={i}
          className={cn("animate-pulse", !suite && "rounded-md bg-surface2")}
          style={{
            height: rowHeight,
            // Each row a little narrower than the last reads as text lines
            // rather than one flat bar — still just a placeholder shape,
            // not trying to predict the real content's exact layout.
            width: `${Math.max(100 - i * 18, 40)}%`,
            animationDelay: `${i * 75}ms`,
            ...(suite
              ? { background: "var(--sm-surface-hi)", borderRadius: "var(--sm-radius-sm)" }
              : undefined),
          }}
        />
      ))}
    </div>
  );
}
