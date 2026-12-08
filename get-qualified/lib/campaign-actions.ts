"use server";

import { revalidatePath } from "next/cache";
import { redirect } from "next/navigation";
import { z } from "zod";
import { requireAgent } from "@/lib/session";
import { adminDb } from "@/lib/supabase/admin";
import { queueUntexted } from "@/lib/campaigns";
import { zonedTime } from "@/lib/time";

const StepInput = z.object({
  id: z.string().uuid().nullable().optional(),
  message: z.string().max(2000),
  use_ai: z.boolean(),
});

const CampaignInput = z.object({
  id: z.string().uuid().nullable().optional(),
  name: z.string().max(120),
  main: z.boolean(),
  first: StepInput.extend({ variants: z.array(z.string().max(2000)).max(3) }),
  followups: z.array(StepInput.extend({ wait_days: z.number().int().min(1).max(30), phone: z.number().int().min(1).max(3) })).max(8),
  start_hour: z.number().int().min(0).max(23),
  end_hour: z.number().int().min(1).max(24),
  days: z.array(z.number().int().min(0).max(6)).min(1),
  ai_replies: z.boolean(),
  starts_at: z.string().nullable(), // "YYYY-MM-DDTHH:MM" in the company's time zone
  daily_cap: z.number().int().min(0).max(100_000),
  interval_min: z.number().int().min(5).max(3600),
  interval_max: z.number().int().min(5).max(3600),
  intent: z.enum(["start", "draft"]),
});
export type CampaignPayload = z.infer<typeof CampaignInput>;

function back(id: string | null | undefined, kind: "ok" | "error", msg: string): never {
  redirect(`${id ? `/campaigns/${id}` : "/campaigns/new"}?${kind}=${encodeURIComponent(msg)}`);
}

