import Link from "next/link";
import clsx from "clsx";
import { requireAgent } from "@/lib/session";
import { Card, PageHeader, Stat } from "@/components/ui";
import { STAGES, STAGE_LABELS } from "@/lib/stages";
import { commission, money, rangeStart } from "@/lib/format";

const RANGES = [
  { key: "today", label: "Today" },
  { key: "week", label: "This week" },
  { key: "month", label: "This month" },
  { key: "all", label: "All time" },
];

export default async function DashboardPage({ searchParams }: { searchParams: Promise<{ range?: string }> }) {
  const { supabase, agent, org } = await requireAgent();
  const { range: r } = await searchParams;
  const range = RANGES.some((x) => x.key === r) ? (r as string) : "month";
  const since = rangeStart(range, org.timezone)?.toISOString() ?? "1970-01-01T00:00:00Z";
  const isAdmin = agent.role === "admin";

  // RLS already scopes these: agents see their own rows, admins see the whole org.
  const { data: agents } = isAdmin
    ? await supabase.from("agents").select("id, full_name, email, commission_split_pct, active").eq("org_id", org.id).order("full_name")
    : await supabase.from("agents").select("id, full_name, email, commission_split_pct, active").eq("id", agent.id);

  const headCount = (table: string) => supabase.from(table).select("id", { count: "exact", head: true });
  type HeadQuery = ReturnType<typeof headCount>;
  const count = async (table: string, f: (q: HeadQuery) => PromiseLike<{ count: number | null }>) => (await f(headCount(table))).count ?? 0;

  const perAgent = await Promise.all(
    (agents ?? []).map(async (a) => {
      const [texts, replies, calls, statements, submissions, fundedDeals] = await Promise.all([
        count("communications", (q) => q.eq("agent_id", a.id).eq("type", "sms").eq("direction", "outbound").gte("created_at", since)),
        count("communications", (q) => q.eq("agent_id", a.id).eq("type", "sms").eq("direction", "inbound").gte("created_at", since)),
        count("communications", (q) => q.eq("agent_id", a.id).eq("type", "call").gte("created_at", since)),
        count("documents", (q) => q.eq("agent_id", a.id).eq("category", "bank_statements").gte("created_at", since)),
        count("submissions", (q) => q.eq("agent_id", a.id).gte("submitted_at", since)),
        supabase.from("deals").select("amount_requested, commission_points").eq("agent_id", a.id).eq("stage", "funded").gte("stage_changed_at", since),
      ]);
      const funded = fundedDeals.data ?? [];
      const fundedVolume = funded.reduce((s, d) => s + (Number(d.amount_requested) || 0), 0);
      const shopCommission = funded.reduce((s, d) => s + commission(d.amount_requested, d.commission_points), 0);
      const split = Number(a.commission_split_pct) || 0;
      return {
        id: a.id as string,
        name: (a.full_name as string) || (a.email as string),
        split,
        texts, replies, calls, statements, submissions,
        fundedCount: funded.length,
        fundedVolume,
        shopCommission,
        agentPayout: Math.round(shopCommission * split) / 100,
      };
    }),
  );
  const sum = (k: keyof (typeof perAgent)[number]) => perAgent.reduce((s, a) => s + (Number(a[k]) || 0), 0);

  const { data: openDeals } = await supabase.from("deals").select("stage, amount_requested, commission_points").not("stage", "in", "(funded,dead)");
  const byStage = new Map<string, { n: number; amount: number }>();
  for (const d of openDeals ?? []) {
    const cur = byStage.get(d.stage as string) ?? { n: 0, amount: 0 };
    byStage.set(d.stage as string, { n: cur.n + 1, amount: cur.amount + (Number(d.amount_requested) || 0) });
  }
  const offersOut = (byStage.get("offer_received")?.n ?? 0) + (byStage.get("contract_out")?.n ?? 0);
  const texts = sum("texts");
  const leaderboard = [...perAgent].sort((a, b) => b.fundedVolume - a.fundedVolume || b.submissions - a.submissions || b.texts - a.texts);

  return (
    <>
      <PageHeader
        title={isAdmin ? "Agency dashboard" : "My dashboard"}
        subtitle={`${org.name} · times in ${org.timezone}`}
        actions={
          <div className="flex rounded-lg border border-line bg-white p-0.5 text-sm">
            {RANGES.map((x) => (
              <Link key={x.key} href={`/dashboard?range=${x.key}`} className={clsx("rounded-md px-3 py-1", range === x.key ? "bg-brand text-white" : "text-muted hover:text-brand")}>
                {x.label}
              </Link>
            ))}
          </div>
        }
      />

      <div className="grid grid-cols-2 gap-3 md:grid-cols-3 xl:grid-cols-6">
        <Stat label="Texts sent" value={texts.toLocaleString()} />
        <Stat label="Reply rate" value={texts ? `${Math.round((sum("replies") / texts) * 100)}%` : "—"} hint={`${sum("replies")} replies`} />
        <Stat label="Statements collected" value={sum("statements")} />
        <Stat label="Offers out" value={offersOut} hint="open deals at offer / contract" />
        <Stat label="Funded volume" value={money(sum("fundedVolume"))} hint={`${sum("fundedCount")} deals`} />
        <Stat label="Est. commission" value={money(sum("shopCommission"))} hint={isAdmin ? `${money(sum("agentPayout"))} to agents` : `${money(sum("agentPayout"))} your split`} />
      </div>

      <div className="mt-5 grid gap-5 xl:grid-cols-3">
        <Card title="Agent leaderboard" className="xl:col-span-2">
          <div className="-mx-5 -mb-5 overflow-x-auto">
            <table className="w-full text-sm">
              <thead className="bg-canvas text-left text-xs uppercase tracking-wide text-muted">
                <tr>
                  {["#", "Agent", "Texts", "Calls", "Statements", "Submissions", "Funded", "Shop comm.", "Split", "Agent payout"].map((h) => (
                    <th key={h} className="px-4 py-2 font-semibold">{h}</th>
                  ))}
                </tr>
              </thead>
              <tbody>
                {leaderboard.map((a, i) => (
                  <tr key={a.id} className="border-t border-line">
                    <td className="px-4 py-2">
                      <span className={clsx("inline-flex h-6 w-6 items-center justify-center rounded-full text-xs font-semibold", i === 0 ? "bg-mint text-brand-900" : "bg-canvas text-muted")}>{i + 1}</span>
                    </td>
                    <td className="px-4 py-2 font-medium text-brand">{a.name}</td>
                    <td className="px-4 py-2">{a.texts.toLocaleString()}</td>
                    <td className="px-4 py-2">{a.calls}</td>
                    <td className="px-4 py-2">{a.statements}</td>
                    <td className="px-4 py-2">{a.submissions}</td>
                    <td className="px-4 py-2">{money(a.fundedVolume)} <span className="text-xs text-muted">({a.fundedCount})</span></td>
                    <td className="px-4 py-2">{money(a.shopCommission)}</td>
                    <td className="px-4 py-2">{a.split}%</td>
                    <td className="px-4 py-2 font-medium">{money(a.agentPayout)}</td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        </Card>

        <Card title="Open pipeline" actions={<Link href="/pipeline" className="text-sm text-brand-600 hover:underline">Open board →</Link>}>
          <ul className="space-y-2 text-sm">
            {STAGES.filter((s) => s !== "funded" && s !== "dead").map((s) => {
              const v = byStage.get(s) ?? { n: 0, amount: 0 };
              const max = Math.max(1, ...[...byStage.values()].map((x) => x.n));
              return (
                <li key={s}>
                  <div className="flex justify-between">
                    <span>{STAGE_LABELS[s]}</span>
                    <span className="text-muted">{v.n} · {money(v.amount, true)}</span>
                  </div>
                  <div className="mt-1 h-1.5 overflow-hidden rounded-full bg-canvas">
                    <div className="h-full bg-mint" style={{ width: `${(v.n / max) * 100}%` }} />
                  </div>
                </li>
              );
            })}
          </ul>
        </Card>
      </div>
      {isAdmin ? (
        <p className="mt-3 text-xs text-muted">
          Commission = funded amount × the deal&apos;s points. Agent payout = commission × the agent&apos;s split, set on the Admin page.
        </p>
      ) : null}
    </>
  );
}
