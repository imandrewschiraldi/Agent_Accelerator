import { TrendingUp, Users, Eye, Percent } from "lucide-react";

/** A real page layout with sample growth data — see PreviewPill. */
export function SocialsGrowthIntelligence() {
  // Illustrative 8-week follower growth trend, trending up.
  const weeks = [22, 28, 26, 34, 40, 38, 52, 61];
  const maxWeek = Math.max(...weeks);

  return (
    <div>
      <div className="grid-4" style={{ marginBottom: 18 }}>
        <div className="stat-card">
          <div className="stat-top">
            <span className="stat-label">Follower growth</span>
            <div className="stat-icon" style={{ background: "rgba(52,211,153,0.16)", color: "var(--sm-green)" }}>
              <TrendingUp width={15} height={15} />
            </div>
          </div>
          <div className="stat-value">+6.4%</div>
          <span className="delta up">This week</span>
        </div>
        <div className="stat-card">
          <div className="stat-top">
            <span className="stat-label">Reach growth</span>
            <div className="stat-icon" style={{ background: "rgba(198,109,53,0.16)", color: "var(--sm-copper)" }}>
              <Eye width={15} height={15} />
            </div>
          </div>
          <div className="stat-value">+11.2%</div>
          <span className="delta up">vs. last 7 days</span>
        </div>
        <div className="stat-card">
          <div className="stat-top">
            <span className="stat-label">New followers</span>
            <div className="stat-icon" style={{ background: "rgba(34,211,238,0.16)", color: "var(--sm-cyan)" }}>
              <Users width={15} height={15} />
            </div>
          </div>
          <div className="stat-value">61</div>
          <span className="delta up">This week</span>
        </div>
        <div className="stat-card">
          <div className="stat-top">
            <span className="stat-label">Engagement rate</span>
            <div className="stat-icon" style={{ background: "rgba(251,146,60,0.16)", color: "var(--sm-orange)" }}>
              <Percent width={15} height={15} />
            </div>
          </div>
          <div className="stat-value">7.8%</div>
          <span className="delta up">↑ 1.1pt vs. last week</span>
        </div>
      </div>

      <div className="card" style={{ marginBottom: 18 }}>
        <div className="card-head">
          <h2 className="h2">Follower growth, last 8 weeks</h2>
        </div>
        <div className="bars">
          {weeks.map((value, i) => (
            <div key={i} className={i === weeks.length - 1 ? "bar" : "bar alt"} style={{ height: `${(value / maxWeek) * 100}%` }} />
          ))}
        </div>
      </div>

      <div className="card-head">
        <h2 className="h2">What&apos;s driving growth</h2>
      </div>
      <div className="card" style={{ padding: 0, marginTop: 14 }}>
        <div className="list-row" style={{ padding: "14px 16px" }}>
          <div style={{ flex: 1, minWidth: 0, fontSize: 13, fontWeight: 600 }}>Short-form clips</div>
          <div style={{ fontSize: 12, color: "var(--sm-text-dim)", width: 140 }}>54% of new followers</div>
          <span className="delta up">↑ 9% vs. last month</span>
        </div>
        <div className="list-row" style={{ padding: "14px 16px" }}>
          <div style={{ flex: 1, minWidth: 0, fontSize: 13, fontWeight: 600 }}>Quote posts</div>
          <div style={{ fontSize: 12, color: "var(--sm-text-dim)", width: 140 }}>31% of new followers</div>
          <span className="delta up">↑ 4% vs. last month</span>
        </div>
        <div className="list-row" style={{ padding: "14px 16px" }}>
          <div style={{ flex: 1, minWidth: 0, fontSize: 13, fontWeight: 600 }}>Long-form/recruiting posts</div>
          <div style={{ fontSize: 12, color: "var(--sm-text-dim)", width: 140 }}>15% of new followers</div>
          <span className="delta down">↓ 2% vs. last month</span>
        </div>
      </div>
    </div>
  );
}
