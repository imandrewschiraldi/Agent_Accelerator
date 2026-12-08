import Link from "next/link";
import clsx from "clsx";
import { requireAgent } from "@/lib/session";
import { createCampaign, saveStep, updateCampaign } from "@/lib/actions";
import { localParts, zonedTime } from "@/lib/time";
import { Card, Field, Flash, Input, PageHeader, Select, Stat, Textarea, buttonClass } from "@/components/ui";
import type { CampaignStep } from "@/lib/types";

function statWindows(timeZone: string) {
  const now = new Date();
  const p = localParts(now, timeZone);
  return {
    todayStart: zonedTime(p.year, p.month, p.day, 0, 0, timeZone).toISOString(),
    weekAgo: new Date(now.getTime() - 7 * 86_400_000).toISOString(),
    monthAgo: new Date(now.getTime() - 30 * 86_400_000).toISOString(),
  };
}

export default async function CampaignsPage({ searchParams }: { searchParams: Promise<{ c?: string; ok?: string; error?: string }> }) {
  const { supabase, agent, org } = await requireAgent();
  const sp = await searchParams;

  const { todayStart, weekAgo, monthAgo } = statWindows(org.timezone);
  const count = async (q: PromiseLike<{ count: number | null }>) => (await q).count ?? 0;

  const [queued, sentToday, sentWeek, deliveredWeek, textedMonth, repliedMonth, booked, optOuts, campaignsRes] = await Promise.all([
    count(supabase.from("outbound_queue").select("id", { count: "exact", head: true }).eq("agent_id", agent.id).eq("status", "pending")),
    count(supabase.from("communications").select("id", { count: "exact", head: true }).eq("agent_id", agent.id).eq("type", "sms").eq("direction", "outbound").gte("created_at", todayStart)),
    count(supabase.from("communications").select("id", { count: "exact", head: true }).eq("agent_id", agent.id).eq("type", "sms").eq("direction", "outbound").gte("created_at", weekAgo)),
    count(supabase.from("communications").select("id", { count: "exact", head: true }).eq("agent_id", agent.id).eq("type", "sms").eq("direction", "outbound").eq("status", "DELIVERED").gte("created_at", weekAgo)),
    count(supabase.from("contacts").select("id", { count: "exact", head: true }).eq("agent_id", agent.id).eq("is_texted", true).gte("last_outbound_at", monthAgo)),
    count(supabase.from("contacts").select("id", { count: "exact", head: true }).eq("agent_id", agent.id).eq("is_texted", true).gte("last_outbound_at", monthAgo).not("last_inbound_at", "is", null)),
    count(supabase.from("contacts").select("id", { count: "exact", head: true }).eq("agent_id", agent.id).eq("sentiment_tag", "booked")),
    count(supabase.from("contacts").select("id", { count: "exact", head: true }).eq("agent_id", agent.id).eq("texting_status", "opted_out")),
    supabase.from("campaigns").select("*").eq("agent_id", agent.id).order("created_at"),
  ]);
  const pct = (a: number, b: number) => (b ? `${Math.round((a / b) * 100)}%` : "—");
  const campaigns = campaignsRes.data ?? [];
  const selected = campaigns.find((c) => c.id === sp.c) ?? campaigns.find((c) => c.is_morning_default) ?? campaigns[0];
  const { data: steps } = selected
    ? await supabase.from("campaign_steps").select("*").eq("campaign_id", selected.id).order("step_order").returns<CampaignStep[]>()
    : { data: [] as CampaignStep[] };

  return (
    <>
      <PageHeader
        title="Campaigns"
        subtitle={`New leads are enrolled in your morning campaign at ${org.sync_time} (${org.timezone}) and texted one at a time, ${agent.send_interval_min_sec}-${agent.send_interval_max_sec}s apart.`}
      />
      <Flash ok={sp.ok} error={sp.error} />
      <div className="mb-6 grid grid-cols-2 gap-3 md:grid-cols-3 xl:grid-cols-6">
        <Stat label="Leads queued" value={queued} />
        <Stat label="Sent today" value={sentToday} hint={`cap ${agent.daily_send_cap}`} />
        <Stat label="Delivery rate" value={pct(deliveredWeek, sentWeek)} hint="last 7 days" />
        <Stat label="Reply rate" value={pct(repliedMonth, textedMonth)} hint="last 30 days" />
        <Stat label="Booked calls" value={booked} />
        <Stat label="Opt-outs" value={optOuts} />
      </div>

      <div className="grid gap-6 lg:grid-cols-[260px_1fr]">
        <div className="space-y-2">
          {campaigns.map((c) => (
            <Link
              key={c.id}
              href={`/campaigns?c=${c.id}`}
              className={clsx("block rounded-lg border px-3 py-2.5", c.id === selected?.id ? "border-mint bg-mint-50" : "border-line bg-white hover:bg-canvas")}
            >
              <div className="text-sm font-medium text-brand">{c.name}</div>
              <div className="text-xs text-muted">
                {c.is_morning_default ? "Morning campaign · " : ""}
                {c.is_active ? "Active" : "Paused"}
              </div>
            </Link>
          ))}
          <form action={createCampaign} className="flex gap-2 pt-2">
            <Input name="name" placeholder="New campaign name" />
            <button className={buttonClass("primary", "sm")}>Add</button>
          </form>
        </div>

        {selected ? (
          <div className="space-y-4">
            <Card
              title={selected.name}
              actions={
                <form action={updateCampaign} className="flex gap-2">
                  <input type="hidden" name="campaign_id" value={selected.id} />
                  {!selected.is_morning_default ? (
                    <button name="action" value="make_morning" className={buttonClass("accent", "sm")}>
                      Use for morning blast
                    </button>
                  ) : null}
                  <button name="action" value="toggle_active" className={buttonClass("ghost", "sm")}>
                    {selected.is_active ? "Pause" : "Activate"}
                  </button>
                </form>
              }
            >
              <p className="text-sm text-muted">
                Steps run on business days after enrollment. Any reply from any number stops the rest of the sequence for that
                lead, and an opt-out blocks the number agency-wide.
              </p>
            </Card>

            {(steps ?? []).map((s) => (
              <Card key={s.id} title={`Step ${s.step_order}: Day ${s.day_offset + 1} → Phone ${s.phone_priority}`}>
                <StepForm campaignId={selected.id} step={s} />
              </Card>
            ))}
            <Card title="Add a step">
              <StepForm campaignId={selected.id} />
            </Card>
          </div>
        ) : (
          <Card>
            <p className="text-sm text-muted">Create your first campaign. It starts with a Day 1 / Day 2 / Day 4 waterfall across Phones 1, 2 and 3.</p>
          </Card>
        )}
      </div>
    </>
  );
}

