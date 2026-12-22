import { Users, MapPin, Clock, Smartphone } from "lucide-react";

/** A real page layout with sample audience data — see PreviewPill. */
export function SocialsAudienceIntelligence() {
  // Illustrative hourly activity, 6am–10pm — highest bars at lunch and
  // evening, the same "best time to post" windows Composer/Decision
  // Center already reference.
  const hourly = [12, 18, 24, 30, 46, 58, 40, 28, 22, 26, 34, 52, 68, 74, 60, 38, 20];

  return (
    <div>
      <div className="grid-4" style={{ marginBottom: 18 }}>
        <div className="stat-card">
          <div className="stat-top">
            <span className="stat-label">Total audience</span>
            <div className="stat-icon" style={{ background: "rgba(198,109,53,0.16)", color: "var(--sm-copper)" }}>
              <Users width={15} height={15} />
            </div>
          </div>
          <div className="stat-value">48.2K</div>
          <span className="delta up">Across 5 platforms</span>
        </div>
        <div className="stat-card">
          <div className="stat-top">
            <span className="stat-label">Top age group</span>
            <div className="stat-icon" style={{ background: "rgba(34,211,238,0.16)", color: "var(--sm-cyan)" }}>
              <Users width={15} height={15} />
            </div>
          </div>
          <div className="stat-value">45–64</div>
          <span className="delta up">38% of your audience</span>
        </div>
        <div className="stat-card">
          <div className="stat-top">
            <span className="stat-label">Top location</span>
            <div className="stat-icon" style={{ background: "rgba(52,211,153,0.16)", color: "var(--sm-green)" }}>
              <MapPin width={15} height={15} />
            </div>
          </div>
          <div className="stat-value">Texas</div>
          <span className="delta up">14% of followers</span>
        </div>
        <div className="stat-card">
          <div className="stat-top">
            <span className="stat-label">Most active platform</span>
            <div className="stat-icon" style={{ background: "rgba(251,146,60,0.16)", color: "var(--sm-orange)" }}>
              <Smartphone width={15} height={15} />
            </div>
          </div>
          <div className="stat-value">Threads</div>
          <span className="delta up">7.8% avg. engagement</span>
        </div>
      </div>

      <div className="card" style={{ marginBottom: 18 }}>
        <div className="card-head">
          <h2 className="h2" style={{ display: "flex", alignItems: "center", gap: 8 }}>
            <Clock width={16} height={16} style={{ color: "var(--sm-copper-hi)" }} />
            When your audience is online
          </h2>
          <span style={{ fontSize: 12, color: "var(--sm-text-faint)" }}>6 AM – 10 PM</span>
        </div>
        <div className="bars">
          {hourly.map((value, i) => (
            <div key={i} className={i === 13 ? "bar" : "bar alt"} style={{ height: `${value}%` }} />
          ))}
        </div>
      </div>

      <div className="card-head">
        <h2 className="h2">Audience by location</h2>
      </div>
      <div className="card" style={{ padding: 0, marginTop: 14 }}>
        <table className="t">
          <thead>
            <tr>
              <th scope="col">State</th>
              <th scope="col">Followers</th>
              <th scope="col">Share</th>
              <th scope="col">Avg. engagement</th>
            </tr>
          </thead>
          <tbody>
            <tr>
              <td><strong>Texas</strong></td>
              <td>6,748</td>
              <td>14.0%</td>
              <td>8.1%</td>
            </tr>
            <tr>
              <td><strong>Florida</strong></td>
              <td>5,214</td>
              <td>10.8%</td>
              <td>7.6%</td>
            </tr>
            <tr>
              <td><strong>California</strong></td>
              <td>4,391</td>
              <td>9.1%</td>
              <td>6.9%</td>
            </tr>
            <tr>
              <td><strong>Georgia</strong></td>
              <td>3,002</td>
              <td>6.2%</td>
              <td>7.3%</td>
            </tr>
          </tbody>
        </table>
      </div>
    </div>
  );
}
