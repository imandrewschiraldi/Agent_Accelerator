import { LucideIcon, Lock } from "lucide-react";

type Bullet = {
  icon: LucideIcon;
  iconBg: string;
  iconColor: string;
  title: string;
  description: string;
};

/** The locked-tab fallback a non-admin sees on any of Outbound Suite's
 * operator tabs (Inbox, Leads, Campaigns, AI Agent, Manage) — matches the
 * reference mockup's own "coming soon" card (Overview.dc.html, from
 * before this session unlocked Overview itself) rather than a generic
 * placeholder. The page's own heading (e.g. "Inbox") already renders
 * above this via SuiteHeading, so this is just the card. */
export function SocialsComingSoon({
  pillLabel,
  heading,
  description,
  bullets,
  closing,
}: {
  pillLabel: string;
  heading: string;
  description: string;
  bullets: Bullet[];
  closing: string;
}) {
  return (
    <div className="card" style={{ maxWidth: 720 }}>
      <span className="pill" style={{ color: "var(--sm-copper-hi)", borderColor: "rgba(241,140,65,0.4)" }}>
        <Lock width={11} height={11} style={{ marginRight: 4, verticalAlign: -1.5 }} />
        {pillLabel}
      </span>

      <h2 className="h2" style={{ marginTop: 16, fontSize: 20 }}>
        {heading}
      </h2>
      <p style={{ fontSize: 14, lineHeight: 1.6, color: "var(--sm-text-dim)", margin: "12px 0 0" }}>{description}</p>

      <div className="hr" />

      <div style={{ display: "flex", flexDirection: "column", gap: 14 }}>
        {bullets.map((bullet) => (
          <div key={bullet.title} style={{ display: "flex", alignItems: "flex-start", gap: 12 }}>
            <div className="stat-icon" style={{ background: bullet.iconBg, color: bullet.iconColor, flex: "none" }}>
              <bullet.icon width={15} height={15} />
            </div>
            <div>
              <div style={{ fontSize: 13.5, fontWeight: 600 }}>{bullet.title}</div>
              <div style={{ fontSize: 12.5, color: "var(--sm-text-faint)" }}>{bullet.description}</div>
            </div>
          </div>
        ))}
      </div>

      <div className="hr" />

      <p style={{ fontSize: 12.5, color: "var(--sm-text-faint)", margin: 0 }}>{closing}</p>
    </div>
  );
}
