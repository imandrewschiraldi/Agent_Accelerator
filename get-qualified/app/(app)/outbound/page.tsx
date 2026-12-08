import Link from "next/link";
import { requireAgent } from "@/lib/session";
import { Card, PageHeader, Pill, Stat, buttonClass } from "@/components/ui";
import { ago, dateTime, rangeStart } from "@/lib/format";

export default async function OutboundOverview() {
  const { supabase, agent, org } = await requireAgent();
  const tz = org.timezone;
  const since = rangeStart("today", tz)!.toISOString();
  const head = { count: "exact" as const, head: true };

  const [sent, replies, queued, untexted, optOuts, booked, nextUp, lastRun, recent, campaign] = await Promise.all([
    supabase.from("communications").select("id", head).eq("agent_id", agent.id).eq("type", "sms").eq("direction", "outbound").gte("created_at", since),
    supabase.from("communications").select("id", head).eq("agent_id", agent.id).eq("type", "sms").eq("direction", "inbound").gte("created_at", since),
    supabase.from("outbound_queue").select("id", head).eq("agent_id", agent.id).eq("status", "pending"),
    supabase.from("contacts").select("id", head).eq("agent_id", agent.id).eq("texting_status", "untexted"),
    supabase.from("contacts").select("id", head).eq("agent_id", agent.id).eq("texting_status", "opted_out").gte("updated_at", since),
    supabase.from("contacts").select("id", head).eq("agent_id", agent.id).eq("sentiment_tag", "booked"),
    supabase.from("outbound_queue").select("scheduled_for").eq("agent_id", agent.id).eq("status", "pending").order("scheduled_for").limit(1).maybeSingle(),
    supabase.from("sync_runs").select("trigger, status, started_at, finished_at, rows_new, rows_updated, texts_queued, error").eq("agent_id", agent.id).order("started_at", { ascending: false }).limit(1).maybeSingle(),
    supabase.from("contacts").select("id, business_name, owner_name, sentiment_tag, ai_summary, last_inbound_at").eq("agent_id", agent.id).not("last_inbound_at", "is", null).order("last_inbound_at", { ascending: false }).limit(8),
    supabase.from("campaigns").select("id, name").eq("agent_id", agent.id).eq("is_morning_default", true).maybeSingle(),
  ]);
  const sentN = sent.count ?? 0;
  const run = lastRun.data;
  const setupMissing = [
    !agent.google_sheet_id && "connect your Google Sheet",
    !agent.sendblue_phone_number && "add your Sendblue line",
    !campaign.data && "create a campaign",
  ].filter(Boolean) as string[];

  return (
    <>
      <PageHeader
        title="Outbound overview"
        subtitle={`Morning blast at ${org.sync_time} ${tz}${org.sync_weekdays_only ? ", weekdays" : ""}.`}
        actions={
          <div className="flex gap-2">
            <Link href="/data" className={buttonClass("ghost")}>Outbound leads</Link>
            <Link href="/inbox" className={buttonClass("accent")}>Open inbox</Link>
          </div>
        }
      />
      {setupMissing.length ? (
        <div className="mb-5 rounded-lg border border-amber-200 bg-amber-50 px-4 py-3 text-sm text-amber-900">
          To start texting: {setupMissing.join(", ")}. <Link href="/integrations" className="underline">Go to Integrations →</Link>
        </div>
      ) : null}
      <div className="grid grid-cols-2 gap-3 md:grid-cols-3 xl:grid-cols-6">
        <Stat label="Texts today" value={`${sentN} / ${agent.daily_send_cap}`} />
        <Stat label="Replies today" value={replies.count ?? 0} hint={sentN ? `${Math.round(((replies.count ?? 0) / sentN) * 100)}% reply rate` : undefined} />
        <Stat label="Queued" value={queued.count ?? 0} hint={nextUp.data ? `next ${dateTime(nextUp.data.scheduled_for as string, tz)}` : undefined} />
        <Stat label="Un-texted leads" value={untexted.count ?? 0} hint="go out at the next blast" />
        <Stat label="Opt-outs today" value={optOuts.count ?? 0} />
        <Stat label="Booked" value={booked.count ?? 0} />
      </div>
      <div className="mt-5 grid gap-5 xl:grid-cols-3">
        <Card title="Latest replies" className="xl:col-span-2" actions={<Link href="/inbox" className="text-sm text-brand-600 hover:underline">Inbox →</Link>}>
          <ul className="divide-y divide-line">
            {(recent.data ?? []).map((c) => (
              <li key={c.id}>
                <Link href={`/inbox?c=${c.id}`} className="flex items-start justify-between gap-3 py-2.5 hover:bg-canvas">
                  <div className="min-w-0">
                    <div className="text-sm font-medium text-brand">{c.business_name || c.owner_name}</div>
                    <div className="truncate text-xs text-muted">{c.ai_summary ?? c.owner_name}</div>
                  </div>
                  <div className="flex shrink-0 items-center gap-2 text-xs text-muted"><Pill value={c.sentiment_tag} /> {ago(c.last_inbound_at as string)}</div>
                </Link>
              </li>
            ))}
            {!recent.data?.length ? <li className="py-2 text-sm text-muted">No replies yet.</li> : null}
          </ul>
        </Card>
        <div className="space-y-5">
          <Card title="Sheet sync">
            <p className="text-sm">{agent.sheet_title ?? "No sheet connected"}</p>
            {run ? (
              <p className="mt-1 text-xs text-muted">
                Last {run.trigger} {run.status} {ago(run.finished_at ?? run.started_at)} · {run.rows_new} new, {run.rows_updated} updated
                {run.texts_queued ? `, ${run.texts_queued} queued` : ""}
                {run.error ? <span className="block text-red-700">{run.error}</span> : null}
              </p>
            ) : null}
          </Card>
          <Card title="Active campaign">
            {campaign.data ? <Link href="/campaigns" className="text-sm text-brand hover:underline">{campaign.data.name}</Link> : <p className="text-sm text-muted">None yet.</p>}
          </Card>
        </div>
      </div>
    </>
  );
}
