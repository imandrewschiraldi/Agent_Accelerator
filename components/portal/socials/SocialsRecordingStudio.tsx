import { Video, Clock } from "lucide-react";

/** A real page layout — no working record button here, since actually
 * capturing camera/mic in the browser is real, separate work this hasn't
 * built yet (see PreviewPill); a button that looked clickable but did
 * nothing would be worse than this static preview of the eventual layout. */
export function SocialsRecordingStudio() {
  const recordings = [
    { title: "Q4 recruiting call", duration: "62:14", when: "2 days ago" },
    { title: "Final expense objections, take 2", duration: "8:41", when: "5 days ago" },
    { title: "\"Why I left my 9-to-5\" talking head", duration: "3:02", when: "1 week ago" },
  ];

  return (
    <div>
      <div
        className="card"
        style={{
          display: "flex",
          flexDirection: "column",
          alignItems: "center",
          justifyContent: "center",
          gap: 14,
          padding: "48px 20px",
          marginBottom: 18,
        }}
      >
        <div
          className="stat-icon"
          style={{ width: 54, height: 54, borderRadius: 16, background: "var(--sm-grad-brand-soft)", color: "var(--sm-copper-hi)" }}
        >
          <Video width={24} height={24} />
        </div>
        <div style={{ textAlign: "center" }}>
          <div style={{ fontWeight: 700, fontSize: 16 }}>Record straight from the browser</div>
          <p style={{ fontSize: 13, color: "var(--sm-text-dim)", maxWidth: 420, margin: "6px auto 0" }}>
            Once this is wired up, you&apos;ll record and trim a take right here, then send it straight into AI Clips
            Studio for captioning and a performance score.
          </p>
        </div>
      </div>

      <div className="card-head">
        <h2 className="h2">Recent recordings</h2>
      </div>
      <div className="card" style={{ padding: 0, marginTop: 14 }}>
        {recordings.map((rec) => (
          <div key={rec.title} className="list-row" style={{ padding: "14px 16px" }}>
            <div className="stat-icon" style={{ background: "rgba(34,211,238,0.16)", color: "var(--sm-cyan)", flex: "none" }}>
              <Video width={14} height={14} />
            </div>
            <div style={{ flex: 1, minWidth: 0, fontSize: 13, fontWeight: 600 }}>{rec.title}</div>
            <div style={{ display: "flex", alignItems: "center", gap: 4, fontSize: 11.5, color: "var(--sm-text-faint)", width: 70 }}>
              <Clock width={11} height={11} />
              {rec.duration}
            </div>
            <div style={{ fontSize: 11.5, color: "var(--sm-text-faint)", width: 90, textAlign: "right" }}>{rec.when}</div>
          </div>
        ))}
      </div>
    </div>
  );
}
