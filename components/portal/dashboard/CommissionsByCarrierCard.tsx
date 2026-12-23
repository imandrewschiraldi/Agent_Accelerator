import { CommissionsByCarrierCardData } from "@/lib/personalDashboardShared";

const currency = (n: number) =>
  n.toLocaleString("en-US", { style: "currency", currency: "USD", maximumFractionDigits: 0 });

/**
 * Sits beside the Commissions Paid hero card — same number, same window,
 * just ranked by carrier instead of shown as one total. Matches that
 * card's shell (padding, radius, border) so the two read as a pair.
 */
export function CommissionsByCarrierCard({ data }: { data: CommissionsByCarrierCardData }) {
  return (
    <div
      className="relative mb-5 flex min-w-0 flex-1 flex-col overflow-hidden rounded-[20px] border border-border bg-surface"
      style={{ padding: "12px 26px" }}
    >
      <p className="font-condensed mb-3 text-[10px] font-extrabold tracking-[0.08em] whitespace-nowrap text-foreground uppercase">
        Commissions by Carrier
      </p>
      {data.carriers.length === 0 ? (
        <p className="text-xs text-muted">No commissions in this window yet.</p>
      ) : (
        <div className="flex flex-1 flex-col justify-center space-y-2.5">
          {data.carriers.map((c, i) => {
            const isTop = i === 0;
            const percent = data.totalValue > 0 ? Math.round((c.value / data.totalValue) * 100) : 0;
            return (
              <div key={c.carrier} className="flex items-center gap-2.5">
                <div
                  className={`flex h-5 w-5 shrink-0 items-center justify-center rounded-full text-[10px] font-extrabold ${
                    isTop ? "toggle-pill-active" : "border border-border text-muted"
                  }`}
                >
                  {i + 1}
                </div>
                <span className={`min-w-0 flex-1 truncate text-sm ${isTop ? "font-semibold text-foreground" : "text-muted"}`}>
                  {c.carrier}
                </span>
                <span className={`shrink-0 text-sm ${isTop ? "font-bold text-foreground" : "font-semibold text-muted"}`}>
                  {currency(c.value)}
                </span>
                <span className="w-8 shrink-0 text-right text-[10px] text-muted">{percent}%</span>
              </div>
            );
          })}
        </div>
      )}
    </div>
  );
}