/** Creates or updates a campaign from the builder, then optionally starts it. */
export async function saveCampaign(fd: FormData) {
  const { supabase, agent, org } = await requireAgent();
  let input: CampaignPayload;
  try {
    // The clicked button decides start vs draft.
    input = CampaignInput.parse({ ...JSON.parse(String(fd.get("payload") ?? "{}")), intent: fd.get("intent") === "draft" ? "draft" : "start" });
  } catch {
    redirect("/campaigns?error=" + encodeURIComponent("Something in the form wasn't valid. Check it and try again."));
  }
  if (!input.first.message.trim()) back(input.id, "error", "Write the first text.");
  if (input.end_hour <= input.start_hour) back(input.id, "error", "The end time has to be after the start time.");
  if (input.followups.some((f) => !f.message.trim())) back(input.id, "error", "Fill in every follow-up or remove it.");

  let startsAt: string | null = null;
  const m = input.starts_at?.match(/^(\d{4})-(\d{2})-(\d{2})T(\d{2}):(\d{2})$/);
  if (m) startsAt = zonedTime(+m[1], +m[2], +m[3], +m[4], +m[5], org.timezone).toISOString();

  const row = {
    name: input.name.trim() || "Untitled campaign",
    send_start_hour: input.start_hour,
    send_end_hour: input.end_hour,
    send_days: [...new Set(input.days)].sort(),
    starts_at: startsAt,
    ai_replies: input.ai_replies,
    is_active: input.intent === "start",
    updated_at: new Date().toISOString(),
  };

  // Campaign row (RLS keeps agents to their own).
  let id = input.id ?? null;
  if (id) {
    const { error } = await supabase.from("campaigns").update(row).eq("id", id).eq("agent_id", agent.id);
    if (error) back(id, "error", error.message);
  } else {
    const { data, error } = await supabase
      .from("campaigns")
      .insert({ ...row, org_id: agent.org_id, agent_id: agent.id })
      .select("id")
      .single();
    if (error || !data) back(null, "error", error?.message ?? "Could not create the campaign.");
    id = data.id as string;
  }

  // Steps: first text on day 0, each follow-up waits N business days after the one before.
  const desired = [
    { id: input.first.id ?? null, day_offset: 0, phone_priority: 1, message_template: input.first.message.trim(), use_ai: input.first.use_ai,
      variants: input.first.variants.map((v) => v.trim()).filter(Boolean) },
  ];
  let day = 0;
  for (const f of input.followups) {
    day += f.wait_days;
    desired.push({ id: f.id ?? null, day_offset: day, phone_priority: f.phone, message_template: f.message.trim(), use_ai: f.use_ai, variants: [] });
  }

  const db = adminDb();
  const { data: existing } = await db.from("campaign_steps").select("id").eq("campaign_id", id);
  const keep = new Set(desired.map((d) => d.id).filter(Boolean) as string[]);
  const removed = (existing ?? []).map((s) => s.id as string).filter((sid) => !keep.has(sid));
  if (removed.length) {
    // Texts already waiting for a removed step are cancelled, not sent with a blank step.
    await db
      .from("outbound_queue")
      .update({ status: "cancelled", error: "Step removed", updated_at: new Date().toISOString() })
      .in("step_id", removed)
      .eq("status", "pending");
    await db.from("campaign_steps").delete().in("id", removed);
  }
  const owned = new Set((existing ?? []).map((s) => s.id as string));
  // Two passes so step_order never collides with the unique index while reordering.
  for (const [i, d] of desired.entries()) {
    if (d.id && owned.has(d.id)) await db.from("campaign_steps").update({ step_order: 1000 + i }).eq("id", d.id);
  }
  for (const [i, d] of desired.entries()) {
    const { id: stepId, ...fields } = d;
    if (stepId && owned.has(stepId)) await db.from("campaign_steps").update({ ...fields, step_order: i + 1 }).eq("id", stepId);
    else await db.from("campaign_steps").insert({ ...fields, campaign_id: id, step_order: i + 1 });
  }

  // Pace is per Sendblue line, so it's saved on the agent.
  await db
    .from("agents")
    .update({
      daily_send_cap: input.daily_cap,
      send_interval_min_sec: input.interval_min,
      send_interval_max_sec: Math.max(input.interval_min, input.interval_max),
    })
    .eq("id", agent.id);

  // Main campaign: new leads from the sheet go here.
  if (input.main) {
    await db.from("campaigns").update({ is_morning_default: false }).eq("agent_id", agent.id).eq("is_morning_default", true).neq("id", id);
    await db.from("campaigns").update({ is_morning_default: true }).eq("id", id);
  } else {
    await db.from("campaigns").update({ is_morning_default: false }).eq("id", id);
  }

  revalidatePath("/campaigns");
  if (input.intent === "start" && input.main) {
    const { data: freshAgent } = await db.from("agents").select("*").eq("id", agent.id).single();
    const { queued, note } = await queueUntexted(freshAgent ?? agent, org);
    redirect(`/campaigns?ok=${encodeURIComponent(note ?? (queued ? `Campaign started: ${queued} lead${queued === 1 ? "" : "s"} queued.` : "Campaign started. New leads from your sheet will be texted."))}`);
  }
  redirect(`/campaigns?ok=${encodeURIComponent(input.intent === "start" ? "Saved. It texts leads once it's set to text your new leads." : "Saved as a draft.")}`);
}

export async function setCampaignState(fd: FormData) {
  const { supabase, agent } = await requireAgent();
  const id = String(fd.get("campaign_id") ?? "");
  const action = String(fd.get("action") ?? "");
  if (action === "delete") {
    const { data: enrollments } = await supabase.from("campaign_enrollments").select("id").eq("campaign_id", id);
    const ids = (enrollments ?? []).map((e) => e.id as string);
    for (let i = 0; i < ids.length; i += 500) {
      await adminDb()
        .from("outbound_queue")
        .update({ status: "cancelled", error: "Campaign deleted", updated_at: new Date().toISOString() })
        .eq("agent_id", agent.id)
        .eq("status", "pending")
        .in("enrollment_id", ids.slice(i, i + 500));
    }
    await supabase.from("campaigns").delete().eq("id", id).eq("agent_id", agent.id);
    revalidatePath("/campaigns");
    redirect("/campaigns?ok=Campaign%20deleted.");
  }
  await supabase.from("campaigns").update({ is_active: action === "resume" }).eq("id", id).eq("agent_id", agent.id);
  revalidatePath("/campaigns");
  redirect(`/campaigns?ok=${action === "resume" ? "Campaign%20running." : "Campaign%20paused."}`);
}
