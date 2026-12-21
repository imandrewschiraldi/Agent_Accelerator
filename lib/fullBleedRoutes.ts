// Scripts and Commission Calculator render full-bleed iframes that are meant
// to reach the actual edges of the browser window — shared by
// ContentContainer (which skips its own wrapping entirely on these routes)
// and AppShell (which skips the overlay-card beta's extra padding/border on
// these routes too, since a second padded layer around the iframe would
// leave a gutter EmbeddedTool's negative margins were never sized to
// cancel). Scripts was briefly rebuilt as a native, DB-backed page, then
// reverted back to this self-hosted HTML tool — see public/tools/sales-script.html.
// Leaderboard isn't an iframe, but wants the same edge-to-edge treatment for
// its own "Arena" stage background — it cancels `main`'s padding itself
// (see app/(portal)/leaderboard/page.tsx) the same way EmbeddedTool does.
// Outbound Inbox is the same case again: its two-pane `.inbox-card` layout
// (see OutboundInbox.tsx / suite-mockup.css) is meant to fill the card
// edge-to-edge, same as its mockup — AppShell's overlay card already
// supplies the box chrome (border/radius/background/shadow), so the inner
// content padding this list skips would otherwise leave a gutter around it.
export const FULL_BLEED_PREFIXES = ["/scripts", "/commission-calculator", "/leaderboard", "/outbound/inbox"];

export function isFullBleedRoute(pathname: string): boolean {
  return FULL_BLEED_PREFIXES.some((p) => pathname.startsWith(p));
}
