// The Outbound Suite's and Social Suite's own page heading — plain eyebrow
// + h1 text, matching the reference mockups' own `.topbar`/`.eyebrow`/`.h1`
// styling exactly (font sizes, weights, letter-spacing taken straight from
// theme.css), not the rest of the app's PageHeading (a graphic wordmark
// image) or the shell's copper accent line below it. Those two suites are
// meant to look identical to their mockups apart from the background/card
// color flip — this is the other deliberate difference the mockups never
// had, kept out of PageHeading itself and HeaderDivider's
// NO_OUTER_LINE_PREFIXES rather than changed for the rest of the app.
export function SuiteHeading({
  eyebrow,
  title,
  subtitle,
  action,
}: {
  eyebrow?: string;
  title: string;
  subtitle?: string;
  action?: React.ReactNode;
}) {
  return (
    <div className="topbar">
      <div>
        {eyebrow && <p className="eyebrow">{eyebrow}</p>}
        <h1 className="h1">{title}</h1>
        {subtitle && <p className="mt-1.5 max-w-[640px] text-[13.5px]" style={{ color: "var(--sm-text-dim)" }}>{subtitle}</p>}
      </div>
      {action}
    </div>
  );
}
