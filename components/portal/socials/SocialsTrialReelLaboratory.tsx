import { FlaskConical } from "lucide-react";

/** A real page layout with sample trial results — see PreviewPill. */
const TRIALS = [
  {
    caption: "YOU WON'T FIND THIS IN COLLEGE",
    score: 94,
    duration: "0:24",
    status: "Ready to go wide",
    statusColor: "#8ef0c8",
    reach: "2,140",
    verdict: "Outperforming your average by 3.1x",
  },
  {
    caption: "THE $400K MISTAKE I ALMOST MADE",
    score: 88,
    duration: "0:31",
    status: "Still testing",
    statusColor: "var(--sm-orange)",
    reach: "640",
    verdict: "Too early to call — check back tomorrow",
  },
  {
    caption: "DISCIPLINE > MOTIVATION EVERY TIME",
    score: 91,
    duration: "0:46",
    status: "Ready to go wide",
    statusColor: "#8ef0c8",
    reach: "1,870",
    verdict: "Outperforming your average by 2.4x",
  },
  {
    caption: "RECRUITING IS A NUMBERS GAME",
    score: 79,
    duration: "0:19",
    status: "Shelved",
    statusColor: "var(--sm-text-faint)",
    reach: "210",
    verdict: "Underperforming — not worth a wider push",
  },
];

export function SocialsTrialReelLaboratory() {
  return (
    <div>
      <p style={{ fontSize: 13.5, color: "var(--sm-text-dim)", maxWidth: 640, margin: "0 0 18px" }}>
        Clips tested on a small slice of your audience first — see early performance before deciding whether to push
        one to everyone.
      </p>
      <div className="grid-4">
        {TRIALS.map((trial) => (
          <div key={trial.caption} className="clip-card">
            <div className="clip-thumb">
              <span className="score-badge">{trial.score} hook</span>
              <span className="dur-badge">{trial.duration}</span>
              <div className="clip-caption">{trial.caption}</div>
            </div>
            <div style={{ padding: "10px 12px", display: "flex", flexDirection: "column", gap: 6 }}>
              <div style={{ display: "flex", alignItems: "center", justifyContent: "space-between", gap: 8 }}>
                <span className="pill" style={{ color: trial.statusColor, fontSize: 10 }}>
                  {trial.status}
                </span>
                <span style={{ fontSize: 11, color: "var(--sm-text-faint)" }}>{trial.reach} reach</span>
              </div>
              <div style={{ fontSize: 11, color: "var(--sm-text-faint)", display: "flex", alignItems: "center", gap: 4 }}>
                <FlaskConical width={11} height={11} style={{ flex: "none" }} />
                {trial.verdict}
              </div>
            </div>
          </div>
        ))}
      </div>
    </div>
  );
}
