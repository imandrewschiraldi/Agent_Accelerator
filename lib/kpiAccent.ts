// Shared accent-color palette for KPI stat tiles (personal + agency
// dashboards) — reuses the same colors already defined in app/globals.css
// for badges/buttons elsewhere, so a "green" KPI tile reads as the same
// green as everything else in the app, not a one-off hue. Only the card's
// background wash varies by color; the icon badge itself stays copper on
// every tile (the app's one accent color for interactive/highlighted
// elements), so it still reads as "this app" rather than a rainbow of
// unrelated badge colors.

export type KpiAccentColor = "copper" | "green" | "red" | "blue" | "teal" | "gold" | "amber" | "gray";

/** Background wash color for each card, as a CSS color value. */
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
