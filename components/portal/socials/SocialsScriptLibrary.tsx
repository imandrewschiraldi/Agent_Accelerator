/** A real page layout — the scripts themselves are sample starter content
 * (see PreviewPill), but "Use in Composer" is a genuine working link, the
 * same ?prefill= handoff Quote Bank already uses to hand text to
 * SocialsComposer. */
const SCRIPTS = [
  {
    topic: "Objection handling",
    title: "\"I already have life insurance\"",
    preview:
      "Great — most of what I help with isn't replacing that, it's making sure it's actually enough to cover final expenses without touching the rest of your family's money...",
  },
  {
    topic: "Hook",
    title: "The $400K mistake",
    preview:
      "I almost made a $400,000 mistake before I understood how final expense coverage actually works. Here's what changed my mind...",
  },
  {
    topic: "Trust-building",
    title: "Why I left my 9-to-5",
    preview:
      "I didn't leave a stable job to sell insurance. I left to help families stop finding out about coverage gaps at the worst possible time...",
  },
  {
    topic: "Product explainer",
    title: "What $15,000 of coverage actually costs",
    preview:
      "Depends a bit on age and health, but most people land somewhere between $35 and $60 a month for $15K in final expense coverage...",
  },
  {
    topic: "Recruiting",
    title: "The numbers game nobody tells you about",
    preview:
      "Recruiting is a numbers game — but the number that matters isn't how many people you talk to, it's how consistently you show up...",
  },
  {
    topic: "Objection handling",
    title: "\"I need to think about it\"",
    preview:
      "Totally fair — what specifically do you want to think through? Usually it's one of three things: the cost, the coverage amount, or whether you qualify...",
  },
];

export function SocialsScriptLibrary() {
  return (
    <div>
      <p style={{ fontSize: 13.5, color: "var(--sm-text-dim)", maxWidth: 640, margin: "0 0 18px" }}>
        Starter hooks and scripts for final-expense content — send one straight to Composer and adjust it to your own
        voice before posting.
      </p>
      <div className="grid-3">
        {SCRIPTS.map((script) => (
          <div key={script.title} className="camp-card">
            <span className="pill active" style={{ alignSelf: "flex-start", fontSize: 10 }}>
              {script.topic}
            </span>
            <div style={{ fontWeight: 700, fontSize: 14.5 }}>{script.title}</div>
            <p style={{ fontSize: 12.5, color: "var(--sm-text-faint)", margin: 0, flex: 1 }}>{script.preview}</p>
            <a
              className="btn btn-ghost btn-sm"
              style={{ alignSelf: "flex-start" }}
              href={`/socials/composer?prefill=${encodeURIComponent(script.preview)}`}
            >
              Use in Composer
            </a>
          </div>
        ))}
      </div>
    </div>
  );
}
