"use server";

import { revalidatePath } from "next/cache";
import { redirect } from "next/navigation";
import { requireAgent } from "@/lib/session";
import { adminDb } from "@/lib/supabase/admin";
import { ensureDeal } from "@/lib/deals";
import { STAGES, type DealStage } from "@/lib/stages";
import { requireFullPlatform } from "@/lib/plan";

const str = (fd: FormData, k: string) => String(fd.get(k) ?? "").trim();
const numOrNull = (fd: FormData, k: string) => {
  const v = str(fd, k).replace(/[$,]/g, "");
  if (!v) return null;
  const n = Number(v);
  return Number.isFinite(n) ? n : null;
};
const back = (fd: FormData, fallback: string) => str(fd, "back") || fallback;

// ───────────── Pipeline ─────────────

/** Called from the Kanban board (drag) and the stage dropdown. */
export async function moveDeal(dealId: string, stage: DealStage, deadReason?: string) {
  const { supabase, agent } = await requireAgent();
  await requireFullPlatform(agent.org_id);
  if (!STAGES.includes(stage)) throw new Error("Unknown stage");
  const { data: deal } = await supabase.from("deals").select("id, stage, org_id, agent_id, contact_id").eq("id", dealId).maybeSingle();
  if (!deal || deal.stage === stage) return;
  const now = new Date().toISOString();
  const { error } = await supabase
    .from("deals")
    .update({ stage, stage_changed_at: now, last_activity_at: now, ...(stage === "dead" ? { dead_reason: deadReason ?? null } : {}) })
    .eq("id", dealId);
  if (error) throw new Error(error.code === "23505" ? "This contact already has another open deal." : error.message);
  await supabase.from("deal_stage_history").insert({
    org_id: deal.org_id, agent_id: deal.agent_id, deal_id: deal.id, contact_id: deal.contact_id,
    from_stage: deal.stage, to_stage: stage, changed_by: agent.id,
  });
  revalidatePath("/pipeline");
  revalidatePath(`/contacts/${deal.contact_id}`);
}

export async function moveDealForm(fd: FormData) {
  await moveDeal(str(fd, "deal_id"), str(fd, "stage") as DealStage, str(fd, "dead_reason") || undefined);
  redirect(back(fd, "/pipeline"));
}

export async function openDeal(fd: FormData) {
  const { agent, supabase } = await requireAgent();
  await requireFullPlatform(agent.org_id);
  const contactId = str(fd, "contact_id");
  // RLS check that the caller can see this contact.
  const { data: c } = await supabase.from("contacts").select("id").eq("id", contactId).maybeSingle();
  if (!c) redirect("/contacts");
  const dealId = await ensureDeal(contactId, (str(fd, "stage") as DealStage) || "new_lead", agent.id);
  const amount = numOrNull(fd, "amount_requested");
  if (dealId && amount !== null) await supabase.from("deals").update({ amount_requested: amount }).eq("id", dealId);
  revalidatePath("/pipeline");
  redirect(back(fd, `/contacts/${contactId}`));
}

export async function saveUnderwriting(fd: FormData) {
  const { supabase, agent } = await requireAgent();
  await requireFullPlatform(agent.org_id);
  const dealId = str(fd, "deal_id");
  await supabase
    .from("deals")
    .update({
      amount_requested: numOrNull(fd, "amount_requested"),
      commission_points: numOrNull(fd, "commission_points") ?? 8,
      monthly_gross_revenue: numOrNull(fd, "monthly_gross_revenue"),
      avg_daily_balance: numOrNull(fd, "avg_daily_balance"),
      nsf_count: numOrNull(fd, "nsf_count"),
      existing_positions: numOrNull(fd, "existing_positions"),
      time_in_business: str(fd, "time_in_business") || null,
      credit_score: numOrNull(fd, "credit_score"),
      use_of_funds: str(fd, "use_of_funds") || null,
      ai_filled: [], // saved by a person: no longer "AI filled, check it"
      last_activity_at: new Date().toISOString(),
    })
    .eq("id", dealId);
  revalidatePath("/pipeline");
  redirect(back(fd, "/pipeline"));
}