function StepForm({ campaignId, step }: { campaignId: string; step?: CampaignStep }) {
  return (
    <form action={saveStep} className="grid gap-3 md:grid-cols-[120px_140px_1fr]">
      <input type="hidden" name="campaign_id" value={campaignId} />
      {step ? <input type="hidden" name="step_id" value={step.id} /> : null}
      <Field label="Send on day">
        <Select name="day_offset" defaultValue={step?.day_offset ?? 1}>
          {Array.from({ length: 14 }, (_, i) => (
            <option key={i} value={i}>
              Day {i + 1}
            </option>
          ))}
        </Select>
      </Field>
      <Field label="Text number">
        <Select name="phone_priority" defaultValue={step?.phone_priority ?? 1}>
          <option value={1}>Phone 1</option>
          <option value={2}>Phone 2</option>
          <option value={3}>Phone 3</option>
        </Select>
      </Field>
      <Field
        label="Message"
        hint={
          <>
            With AI on, these are instructions Claude follows to write a personal text from the row&apos;s data. With AI off,
            it&apos;s sent as written; use {"{{owner_first_name}}"}, {"{{business_name}}"}, {"{{agent_first_name}}"}, {"{{booking_link}}"}.
          </>
        }
      >
        <Textarea name="message_template" rows={3} defaultValue={step?.message_template} required />
      </Field>
      <div className="flex items-center gap-4 md:col-span-3">
        <label className="flex items-center gap-2 text-sm">
          <input type="checkbox" name="use_ai" defaultChecked={step?.use_ai ?? true} className="accent-mint" /> Write with AI
        </label>
        <button className={buttonClass("primary", "sm")}>{step ? "Save step" : "Add step"}</button>
        {step ? (
          <button name="action" value="delete" className={buttonClass("danger", "sm")}>
            Delete
          </button>
        ) : null}
      </div>
    </form>
  );
}
