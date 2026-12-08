import Link from "next/link";
import clsx from "clsx";
import { requireAgent } from "@/lib/session";
import { setCampaignState } from "@/lib/campaign-actions";
import { campaignRows } from "@/lib/campaign-stats";
import { localDateKey, localParts, zonedTime } from "@/lib/time";
import { Flash, PageHeader, buttonClass } from "@/components/ui";
import type { Campaign, CampaignStep } from "@/lib/types";

const RANGES = [
  { key: "all", label: "All time", days: null },
  { key: "30", label: "Last 30 days", days: 30 },
  { key: "7", label: "Last 7 days", days: 7 },
] as const;

function Ring({ value, total, label }: { value: number; total: number; label: string }) {
  const pct = total > 0 ? Math.min(1, value / total) : 0;
  const r = 40;
  const c = 2 * Math.PI * r;
  return (
    <svg viewBox="0 0 100 100" className="h-28 w-28 shrink-0" role="img" aria-label={`${value} ${label}`}>
      <circle cx="50" cy="50" r={r} fill="none" strokeWidth="8" className="stroke-line" />
      <circle cx="50" cy="50" r={r} fill="none" strokeWidth="8" strokeLinecap="round" className="stroke-mint" strokeDasharray={`${pct * c} ${c}`} transform="rotate(-90 50 50)" />
      <text x="50" y="49" textAnchor="middle" className="fill-brand text-[18px] font-semibold">{value.toLocaleString()}</text>
      <text x="50" y="64" textAnchor="middle" className="fill-muted text-[9px]">{label}</text>
    </svg>
  );
}

function Num({ dot, label, value }: { dot: string; label: string; value: number }) {
  return (
    <div>
      <div className="flex items-center gap-1.5 text-xs text-muted"><span className={clsx("h-2 w-2 rounded-full", dot)} />{label}</div>
      <div className="mt-0.5 text-lg font-semibold text-brand">{value.toLocaleString()}</div>
    </div>
  );
}

function Bar({ value, of }: { value: number; of: number }) {
  return (
    <div className="mt-1.5 h-1 w-full overflow-hidden rounded-full bg-line">
      <div className="h-full rounded-full bg-mint" style={{ width: `${of > 0 ? Math.min(100, (value / of) * 100) : 0}%` }} />
    </div>
  );
}

/** Time windows for the page, computed outside render. */
function windows(timeZone: string, rangeDays: number | null) {
  const now = Date.now();
  const p = localParts(new Date(now), timeZone);
  const todayStart = zonedTime(p.year, p.month, p.day, 0, 0, timeZone);
  return {
    since: rangeDays ? new Date(now - rangeDays * 86_400_000).toISOString() : null,
    todayStart,
    todayEnd: new Date(todayStart.getTime() + 86_400_000),
    weekAgo: new Date(now - 7 * 86_400_000).toISOString(),
    weekAhead: new Date(todayStart.getTime() + 7 * 86_400_000).toISOString(),
  };
}

function hourLabel(h: number) {
  if (h === 0 || h === 24) return "12 AM";
  if (h === 12) return "12 PM";
  return h < 12 ? `${h} AM` : `${h - 12} PM`;
}

