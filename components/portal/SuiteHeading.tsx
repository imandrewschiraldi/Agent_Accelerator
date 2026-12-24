// The Outbound Suite's and Social Suite's own page heading — plain h1
// text, matching the reference mockups' own `.topbar`/`.h1` styling
// exactly (font size, weight, letter-spacing taken straight from
// theme.css), not the rest of the app's PageHeading (a graphic wordmark
// image) or the shell's copper accent line below it. Those two suites are
// meant to look identical to their mockups apart from the background/card
// color flip — this is the other deliberate difference the mockups never
// had, kept out of PageHeading itself and HeaderDivider's
// NO_OUTER_LINE_PREFIXES rather than changed for the rest of the app.
//
// No eyebrow line above the title any more — it duplicated the sidebar's
// own nav-group label (e.g. "Composer" under a highlighted "Create"
// group) right next to it, which read as two apps bolted together
// rather than one platform. The sidebar alone says which group a page
// belongs to now.
//
// Still reserves the exact vertical space that eyebrow line used to take
// (measured live: SocialsDashboard's own hand-rolled header — paddingTop:6
// wrapper + its .eyebrow line — sits its own h1 ~29.6px lower than a bare
// .topbar does), so a page using this component lines up with
// SocialsDashboard's title row instead of sitting visibly higher just
// because it has no date line above it.
export function SuiteHeading({
  title,
  subtitle,
  action,
}: {
  title: string;
  subtitle?: string;
  action?: React.ReactNode;
}) {
  return (
    <div style={{ paddingTop: 30 }}>
      <div className="topbar">
        <div>
          <h1 className="h1">{title}</h1>
          {subtitle && <p className="mt-1.5 max-w-[640px] text-[13.5px]" style={{ color: "var(--sm-text-dim)" }}>{subtitle}</p>}
        </div>
        {action}
      </div>
    </div>
  );
}