// ───────────── Lender submissions ─────────────

export async function addSubmission(fd: FormData) {
  const { supabase, agent } = await requireAgent();
  await requireFullPlatform(agent.org_id);
  const dealId = str(fd, "deal_id");
  const { data: deal } = await supabase.from("deals").select("id, org_id, agent_id, contact_id, stage").eq("id", dealId).maybeSingle();
  if (!deal) redirect(back(fd, "/pipeline"));
  await supabase.from("submissions").insert({
    org_id: deal!.org_id,
    agent_id: deal!.agent_id,
    deal_id: deal!.id,
    contact_id: deal!.contact_id,
    lender_name: str(fd, "lender_name") || "Lender",
    offer_amount: numOrNull(fd, "offer_amount"),
    factor_rate: numOrNull(fd, "factor_rate"),
    term_days: numOrNull(fd, "term_days"),
    payment_frequency: str(fd, "payment_frequency") === "weekly" ? "weekly" : "daily",
    payment_amount: numOrNull(fd, "payment_amount"),
    status: (["pending", "approved", "declined", "counter_offer"].includes(str(fd, "status")) ? str(fd, "status") : "pending"),
    notes: str(fd, "notes") || null,
  });
  // First submission moves the deal along the pipeline.
  if (["new_lead", "contacted", "statements_requested"].includes(deal!.stage as string)) await moveDeal(deal!.id, "submitted");
  await supabase.from("deals").update({ last_activity_at: new Date().toISOString() }).eq("id", deal!.id);
  redirect(back(fd, "/pipeline"));
}

export async function updateSubmission(fd: FormData) {
  const { supabase, agent } = await requireAgent();
  await requireFullPlatform(agent.org_id);
  const id = str(fd, "submission_id");
  const status = str(fd, "status");
  const { data: sub } = await supabase.from("submissions").select("id, deal_id").eq("id", id).maybeSingle();
  if (!sub) redirect(back(fd, "/pipeline"));
  const patch: Record<string, unknown> = {};
  if (["pending", "approved", "declined", "counter_offer"].includes(status)) patch.status = status;
  for (const k of ["offer_amount", "factor_rate", "term_days", "payment_amount"]) {
    const v = numOrNull(fd, k);
    if (v !== null) patch[k] = v;
  }
  await supabase.from("submissions").update(patch).eq("id", id);
  if (status === "approved" || status === "counter_offer") {
    const { data: deal } = await supabase.from("deals").select("stage").eq("id", sub!.deal_id).single();
    if (deal && ["new_lead", "contacted", "statements_requested", "submitted"].includes(deal.stage as string)) {
      await moveDeal(sub!.deal_id as string, "offer_received");
    }
  }
  redirect(back(fd, "/pipeline"));
}

/** Picks the winning offer: creates the Funded Advance and moves the deal to Funded. */
export async function markWinningOffer(fd: FormData) {
  const { supabase, agent } = await requireAgent();
  await requireFullPlatform(agent.org_id);
  const { data: sub } = await supabase.from("submissions").select("*").eq("id", str(fd, "submission_id")).maybeSingle();
  if (!sub) redirect(back(fd, "/pipeline"));
  const offer = Number(sub!.offer_amount);
  const factor = Number(sub!.factor_rate);
  if (!(offer > 0) || !(factor >= 1)) {
    redirect(`${back(fd, "/pipeline")}${back(fd, "").includes("?") ? "&" : "?"}error=${encodeURIComponent("Add the offer amount and factor rate first.")}`);
  }
  const payback = Math.round(offer * factor * 100) / 100;
  const termDays = Number(sub!.term_days) || null;
  const payment =
    Number(sub!.payment_amount) ||
    (termDays ? Math.round((payback / (sub!.payment_frequency === "weekly" ? Math.max(1, Math.round(termDays / 7)) : termDays)) * 100) / 100 : 0);

  await supabase.from("submissions").update({ is_winning: false }).eq("deal_id", sub!.deal_id);
  await supabase.from("submissions").update({ is_winning: true, status: "approved" }).eq("id", sub!.id);
  const { data: existing } = await adminDb().from("funded_advances").select("id").eq("contact_id", sub!.contact_id).eq("funder_name", sub!.lender_name).eq("funded_amount", offer).maybeSingle();
  if (!existing) {
    await supabase.from("funded_advances").insert({
      org_id: sub!.org_id,
      agent_id: sub!.agent_id,
      contact_id: sub!.contact_id,
      funder_name: sub!.lender_name,
      funded_amount: offer,
      factor_rate: factor,
      payback_amount: payback,
      payment_frequency: sub!.payment_frequency,
      payment_amount: payment,
      remaining_balance: payback,
      funded_date: new Date().toISOString().slice(0, 10),
    });
  }
  await supabase.from("deals").update({ amount_requested: offer }).eq("id", sub!.deal_id);
  await moveDeal(sub!.deal_id as string, "funded");
  revalidatePath("/advances");
  redirect(back(fd, "/pipeline"));
}

