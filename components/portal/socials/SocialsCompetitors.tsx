/** A real page layout with sample tracked-competitor data — see
 * PreviewPill. No "add competitor" control here since there's nothing
 * real behind it yet — this is a read-only preview of the layout. */
export function SocialsCompetitors() {
  const rows = [
    { name: "FinalExpenseFrank", platform: "Instagram", followers: "62.1K", growth: "+4.2%", engagement: "6.1%" },
    { name: "TermLifeTara", platform: "TikTok", followers: "118K", growth: "+9.8%", engagement: "9.4%" },
    { name: "AgentOnTheRise", platform: "Threads", followers: "31.4K", growth: "+2.1%", engagement: "5.3%" },
    { name: "InsureWithIsaiah", platform: "LinkedIn", followers: "14.2K", growth: "+1.4%", engagement: "4.8%" },
    { name: "PolicyPlaybook", platform: "X", followers: "22.8K", growth: "-0.6%", engagement: "3.9%" },
  ];

  return (
    <div>
      <p style={{ fontSize: 13.5, color: "var(--sm-text-dim)", maxWidth: 640, margin: "0 0 18px" }}>
        Other final-expense agents and agencies, tracked side-by-side with your own growth and engagement.
      </p>
      <div className="card" style={{ padding: 0 }}>
        <table className="t">
          <thead>
            <tr>
              <th scope="col">Account</th>
              <th scope="col">Platform</th>
              <th scope="col">Followers</th>
              <th scope="col">Growth (30d)</th>
              <th scope="col">Avg. engagement</th>
            </tr>
          </thead>
          <tbody>
            {rows.map((row) => (
              <tr key={row.name}>
                <td><strong>{row.name}</strong></td>
                <td>{row.platform}</td>
                <td>{row.followers}</td>
                <td style={{ color: row.growth.startsWith("-") ? "#f5a3a3" : "#8ef0c8" }}>{row.growth}</td>
                <td>{row.engagement}</td>
              </tr>
            ))}
          </tbody>
        </table>
      </div>
    </div>
  );
}
