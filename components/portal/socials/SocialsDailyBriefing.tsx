"use client";

import { useState } from "react";
import { useSearchParams } from "next/navigation";
import { Users, Megaphone, Heart, Scissors, Newspaper, AlertTriangle, CheckCircle2 } from "lucide-react";
import { SocialsTabs } from "@/components/portal/socials/SocialsTabs";
import { SocialsDecisionCenter } from "@/components/portal/socials/SocialsDecisionCenter";

type Tab = "briefing" | "suggestions";
const TABS: { key: Tab; label: string }[] = [
  { key: "briefing", label: "Briefing" },
  { key: "suggestions", label: "Suggestions" },
];

/** A real page layout (not the generic "coming soon" card) with sample
 * content, since there's no real briefing engine behind this yet — see
 * PreviewPill. Numbers/names below are illustrative, same spirit as the
 * reference mockups' own sample content (Main.dc.html's "Andy", "Maria
 * Torres", etc.), not a live feed. Folds in the old, overlapping Decision
 * Center page as a second tab — both are "what to focus on right now"
 * feeds that read from the same sample set. */
export function SocialsDailyBriefing() {
  const initialTab = useSearchParams().get("tab") === "suggestions" ? "suggestions" : "briefing";
  const [tab, setTab] = useState<Tab>(initialTab);

  if (tab === "suggestions") {
    return (
      <div>
        <SocialsTabs tabs={TABS} active={tab} onChange={setTab} />
        <SocialsDecisionCenter />
      </div>
    );
  }

  return (
    <div>
      <SocialsTabs tabs={TABS} active={tab} onChange={setTab} />
      <div className="grid-4" style={{ marginBottom: 18 }}>
        <div className="stat-card">
          <div className="stat-top">
            <span className="stat-label">Overnight reach</span>
            <div className="stat-icon" style={{ background: "rgba(198,109,53,0.16)", color: "var(--sm-copper)" }}>
              <Users width={15} height={15} />
            </div>
          </div>
          <div className="stat-value">12.4K</div>
          <span className="delta up">↑ 8.1% vs. last night</span>
        </div>
        <div className="stat-card">
          <div className="stat-top">
            <span className="stat-label">New followers</span>
            <div className="stat-icon" style={{ background: "rgba(52,211,153,0.16)", color: "var(--sm-green)" }}>
              <Heart width={15} height={15} />
            </div>
          </div>
          <div className="stat-value">61</div>
          <span className="delta up">Mostly from Threads</span>
        </div>
        <div className="stat-card">
          <div className="stat-top">
            <span className="stat-label">Posts live today</span>
            <div className="stat-icon" style={{ background: "rgba(34,211,238,0.16)", color: "var(--sm-cyan)" }}>
              <Megaphone width={15} height={15} />
            </div>
          </div>
          <div className="stat-value">4</div>
          <span className="delta up">On pace with your schedule</span>
        </div>
        <div className="stat-card">
          <div className="stat-top">
            <span className="stat-label">Clips ready to review</span>
            <div className="stat-icon" style={{ background: "rgba(251,146,60,0.16)", color: "var(--sm-orange)" }}>
              <Scissors width={15} height={15} />
            </div>
          </div>
          <div className="stat-value">3</div>
          <span className="delta up">From yesterday&apos;s upload</span>
        </div>
      </div>

      <div className="card" style={{ marginBottom: 18 }}>
        <div className="card-head">
          <h2 className="h2" style={{ display: "flex", alignItems: "center", gap: 8 }}>
            <Newspaper width={16} height={16} style={{ color: "var(--sm-copper-hi)" }} />
            This morning&apos;s summary
          </h2>
        </div>
        <p style={{ fontSize: 13.5, lineHeight: 1.65, color: "var(--sm-text-dim)", margin: 0 }}>
          Reach picked up overnight, mostly carried by last night&apos;s Threads quote post — it&apos;s already past your weekly
          average for that slot. Instagram was quiet (no new posts since Tuesday), which is worth a look. Three new
          clips finished processing from yesterday&apos;s recording and are waiting in AI Clips Studio.
        </p>
      </div>

      <div className="card-head">
        <h2 className="h2">Needs your attention</h2>
      </div>
      <div className="card" style={{ padding: 0, marginTop: 14 }}>
        <div className="list-row" style={{ padding: "14px 16px" }}>
          <div className="stat-icon" style={{ background: "rgba(248,113,113,0.16)", color: "var(--sm-red)", flex: "none" }}>
            <AlertTriangle width={14} height={14} />
          </div>
          <div style={{ flex: 1, minWidth: 0 }}>
            <div style={{ fontSize: 13, fontWeight: 600 }}>No Instagram post in 3 days</div>
            <div style={{ fontSize: 11.5, color: "var(--sm-text-faint)" }}>Your longest gap this month</div>
          </div>
        </div>
        <div className="list-row" style={{ padding: "14px 16px" }}>
          <div className="stat-icon" style={{ background: "rgba(198,109,53,0.16)", color: "var(--sm-copper)", flex: "none" }}>
            <Scissors width={14} height={14} />
          </div>
          <div style={{ flex: 1, minWidth: 0 }}>
            <div style={{ fontSize: 13, fontWeight: 600 }}>3 clips ready to review</div>
            <div style={{ fontSize: 11.5, color: "var(--sm-text-faint)" }}>From yesterday&apos;s recording session</div>
          </div>
        </div>
        <div className="list-row" style={{ padding: "14px 16px" }}>
          <div className="stat-icon" style={{ background: "rgba(52,211,153,0.16)", color: "var(--sm-green)", flex: "none" }}>
            <CheckCircle2 width={14} height={14} />
          </div>
          <div style={{ flex: 1, minWidth: 0 }}>
            <div style={{ fontSize: 13, fontWeight: 600 }}>Everything else is on schedule</div>
            <div style={{ fontSize: 11.5, color: "var(--sm-text-faint)" }}>Quote Bank, Composer, and the calendar are all caught up</div>
          </div>
        </div>
      </div>
    </div>
  );
}