// ───────────── Tasks & calendar ─────────────

export async function createTask(fd: FormData) {
  const { supabase, agent } = await requireAgent();
  await requireFullPlatform(agent.org_id);
  const due = str(fd, "due_at");
  const tzOffset = Number(fd.get("tz_offset") ?? 0); // minutes, from the browser
  const dueAt = due ? new Date(new Date(`${due}:00Z`).getTime() + tzOffset * 60_000) : new Date(Date.now() + 3600_000);
  const contactId = str(fd, "contact_id") || null;
  await supabase.from("tasks").insert({
    org_id: agent.org_id,
    agent_id: agent.id,
    contact_id: contactId,
    deal_id: str(fd, "deal_id") || null,
    title: str(fd, "title") || "Follow up",
    due_at: dueAt.toISOString(),
  });
  revalidatePath("/tasks");
  redirect(back(fd, "/tasks"));
}

export async function completeTask(fd: FormData) {
  const { supabase, agent } = await requireAgent();
  await requireFullPlatform(agent.org_id);
  const undo = str(fd, "undo") === "1";
  await supabase.from("tasks").update({ done_at: undo ? null : new Date().toISOString() }).eq("id", str(fd, "task_id"));
  revalidatePath("/tasks");
  redirect(back(fd, "/tasks"));
}

export async function createEvent(fd: FormData) {
  const { supabase, agent } = await requireAgent();
  await requireFullPlatform(agent.org_id);
  const tzOffset = Number(fd.get("tz_offset") ?? 0);
  const toUtc = (v: string) => new Date(new Date(`${v}:00Z`).getTime() + tzOffset * 60_000);
  const start = str(fd, "starts_at");
  if (!start) redirect(back(fd, "/calendar"));
  const startsAt = toUtc(start);
  const minutes = Math.max(5, Number(fd.get("duration_min") ?? 30) || 30);
  await supabase.from("calendar_events").insert({
    org_id: agent.org_id,
    agent_id: agent.id,
    contact_id: str(fd, "contact_id") || null,
    title: str(fd, "title") || "Call",
    starts_at: startsAt.toISOString(),
    ends_at: new Date(startsAt.getTime() + minutes * 60_000).toISOString(),
    notes: str(fd, "notes") || null,
  });
  revalidatePath("/calendar");
  redirect(back(fd, "/calendar"));
}

export async function deleteEvent(fd: FormData) {
  const { supabase, agent } = await requireAgent();
  await requireFullPlatform(agent.org_id);
  await supabase.from("calendar_events").delete().eq("id", str(fd, "event_id"));
  revalidatePath("/calendar");
  redirect(back(fd, "/calendar"));
}

export async function deleteDocument(fd: FormData) {
  const { supabase, agent } = await requireAgent();
  await requireFullPlatform(agent.org_id);
  const { data: doc } = await supabase.from("documents").select("id, storage_path, contact_id").eq("id", str(fd, "document_id")).maybeSingle();
  if (doc) {
    await adminDb().storage.from("documents").remove([doc.storage_path as string]);
    await supabase.from("documents").delete().eq("id", doc.id);
  }
  redirect(back(fd, "/contacts"));
}
