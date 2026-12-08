import Link from "next/link";
import { notFound } from "next/navigation";
import { requireAgent } from "@/lib/session";
import { setCampaignState } from "@/lib/campaign-actions";
import { campaignRows, variantResults } from "@/lib/campaign-stats";
import { CampaignBuilder } from "@/components/CampaignBuilder";
import { Flash, PageHeader, Stat, buttonClass } from "@/components/ui";
import type { Campaign, CampaignStep } from "@/lib/types";
import { builderProps } from "../builder-data";

export default async function CampaignPage({ params, searchParams }: { params: Promise<{ id: string }>; searchParams: Promise<{ ok?: string; error?: string }> }) {
  const { id } = await params;
  const sp = await searchParams;
  const { supabase, agent, org } = await requireAgent();
  const { data: campaign } = await supabase.from("campaigns").select("*").eq("id", id).eq("agent_id", agent.id).maybeSingle<Campaign>();
  if (!campaign) notFound();
  const { data: stepData } = await supabase.from("campaign_steps").select("*").eq("campaign_id", id).order("step_order").returns<CampaignStep[]>();
  const steps = stepData ?? [];
  const [[row], ab, props] = await Promise.all([
    campaignRows(supabase, [campaign], steps, null),
    steps[0] ? variantResults(supabase, steps[0]) : Promise.resolve([]),
    builderProps(supabase, agent, org, campaign, steps),
  ]);
  const pct = (a: number, b: number) => (b ? `${Math.round((a / b) * 100)}%` : "—");

  return (
    <div className="mx-auto max-w-4xl">
      <PageHeader
        title={campaign.name}
        subtitle={campaign.is_morning_default ? "Texting new leads from your sheet." : "Not texting new leads. Turn on “Text new leads” below to use it."}
        actions={
          <div className="flex items-center gap-2">
            <Link href="/campaigns" className="text-sm text-muted hover:underline">All campaigns</Link>
            <form action={setCampaignState} className="flex gap-2">
              <input type="hidden" name="campaign_id" value={campaign.id} />
              <button name="action" value={campaign.is_active ? "pause" : "resume"} className={buttonClass("ghost", "sm")}>
                {campaign.is_active ? "Pause" : "Run"}
              </button>
              <button name="action" value="delete" className={buttonClass("danger", "sm")}>Delete</button>
            </form>
          </div>
        }
      />
      <Flash ok={sp.ok} error={sp.error} />

      <div className="mb-6 grid grid-cols-2 gap-3 md:grid-cols-5">
        <Stat label="Reached" value={`${row.reached.toLocaleString()} / ${row.enrolled.toLocaleString()}`} />
        <Stat label="Follow-ups sent" value={row.followupsSent.toLocaleString()} hint={row.followupsToGo ? `${row.followupsToGo.toLocaleString()} to go` : undefined} />
        <Stat label="Replies" value={row.replies.toLocaleString()} hint={`${pct(row.replies, row.reached)} reply rate`} />
        <Stat label="Interested" value={row.interested.toLocaleString()} />
        <Stat label="Booked" value={row.booked.toLocaleString()} hint={row.optedOut ? `${row.optedOut} opted out` : undefined} />
      </div>

      {ab.length ? (
        <section className="mb-6 rounded-xl border border-line bg-white p-5">
          <h2 className="mb-3 text-sm font-semibold text-brand">A/B test: first text</h2>
          <table className="w-full text-sm">
            <thead className="text-left text-xs text-muted">
              <tr><th className="pb-2">Version</th><th className="pb-2">Text</th><th className="pb-2 text-right">Sent</th><th className="pb-2 text-right">Replied</th><th className="pb-2 text-right">Reply rate</th></tr>
            </thead>
            <tbody>
              {ab.map((v) => {
                const best = Math.max(...ab.map((x) => (x.sent ? x.replied / x.sent : 0)));
                const rate = v.sent ? v.replied / v.sent : 0;
                return (
                  <tr key={v.label} className="border-t border-line">
                    <td className="py-2 font-semibold text-brand">{v.label}{v.sent >= 50 && rate === best && best > 0 ? " ★" : ""}</td>
                    <td className="max-w-md truncate py-2 text-muted">{v.text}</td>
                    <td className="py-2 text-right">{v.sent.toLocaleString()}</td>
                    <td className="py-2 text-right">{v.replied.toLocaleString()}</td>
                    <td className="py-2 text-right font-medium">{pct(v.replied, v.sent)}</td>
                  </tr>
                );
              })}
            </tbody>
          </table>
          <p className="mt-2 text-xs text-muted">★ marks the leader once a version has 50+ sends. Remove the losing version below to send only the winner.</p>
        </section>
      ) : null}

      <CampaignBuilder {...props} />
    </div>
  );
}
