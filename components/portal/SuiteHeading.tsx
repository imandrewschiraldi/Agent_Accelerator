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
}: {
  eyebrow?: string;
  title: string;
  subtitle?: string;
}) {
  return (
    <div className="mb-7">
      {eyebrow && (
        <p className="mb-1.5 text-[11px] font-semibold tracking-[0.14em] text-muted uppercase">{eyebrow}</p>
      )}
      <h1 className="font-condensed text-[26px] font-bold tracking-tight text-white lg:text-[30px]">{title}</h1>
      {subtitle && <p className="mt-1.5 max-w-[640px] text-[13.5px] text-muted">{subtitle}</p>}
    </div>
  );
}
