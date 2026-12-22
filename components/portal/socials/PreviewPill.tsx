import { Sparkles } from "lucide-react";

/** Flags a page that's visually finished but still showing illustrative
 * sample content rather than a real agent's own data — same spirit as the
 * "Locked until launch" pill on Outbound Overview/SocialsComingSoon, just
 * for a page that already has its real layout built instead of a plain
 * notice card. Keeps these honest (nobody mistakes the numbers below for
 * their own) without falling back to a placeholder card the way the
 * Outbound Suite's own dashboard once did before being reverted — see
 * outboundComingSoonContent.tsx's history. */
export function PreviewPill() {
  return (
    <span className="pill" style={{ color: "var(--sm-copper-hi)", borderColor: "rgba(241,140,65,0.4)" }}>
      <Sparkles width={11} height={11} style={{ marginRight: 4, verticalAlign: -1.5 }} />
      Preview · sample data, not yet live
    </span>
  );
}
