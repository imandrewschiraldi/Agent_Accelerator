import { BookOpen, ShieldCheck } from "lucide-react";

/** A real page layout showing what a brand profile would look like once
 * built — read-only, not an editable form, since there's nowhere real to
 * save it yet (an editable "Save" button with nothing behind it would be
 * actively misleading, not just incomplete). See PreviewPill. */
export function SocialsBrandKnowledge() {
  return (
    <div>
      <div className="card" style={{ marginBottom: 18 }}>
        <div className="card-head">
          <h2 className="h2" style={{ display: "flex", alignItems: "center", gap: 8 }}>
            <BookOpen width={16} height={16} style={{ color: "var(--sm-copper-hi)" }} />
            Voice &amp; tone
          </h2>
        </div>
        <div style={{ display: "flex", flexDirection: "column", gap: 14 }}>
          <div>
            <div style={{ fontSize: 12, color: "var(--sm-text-faint)", marginBottom: 4 }}>Tone</div>
            <p style={{ fontSize: 13.5, margin: 0 }}>
              Direct, conversational, and a little blunt — more &ldquo;talking to a friend who needs to hear it&rdquo; than
              corporate insurance copy. Short sentences. No jargon unless it&apos;s explained in the same breath.
            </p>
          </div>
          <div className="hr" style={{ margin: 0 }} />
          <div>
            <div style={{ fontSize: 12, color: "var(--sm-text-faint)", marginBottom: 6 }}>Go-to phrases</div>
            <div style={{ display: "flex", gap: 6, flexWrap: "wrap" }}>
              {["final expense, not life insurance", "lock in your rate before it goes up with age", "no medical exam required for most people"].map(
                (phrase) => (
                  <span key={phrase} className="pill">
                    {phrase}
                  </span>
                ),
              )}
            </div>
          </div>
          <div className="hr" style={{ margin: 0 }} />
          <div>
            <div style={{ fontSize: 12, color: "var(--sm-text-faint)", marginBottom: 6 }}>Avoid</div>
            <div style={{ display: "flex", gap: 6, flexWrap: "wrap" }}>
              {["guaranteeing a specific premium before underwriting", "fear-based urgency language", "comparing carriers by name"].map((phrase) => (
                <span key={phrase} className="pill" style={{ color: "#f5a3a3", borderColor: "rgba(248,113,113,0.4)" }}>
                  {phrase}
                </span>
              ))}
            </div>
          </div>
        </div>
      </div>

      <div className="card">
        <div className="card-head">
          <h2 className="h2" style={{ display: "flex", alignItems: "center", gap: 8 }}>
            <ShieldCheck width={16} height={16} style={{ color: "var(--sm-green)" }} />
            Compliance guardrails
          </h2>
        </div>
        <p style={{ fontSize: 13.5, color: "var(--sm-text-dim)", margin: "0 0 12px" }}>
          Once this is wired up, every AI-generated caption and script would be checked against rules like these
          before it&apos;s suggested:
        </p>
        <ul style={{ margin: 0, paddingLeft: 18, display: "flex", flexDirection: "column", gap: 6 }}>
          <li style={{ fontSize: 13, color: "var(--sm-text-dim)" }}>No stated premium or coverage amount without a disclaimer that it depends on underwriting.</li>
          <li style={{ fontSize: 13, color: "var(--sm-text-dim)" }}>No implying guaranteed approval regardless of health history.</li>
          <li style={{ fontSize: 13, color: "var(--sm-text-dim)" }}>State-specific disclosures where required, pulled from the agency&apos;s own compliance guide.</li>
        </ul>
      </div>
    </div>
  );
}
