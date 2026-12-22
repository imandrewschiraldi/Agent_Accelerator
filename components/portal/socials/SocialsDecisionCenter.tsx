import { Scissors, Clock, AlertTriangle, BookText } from "lucide-react";

/** A real page layout with sample-ranked suggestions — see PreviewPill.
 * Each "Act" link already goes to a real page in the suite (not a dead
 * end), same pattern as Main.dc.html's own "AI suggestions" card. */
export function SocialsDecisionCenter() {
  const items = [
    {
      icon: Scissors,
      bg: "rgba(198,109,53,0.16)",
      color: "var(--sm-copper)",
      title: "6 new clips are ready to review",
      description: "From yesterday's recording — the hook scores are strong on two of them.",
      impact: "High impact",
      impactColor: "#8ef0c8",
      href: "/socials/clips",
      cta: "Review",
    },
    {
      icon: Clock,
      bg: "rgba(251,146,60,0.16)",
      color: "var(--sm-orange)",
      title: "Best time to post today: 7:40 PM",
      description: "Your average reach runs about 30% higher in that evening slot.",
      impact: "Medium impact",
      impactColor: "var(--sm-orange)",
      href: "/socials/composer",
      cta: "Use time",
    },
    {
      icon: AlertTriangle,
      bg: "rgba(248,113,113,0.16)",
      color: "var(--sm-red)",
      title: "No LinkedIn post in 4 days",
      description: "Recruiters notice consistency on this platform most.",
      impact: "Medium impact",
      impactColor: "var(--sm-orange)",
      href: "/socials/composer",
      cta: "Draft one",
    },
    {
      icon: BookText,
      bg: "rgba(52,211,153,0.16)",
      color: "var(--sm-green)",
      title: "Quote queue has 847 quotes left",
      description: "At your current posting rate across 2 platforms, that's roughly 141 days of content.",
      impact: "Low impact",
      impactColor: "var(--sm-text-faint)",
      href: "/socials/quote-bank",
      cta: "Open Quote Bank",
    },
  ];

  return (
    <div>
      <p style={{ fontSize: 13.5, color: "var(--sm-text-dim)", maxWidth: 640, margin: "0 0 18px" }}>
        The highest-leverage things to work on right now, ranked by expected impact — pulled from Analytics, the
        Quote Bank, and AI Clips Studio.
      </p>
      <div className="card" style={{ padding: 0 }}>
        {items.map((item) => (
          <div key={item.title} className="list-row" style={{ padding: "16px" }}>
            <div className="stat-icon" style={{ background: item.bg, color: item.color, flex: "none" }}>
              <item.icon width={15} height={15} />
            </div>
            <div style={{ flex: 1, minWidth: 0 }}>
              <div style={{ display: "flex", alignItems: "center", gap: 8, flexWrap: "wrap" }}>
                <span style={{ fontSize: 13.5, fontWeight: 600 }}>{item.title}</span>
                <span className="pill" style={{ color: item.impactColor, fontSize: 10 }}>
                  {item.impact}
                </span>
              </div>
              <div style={{ fontSize: 12, color: "var(--sm-text-faint)", marginTop: 2 }}>{item.description}</div>
            </div>
            <a className="btn btn-ghost btn-sm" href={item.href}>
              {item.cta}
            </a>
          </div>
        ))}
      </div>
    </div>
  );
}
