// Commission Calculator still renders a full-bleed iframe that's meant to
// reach the actual edges of the browser window — shared by ContentContainer
// (which skips its own wrapping entirely on these routes) and AppShell
// (which skips the overlay-card beta's extra padding/border on these routes
// too, since a second padded layer around the iframe would leave a gutter
// EmbeddedTool's negative margins were never sized to cancel).
// Leaderboard isn't an iframe, but wants the same edge-to-edge treatment for
// its own "Arena" stage background — it cancels `main`'s padding itself
// (see app/(portal)/leaderboard/page.tsx) the same way EmbeddedTool does.
// Scripts (components/agent/scripts/GuidedScriptPage.tsx) does the exact
// same thing, for its own header/copper line — by request, those need to
// reach the card's actual rounded edges, not stop at the card's normal
// inset.
export const FULL_BLEED_PREFIXES = ["/scripts", "/commission-calculator", "/leaderboard"];

export function isFullBleedRoute(pathname: string): boolean {
  return FULL_BLEED_PREFIXES.some((p) => pathname.startsWith(p));
}
