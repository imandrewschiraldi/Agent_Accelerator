// Shared accent-color palette for KPI stat tiles (personal + agency
// dashboards) — reuses the same 8 metal surface colors already defined in
// app/globals.css for badges/buttons elsewhere, so a "green" KPI tile reads
// as the same green as everything else in the app, not a one-off hue.

export type KpiAccentColor = "copper" | "green" | "red" | "blue" | "teal" | "gold" | "amber" | "gray";

/** Icon tile background — the existing `.metal-*-surface` gradient classes. */
export const KPI_ACCENT_SURFACE_CLASS: Record<KpiAccentColor, string> = {
  copper: "metal-copper-surface",
  green: "metal-green-surface",
  red: "metal-red-surface",
  blue: "metal-blue-surface",
  teal: "metal-teal-surface",
  gold: "metal-gold-surface",
  amber: "metal-amber-surface",
  gray: "metal-gray-surface",
};

/** Soft corner-glow wash behind each card, so the tile's color reads at a glance before you even look at the icon. */
export const KPI_ACCENT_GLOW: Record<KpiAccentColor, string> = {
  copper: "var(--copper-metal)",
  green: "var(--green)",
  red: "var(--red)",
  blue: "var(--blue-metal)",
  teal: "var(--teal-light)",
  gold: "var(--gold)",
  amber: "var(--amber)",
  gray: "var(--gray-metal)",
};