export default async function CampaignsPage({ searchParams }: { searchParams: Promise<{ range?: string; ok?: string; error?: string }> }) {
  const { supabase, agent, org } = await requireAgent();
  const sp = await searchParams;
  const range = RANGES.find((r) => r.key === sp.range) ?? RANGES[0];
  const tz = org.timezone;
  const { since, todayStart, todayEnd, weekAgo, weekAhead } = windows(tz, range.days);

  const [{ data: campaignData }, { count: sentToday }, { data: pending }, { data: weekTexts }, { count: optOutsWeek }, { count: totalSent }] = await Promise.all([
    supabase.from("campaigns").select("*").eq("agent_id", agent.id).order("created_at", { ascending: false }).returns<Campaign[]>(),
    supabase.from("communications").select("id", { count: "exact", head: true }).eq("agent_id", agent.id).eq("type", "sms").eq("direction", "outbound").gte("created_at", todayStart.toISOString()),
    supabase.from("outbound_queue").select("step_id, scheduled_for").eq("agent_id", agent.id).eq("status", "pending").lt("scheduled_for", weekAhead).limit(20000),
    supabase.from("communications").select("status").eq("agent_id", agent.id).eq("type", "sms").eq("direction", "outbound").gte("created_at", weekAgo).limit(20000),
    supabase.from("opt_outs").select("phone_e164", { count: "exact", head: true }).eq("org_id", org.id).gte("created_at", weekAgo),
    (() => {
      const q = supabase.from("communications").select("id", { count: "exact", head: true }).eq("agent_id", agent.id).eq("type", "sms").eq("direction", "outbound");
      return since ? q.gte("created_at", since) : q;
    })(),
  ]);
  const campaigns = campaignData ?? [];
  const { data: stepData } = campaigns.length
    ? await supabase.from("campaign_steps").select("*").in("campaign_id", campaigns.map((c) => c.id)).returns<CampaignStep[]>()
    : { data: [] as CampaignStep[] };
  const steps = stepData ?? [];
  const firstStepIds = new Set(steps.filter((s) => s.step_order === 1).map((s) => s.id));
  const rows = await campaignRows(supabase, campaigns, steps, since);

  // Today
  const dueToday = (pending ?? []).filter((q) => new Date(q.scheduled_for as string) < todayEnd);
  const firstToGo = dueToday.filter((q) => firstStepIds.has(q.step_id as string)).length;
  const followToGo = dueToday.length - firstToGo;
  const available = Math.max(0, agent.daily_send_cap - (sentToday ?? 0));

  // Scheduled sends, next 7 days (company time zone)
  const days = Array.from({ length: 7 }, (_, i) => {
    const d = new Date(todayStart.getTime() + i * 86_400_000 + 12 * 3600_000);
    return { key: localDateKey(d, tz), label: i === 0 ? "Today" : d.toLocaleDateString("en-US", { weekday: "short", timeZone: tz }), count: 0 };
  });
  for (const q of pending ?? []) {
    const day = days.find((d) => d.key === localDateKey(new Date(q.scheduled_for as string), tz));
    if (day) day.count++;
  }
  const maxDay = Math.max(1, ...days.map((d) => d.count));
  const scheduledTotal = days.reduce((s, d) => s + d.count, 0);

  // Deliverability, last 7 days
  const statuses = (weekTexts ?? []).map((t) => String(t.status ?? "").toUpperCase());
  const delivered = statuses.filter((s) => s === "DELIVERED").length;
  const failed = statuses.filter((s) => ["ERROR", "FAILED", "DECLINED", "UNDELIVERED"].includes(s)).length;
  const waiting = statuses.length - delivered - failed;
  const deliveredPct = statuses.length ? Math.round((delivered / statuses.length) * 100) : null;

  const main = campaigns.find((c) => c.is_morning_default);

  return (
    <>
      <PageHeader
        title="Campaigns"
        subtitle={main ? <>New leads from your sheet go to <b>{main.name}</b>.</> : "No campaign is texting your new leads yet."}
        actions={<Link href="/campaigns/new" className={buttonClass("primary")}>New campaign</Link>}
      />
      <Flash ok={sp.ok} error={sp.error} />

      <div className="grid gap-4 xl:grid-cols-[1fr_1.4fr_1fr]">
        {/* Today */}
        <section className="rounded-xl border border-line bg-white p-5">
          <div className="text-sm font-semibold text-brand">Today</div>
          <div className="text-xs text-muted">{dueToday.length ? `${dueToday.length.toLocaleString()} texts scheduled` : "Nothing scheduled"}</div>
          <div className="mt-3 flex items-center gap-5">
            <Ring value={available} total={agent.daily_send_cap} label="available" />
            <div className="grid flex-1 grid-cols-2 gap-x-4 gap-y-3">
              <Num dot="bg-brand" label="Sent" value={sentToday ?? 0} />
              <Num dot="bg-mint" label="First texts to go" value={firstToGo} />
              <Num dot="bg-amber-400" label="Follow-ups to go" value={followToGo} />
              <Num dot="bg-line" label="Daily limit" value={agent.daily_send_cap} />
            </div>
          </div>
        </section>

        {/* Scheduled sends */}
        <section className="rounded-xl border border-line bg-white p-5">
          <div className="flex items-baseline justify-between">
            <div className="text-sm font-semibold text-brand">Scheduled sends</div>
            <div className="text-xs text-muted">{scheduledTotal.toLocaleString()} in the next 7 days</div>
          </div>
          <div className="mt-4 flex h-32 items-end gap-2 border-b border-line" role="img" aria-label="Texts scheduled per day for the next 7 days">
            {days.map((d) => (
              <div key={d.key} className="group relative flex h-full flex-1 flex-col justify-end">
                <span className="mb-1 text-center text-[11px] text-muted">{d.count ? d.count.toLocaleString() : ""}</span>
                <div className="rounded-t bg-brand/80 group-hover:bg-brand" style={{ height: `${(d.count / maxDay) * 80}%`, minHeight: d.count ? 2 : 0 }} />
                <span className="pointer-events-none absolute -top-6 left-1/2 hidden -translate-x-1/2 whitespace-nowrap rounded bg-brand px-2 py-0.5 text-[11px] text-white group-hover:block">
                  {d.label}: {d.count.toLocaleString()} texts
                </span>
              </div>
            ))}
          </div>
          <div className="mt-1 flex gap-2">
            {days.map((d) => (
              <span key={d.key} className="flex-1 text-center text-[11px] text-muted">{d.label}</span>
            ))}
          </div>
        </section>

        {/* Deliverability */}
        <section className="rounded-xl border border-line bg-white p-5">
          <div className="flex items-baseline justify-between">
            <div className="text-sm font-semibold text-brand">Deliverability</div>
            <div className="text-xs text-muted">{deliveredPct === null ? "none sent this week" : `${deliveredPct}% delivered this week`}</div>
          </div>
          <div className="mt-3 flex items-center gap-5">
            <Ring value={delivered} total={statuses.length} label="delivered" />
            <div className="grid flex-1 grid-cols-2 gap-x-4 gap-y-3">
              <Num dot="bg-mint" label="Delivered" value={delivered} />
              <Num dot="bg-red-500" label="Failed" value={failed} />
              <Num dot="bg-line" label="Waiting" value={waiting} />
              <Num dot="bg-amber-400" label="Opted out" value={optOutsWeek ?? 0} />
            </div>
          </div>
        </section>
      </div>

      <div className="mt-8 mb-3 flex items-center justify-between">
        <div className="text-sm text-muted"><b className="text-brand">{(totalSent ?? 0).toLocaleString()}</b> texts sent</div>
        <div className="flex rounded-lg border border-line bg-white p-0.5 text-xs">
          {RANGES.map((r) => (
            <Link key={r.key} href={`/campaigns${r.key === "all" ? "" : `?range=${r.key}`}`} className={clsx("rounded-md px-2.5 py-1", r.key === range.key ? "bg-brand text-white" : "text-muted hover:text-brand")}>
              {r.label}
            </Link>
          ))}
        </div>
      </div>

      <div className="space-y-3">
        {rows.length === 0 ? (
          <div className="rounded-xl border border-dashed border-line bg-white p-8 text-center text-sm text-muted">
            No campaigns yet. <Link href="/campaigns/new" className="font-medium text-brand-600 hover:underline">Create your first one</Link>: a first text,
            follow-ups to their other numbers, and the AI takes over when they reply.
          </div>
        ) : null}
        {rows.map((r) => {
          const c = r.campaign;
          const done = r.enrolled > 0 && r.followupsToGo === 0 && r.reached === r.enrolled && !c.is_morning_default;
          const status = !c.is_active ? (r.enrolled ? "Paused" : "Draft") : done ? "Done" : "Running";
          return (
            <div key={c.id} className="grid items-center gap-4 rounded-xl border border-line bg-white px-5 py-4 lg:grid-cols-[minmax(220px,1.6fr)_repeat(5,minmax(90px,1fr))_auto]">
              <div className="min-w-0">
                <div className="flex items-center gap-2">
                  <Link href={`/campaigns/${c.id}`} className="truncate font-semibold text-brand hover:underline">{c.name}</Link>
                  <span className={clsx("rounded-full px-2 py-0.5 text-[11px] font-medium", status === "Running" ? "bg-mint-100 text-brand-900" : status === "Paused" ? "bg-amber-50 text-amber-800" : "bg-canvas text-muted")}>
                    {status}
                  </span>
                </div>
                <div className="truncate text-xs text-muted">
                  {c.is_morning_default ? "New leads from your sheet · " : ""}
                  {r.steps.length} text{r.steps.length === 1 ? "" : "s"} · {hourLabel(c.send_start_hour)} to {hourLabel(c.send_end_hour)} their time
                </div>
              </div>
              <div>
                <div className="text-xs text-muted">Reached</div>
                <div className="text-sm font-medium text-brand">{r.reached.toLocaleString()} of {r.enrolled.toLocaleString()}</div>
                <Bar value={r.reached} of={r.enrolled} />
              </div>
              <div>
                <div className="text-xs text-muted">Follow-ups</div>
                <div className="text-sm font-medium text-brand">{r.steps.length > 1 ? `${r.followupsSent.toLocaleString()} sent` : "None"}</div>
                <Bar value={r.followupsSent} of={r.followupsSent + r.followupsToGo} />
              </div>
              <div>
                <div className="text-xs text-muted">Replies</div>
                <div className="text-sm font-medium text-brand">{r.replies.toLocaleString()}</div>
                <Bar value={r.replies} of={r.reached} />
              </div>
              <div>
                <div className="text-xs text-muted">Interested</div>
                <div className="text-sm font-medium text-brand">{r.interested.toLocaleString()}</div>
                <Bar value={r.interested} of={r.reached} />
              </div>
              <div>
                <div className="text-xs text-muted">Booked</div>
                <div className="text-sm font-medium text-brand">{r.booked.toLocaleString()}</div>
                <Bar value={r.booked} of={r.reached} />
              </div>
              <div className="flex items-center gap-2">
                <form action={setCampaignState}>
                  <input type="hidden" name="campaign_id" value={c.id} />
                  <button name="action" value={c.is_active ? "pause" : "resume"} className={buttonClass("ghost", "sm")}>{c.is_active ? "Pause" : "Run"}</button>
                </form>
                <Link href={`/campaigns/${c.id}`} className={buttonClass("primary", "sm")}>Open</Link>
              </div>
            </div>
          );
        })}
      </div>
    </>
  );
}
