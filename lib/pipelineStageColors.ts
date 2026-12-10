/** The fixed palette admins pick from when adding or recoloring a
 *  PipelineStage — the same named colors already used everywhere else in
 *  the app (StatusBadge, KPI tiles, funnel bars), so a custom stage never
 *  introduces a color outside the existing design system. */
export const PIPELINE_STAGE_COLOR_TOKENS = [
  "copper",
  "teal",
  "gold",
  "green",
  "red",
  "blue",
  "amber",
  "muted",
] as const;

export type PipelineStageColorToken =
  (typeof PIPELINE_STAGE_COLOR_TOKENS)[number];

export function isPipelineStageColorToken(
  value: string,
): value is PipelineStageColorToken {
  return (PIPELINE_STAGE_COLOR_TOKENS as readonly string[]).includes(value);
}

/** Tailwind classes for a small color dot/swatch, a solid badge, and the
 *  Calendar's event bar, keyed by colorToken — the same metal-*-surface
 *  gradient/bevel treatment used everywhere else in the app (StatusBadge,
 *  Underwriting Genie's result bands, buttons), not the old flat bg-{color}
 *  fills. badgeText is whichever of black/white actually reads against
 *  that color's gradient (same per-hue choice ResultsBands.tsx already
 *  made — green/teal/gold/gray are light enough for black text, copper/
 *  red/blue/amber need white). `border` stays a plain solid-color outline
 *  — a thin 1px line has no "flat vs. metal" distinction the way a filled
 *  surface does. */
export const PIPELINE_STAGE_COLOR_CLASSES: Record<
  PipelineStageColorToken,
  {
    dot: string;
    badgeBg: string;
    badgeText: string;
    border: string;
    bar: string;
  }
> = {
  copper: {
    dot: "metal-copper-surface",
    badgeBg: "metal-copper-surface",
    badgeText: "text-white",
    border: "border-copper",
    bar: "metal-copper-surface",
  },
  teal: {
    dot: "metal-teal-surface",
    badgeBg: "metal-teal-surface",
    badgeText: "text-black",
    border: "border-teal",
    bar: "metal-teal-surface",
  },
  gold: {
    dot: "metal-gold-surface",
    badgeBg: "metal-gold-surface",
    badgeText: "text-black",
    border: "border-gold",
    bar: "metal-gold-surface",
  },
  green: {
    dot: "metal-green-surface",
    badgeBg: "metal-green-surface",
    badgeText: "text-black",
    border: "border-green",
    bar: "metal-green-surface",
  },
  red: {
    dot: "metal-red-surface",
    badgeBg: "metal-red-surface",
    badgeText: "text-white",
    border: "border-red",
    bar: "metal-red-surface",
  },
  blue: {
    dot: "metal-blue-surface",
    badgeBg: "metal-blue-surface",
    badgeText: "text-white",
    border: "border-blue",
    bar: "metal-blue-surface",
  },
  amber: {
    dot: "metal-amber-surface",
    badgeBg: "metal-amber-surface",
    badgeText: "text-white",
    border: "border-amber",
    bar: "metal-amber-surface",
  },
  muted: {
    dot: "metal-gray-surface",
    badgeBg: "metal-gray-surface",
    badgeText: "text-black",
    border: "border-muted",
    bar: "metal-gray-surface",
  },
};
