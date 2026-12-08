"use server";

import { revalidatePath } from "next/cache";
import { redirect } from "next/navigation";
import { after } from "next/server";
import { requireAgent } from "@/lib/session";
import { adminDb } from "@/lib/supabase/admin";
import { encrypt } from "@/lib/crypto";
import { checkSheetAccess, parseSheetId, testServiceAccount } from "@/lib/sheets/google";
import Anthropic from "@anthropic-ai/sdk";
import { clearOrgSecretsCache } from "@/lib/integrations";
import { MAPPED_FIELDS } from "@/lib/sheets/mapping";
import { syncAgent } from "@/lib/sync";
import { renewDriveWatch } from "@/lib/drive-watch";
import { toE164 } from "@/lib/phone";
import { optOutNumber } from "@/lib/inbound";
import { haltContact } from "@/lib/campaigns";
import { ensureDeal } from "@/lib/deals";
import { getSendblueCreds, sendText } from "@/lib/sendblue";
import { testCalendar } from "@/lib/calendar";
import { requireFullPlatform } from "@/lib/plan";

const str = (fd: FormData, k: string) => String(fd.get(k) ?? "").trim();
const num = (fd: FormData, k: string, fallback: number) => {
  const n = Number(fd.get(k));
  return Number.isFinite(n) ? n : fallback;
};

function flash(path: string, kind: "ok" | "error", message: string): never {
  redirect(`${path}${path.includes("?") ? "&" : "?"}${kind}=${encodeURIComponent(message)}`);
}

export async function signOut() {
  const { supabase } = await requireAgent();
  await supabase.auth.signOut();
  redirect("/login");
}

// ───────────── Integrations: Google Sheet ─────────────

export async function connectSheet(fd: FormData) {
  const { agent } = await requireAgent();
  const sheetId = parseSheetId(str(fd, "sheet_url"));
  if (!sheetId) flash("/integrations", "error", "That doesn't look like a Google Sheets link.");
  let access: Awaited<ReturnType<typeof checkSheetAccess>>;
  try {
    access = await checkSheetAccess(agent.org_id, sheetId!);
  } catch (err) {
    flash("/integrations", "error", (err as Error).message);
  }
  const tab = str(fd, "sheet_tab") || access!.tabs[0];
  const db = adminDb();
  await db
    .from("agents")
    .update({
      google_sheet_id: sheetId,
      google_sheet_tab: access!.tabs.includes(tab) ? tab : access!.tabs[0],
      sheet_title: access!.title,
      sheet_can_edit: access!.canEdit,
      sheet_connected_at: new Date().toISOString(),
    })
    .eq("id", agent.id);
  after(async () => {
    const { data: fresh } = await db
      .from("agents")
      .select("id, org_id, google_sheet_id, drive_channel_id, drive_resource_id")
      .eq("id", agent.id)
      .single();
    if (fresh) await renewDriveWatch(fresh as { id: string; org_id: string; google_sheet_id: string | null; drive_channel_id: string | null; drive_resource_id: string | null });
    await syncAgent(agent.id, "manual");
  });
  revalidatePath("/", "layout");
  flash(
    "/integrations",
    "ok",
    `Connected "${access!.title}". ${access!.canEdit ? "Editing from the Data tab is on." : "Read-only: share as Editor to edit from the Data tab."} First import is running.`,
  );
}

export async function saveColumnMap(fd: FormData) {
  const { agent } = await requireAgent();
  const map: Record<string, string> = {};
  for (const f of MAPPED_FIELDS) {
    const v = str(fd, `map_${f}`);
    if (v) map[f] = v;
  }
  await adminDb().from("agents").update({ sheet_column_map: map }).eq("id", agent.id);
  revalidatePath("/settings");
  flash("/settings", "ok", "Column mapping saved. It applies from the next sync.");
}

// ───────────── Integrations: Sendblue / Twilio; Manage: pacing ─────────────

async function saveSecrets(agentId: string, patch: Record<string, string>) {
  const enc: Record<string, string> = {};
  for (const [k, v] of Object.entries(patch)) if (v) enc[k] = encrypt(v); // blank = keep current
  if (Object.keys(enc).length) {
    await adminDb()
      .from("agent_secrets")
      .upsert({ agent_id: agentId, ...enc, updated_at: new Date().toISOString() }, { onConflict: "agent_id" });
  }
}

export async function saveSendblue(fd: FormData) {
  const { agent } = await requireAgent();
  const number = str(fd, "sendblue_phone_number");
  const e164 = number ? toE164(number) : null;
  if (number && !e164) flash("/integrations", "error", "Enter the Sendblue number like +15551234567.");
  await adminDb().from("agents").update({ sendblue_phone_number: e164 }).eq("id", agent.id);
  await saveSecrets(agent.id, { sendblue_api_key: str(fd, "sendblue_api_key"), sendblue_api_secret: str(fd, "sendblue_api_secret") });
  revalidatePath("/integrations");
  flash("/integrations", "ok", "Sendblue settings saved.");
}

export async function saveTwilio(fd: FormData) {
  const { agent } = await requireAgent();
  await requireFullPlatform(agent.org_id);
  await adminDb()
    .from("agents")
    .update({
      twilio_account_sid: str(fd, "twilio_account_sid") || null,
      twilio_api_key_sid: str(fd, "twilio_api_key_sid") || null,
      twilio_twiml_app_sid: str(fd, "twilio_twiml_app_sid") || null,
    })
    .eq("id", agent.id);
  await saveSecrets(agent.id, {
    twilio_auth_token: str(fd, "twilio_auth_token"),
    twilio_api_key_secret: str(fd, "twilio_api_key_secret"),
  });
  revalidatePath("/integrations");
  flash("/integrations", "ok", "Twilio settings saved.");
}

// ───────────── Integrations: Claude keys ─────────────

/** Returns an error message if Anthropic rejects the key; network trouble doesn't block saving. */
async function claudeKeyProblem(key: string): Promise<string | null> {
  try {
    await new Anthropic({ apiKey: key, maxRetries: 0, timeout: 15_000 }).models.list({ limit: 1 });
    return null;
  } catch (err) {
    if (err instanceof Anthropic.AuthenticationError || err instanceof Anthropic.PermissionDeniedError) {
      return "Anthropic didn't accept that key. Copy it again from console.anthropic.com → API keys.";
    }
    return null;
  }
}

/** An agent's own Claude key (optional). Without one, the company key is used. */
export async function saveAgentClaudeKey(fd: FormData) {
  const { agent } = await requireAgent();
  if (str(fd, "remove") === "1") {
    await adminDb().from("agent_secrets").update({ anthropic_api_key: null }).eq("agent_id", agent.id);
    revalidatePath("/integrations");
    flash("/integrations", "ok", "Your Claude key was removed. The company key is used now.");
  }
  const key = str(fd, "anthropic_api_key");
  if (!key) flash("/integrations", "error", "Paste a Claude API key first.");
  const problem = await claudeKeyProblem(key);
  if (problem) flash("/integrations", "error", problem);
  await saveSecrets(agent.id, { anthropic_api_key: key });
  revalidatePath("/integrations");
  flash("/integrations", "ok", "Claude key saved. Your texts and replies now bill to it.");
}

// ───────────── Integrations: company keys (admin) ─────────────

export async function saveCompanyIntegrations(fd: FormData) {
  const { org } = await requireAdmin();
  const db = adminDb();
  const patch: Record<string, string | null> = {};
  const section = str(fd, "section");

  if (section === "claude") {
    if (str(fd, "remove") === "1") patch.anthropic_api_key = null;
    else {
      const key = str(fd, "anthropic_api_key");
      if (!key) flash("/integrations", "error", "Paste the company Claude API key first.");
      const problem = await claudeKeyProblem(key);
      if (problem) flash("/integrations", "error", problem);
      patch.anthropic_api_key = encrypt(key);
    }
  }

  if (section === "google") {
    if (str(fd, "remove") === "1") {
      patch.google_service_account_email = null;
      patch.google_service_account_private_key = null;
    } else {
      // Accepts the whole JSON key file, or the email and private key separately.
      let email = str(fd, "google_email");
      let privateKey = String(fd.get("google_key") ?? "").trim();
      if (privateKey.startsWith("{")) {
        try {
          const json = JSON.parse(privateKey) as { client_email?: string; private_key?: string };
          email = json.client_email ?? email;
          privateKey = json.private_key ?? "";
        } catch {
          flash("/integrations", "error", "That JSON key file couldn't be read. Paste the whole file contents.");
        }
      }
      privateKey = privateKey.replace(/\\n/g, "\n");
      if (!/@.+\.iam\.gserviceaccount\.com$/.test(email)) flash("/integrations", "error", "Enter the service account email (ends in .iam.gserviceaccount.com).");
      if (!privateKey.includes("PRIVATE KEY")) flash("/integrations", "error", "Paste the private key, or the whole JSON key file.");
      patch.google_service_account_email = email;
      patch.google_service_account_private_key = encrypt(privateKey);
    }
  }

  if (!Object.keys(patch).length) flash("/integrations", "error", "Nothing to save.");
  await db.from("org_secrets").upsert({ org_id: org.id, ...patch, updated_at: new Date().toISOString() }, { onConflict: "org_id" });
  clearOrgSecretsCache(org.id);
  revalidatePath("/integrations");

  if (section === "google" && patch.google_service_account_email) {
    try {
      await testServiceAccount(org.id);
    } catch (err) {
      flash("/integrations", "error", `Saved, but Google rejected the service account: ${(err as Error).message.slice(0, 200)}`);
    }
    flash("/integrations", "ok", "Google service account saved and working. Agents share their sheets with its email.");
  }
  flash("/integrations", "ok", section === "claude" && patch.anthropic_api_key ? "Company Claude key saved." : "Removed.");
}

export async function savePacing(fd: FormData) {
  const { agent } = await requireAgent();
  const min = Math.max(5, num(fd, "send_interval_min_sec", 30));
  await adminDb()
    .from("agents")
    .update({
      daily_send_cap: Math.max(0, num(fd, "daily_send_cap", 150)),
      send_interval_min_sec: min,
      send_interval_max_sec: Math.max(min, num(fd, "send_interval_max_sec", 60)),
    })
    .eq("id", agent.id);
  revalidatePath("/settings");
  flash("/settings", "ok", "Send pacing saved.");
}

// ───────────── AI Agent Studio ─────────────

export async function saveAiStudio(fd: FormData) {
  const { agent } = await requireAgent();
  await adminDb()
    .from("agents")
    .update({
      ai_system_prompt: str(fd, "ai_system_prompt").slice(0, 8000),
      ai_qualifying_rules: str(fd, "ai_qualifying_rules").slice(0, 4000),
      booking_link: str(fd, "booking_link") || null,
      ai_auto_reply_enabled: fd.get("ai_auto_reply_enabled") === "on",
    })
    .eq("id", agent.id);
  revalidatePath("/ai-agent");
  flash("/ai-agent", "ok", "AI agent saved.");
}

export async function saveAutomations(fd: FormData) {
  const { agent, org } = await requireAgent();
  const on = (k: string) => fd.get(k) === "on";
  const hhmm = (k: string, fallback: string) => (/^([01]\d|2[0-3]):[0-5]\d$/.test(str(fd, k)) ? str(fd, k) : fallback);
  const minutes = Math.min(120, Math.max(10, Number(str(fd, "meeting_minutes")) || 15));
  const calendarId = str(fd, "google_calendar_id").slice(0, 200) || null;
  const booksCalls = on("ai_books_calls");
  const patch = {
    ai_fill_fields: on("ai_fill_fields"),
    ai_move_stages: on("ai_move_stages"),
    ai_create_tasks: on("ai_create_tasks"),
    ai_read_statements: on("ai_read_statements"),
    ai_call_summaries: on("ai_call_summaries"),
    ai_books_calls: booksCalls && !!calendarId,
    google_calendar_id: calendarId,
    meeting_minutes: minutes,
    booking_day_start: hhmm("booking_day_start", "09:00"),
    booking_day_end: hhmm("booking_day_end", "17:00"),
  };
  if (patch.booking_day_end <= patch.booking_day_start) flash("/ai-agent", "error", "Booking hours must end after they start.");
  // Check the calendar is shared before turning booking on.
  if (booksCalls && calendarId) {
    try {
      await testCalendar({ ...agent, org_id: org.id, google_calendar_id: calendarId, meeting_minutes: minutes });
    } catch (err) {
      await adminDb().from("agents").update({ ...patch, ai_books_calls: false }).eq("id", agent.id);
      flash("/ai-agent", "error", `Saved, but booking is off: ${(err as Error).message}`);
    }
  }
  await adminDb().from("agents").update(patch).eq("id", agent.id);
  revalidatePath("/ai-agent");
  flash(
    "/ai-agent",
    "ok",
    booksCalls && !calendarId ? "Saved. Add your Google Calendar ID to let the AI book calls." : "Automations saved.",
  );
}

// ───────────── Contacts ─────────────

export async function setContactFlag(fd: FormData) {
  const { supabase, agent, org } = await requireAgent();
  const id = str(fd, "contact_id");
  const action = str(fd, "action");
  const back = str(fd, "back") || "/contacts";
  // RLS check first: some steps below use the service-role client.
  const { data: visible } = await supabase.from("contacts").select("id").eq("id", id).maybeSingle();
  if (!visible) redirect(back);
  if (action === "pause_ai") await supabase.from("contacts").update({ ai_paused: true }).eq("id", id);
  if (action === "resume_ai") await supabase.from("contacts").update({ ai_paused: false }).eq("id", id);
  if (action === "mark_texted") await supabase.from("contacts").update({ is_texted: true, texting_status: "texted" }).eq("id", id);
  if (action === "mark_untexted") {
    await supabase.from("contacts").update({ is_texted: false, texting_status: "untexted", skip_reason: null }).eq("id", id).neq("texting_status", "opted_out");
  }
  if (action === "stop_sequence") await haltContact(id, "stopped by agent");
  if (action === "set_tag") {
    const tag = str(fd, "tag");
    if (["new", "positive", "interested", "neutral", "negative", "booked"].includes(tag)) {
      await supabase.from("contacts").update({ sentiment_tag: tag }).eq("id", id);
      // Booked or interested leads get a deal on the pipeline; booked leads stop the drip.
      if (tag === "booked") await haltContact(id, "booked");
      if (tag === "booked" || tag === "interested") await ensureDeal(id, "contacted", agent.id);
    }
  }
  if (action === "opt_out_all") {
    const { data: phones } = await supabase.from("contact_phones").select("phone_e164").eq("contact_id", id);
    for (const p of phones ?? []) await optOutNumber(org.id, p.phone_e164 as string, id, "Marked by agent");
  }
  revalidatePath(back);
  redirect(back);
}

export async function saveUnderwritingNotes(fd: FormData) {
  const { supabase } = await requireAgent();
  const id = str(fd, "contact_id");
  await supabase.from("contacts").update({ underwriting_notes: str(fd, "underwriting_notes").slice(0, 20000) }).eq("id", id);
  revalidatePath("/inbox");
}

export async function optOutPhone(fd: FormData) {
  const { supabase, org } = await requireAgent();
  const phoneId = str(fd, "phone_id");
  const { data: phone } = await supabase.from("contact_phones").select("phone_e164, contact_id").eq("id", phoneId).maybeSingle();
  if (phone) await optOutNumber(org.id, phone.phone_e164 as string, phone.contact_id as string, "Marked by agent");
  const back = str(fd, "back") || "/inbox";
  revalidatePath(back);
  redirect(back);
}

// ───────────── Campaigns ─────────────

export async function createCampaign(fd: FormData) {
  const { supabase, agent } = await requireAgent();
  const name = str(fd, "name") || "New campaign";
  const { data: existing } = await supabase.from("campaigns").select("id").eq("agent_id", agent.id).eq("is_morning_default", true).maybeSingle();
  const { data: c, error } = await supabase
    .from("campaigns")
    .insert({ org_id: agent.org_id, agent_id: agent.id, name, is_morning_default: !existing })
    .select("id")
    .single();
  if (error || !c) flash("/campaigns", "error", error?.message ?? "Could not create campaign");
  // Starter waterfall: Day 1 Phone 1 -> Day 2 Phone 2 -> Day 4 Phone 3.
  await supabase.from("campaign_steps").insert([
    { campaign_id: c!.id, step_order: 1, day_offset: 0, phone_priority: 1, use_ai: true,
      message_template: "First touch. Introduce yourself and ask if they're open to working capital for the business this month." },
    { campaign_id: c!.id, step_order: 2, day_offset: 1, phone_priority: 2, use_ai: true,
      message_template: "Short follow-up from a different angle. Mention quick decisions and no impact to credit to check options." },
    { campaign_id: c!.id, step_order: 3, day_offset: 3, phone_priority: 3, use_ai: true,
      message_template: "Last friendly check-in. Ask if now's a bad time and whether to circle back next month." },
  ]);
  revalidatePath("/campaigns");
  redirect(`/campaigns?c=${c!.id}`);
}

export async function updateCampaign(fd: FormData) {
  const { supabase, agent } = await requireAgent();
  const id = str(fd, "campaign_id");
  const action = str(fd, "action");
  if (action === "make_morning") {
    await supabase.from("campaigns").update({ is_morning_default: false }).eq("agent_id", agent.id).eq("is_morning_default", true);
    await supabase.from("campaigns").update({ is_morning_default: true, is_active: true }).eq("id", id);
  } else if (action === "toggle_active") {
    const { data } = await supabase.from("campaigns").select("is_active").eq("id", id).single();
    await supabase.from("campaigns").update({ is_active: !data?.is_active }).eq("id", id);
  } else if (action === "rename") {
    await supabase.from("campaigns").update({ name: str(fd, "name") || "Campaign" }).eq("id", id);
  }
  revalidatePath("/campaigns");
  redirect(`/campaigns?c=${id}`);
}

export async function saveStep(fd: FormData) {
  const { supabase } = await requireAgent();
  const campaignId = str(fd, "campaign_id");
  const stepId = str(fd, "step_id");
  const row = {
    day_offset: Math.max(0, num(fd, "day_offset", 0)),
    phone_priority: Math.min(3, Math.max(1, num(fd, "phone_priority", 1))),
    message_template: str(fd, "message_template").slice(0, 2000) || "Friendly follow-up.",
    use_ai: fd.get("use_ai") === "on",
  };
  if (str(fd, "action") === "delete" && stepId) {
    await supabase.from("campaign_steps").delete().eq("id", stepId);
  } else if (stepId) {
    await supabase.from("campaign_steps").update(row).eq("id", stepId);
  } else {
    const { data: last } = await supabase
      .from("campaign_steps")
      .select("step_order")
      .eq("campaign_id", campaignId)
      .order("step_order", { ascending: false })
      .limit(1)
      .maybeSingle();
    await supabase.from("campaign_steps").insert({ ...row, campaign_id: campaignId, step_order: (last?.step_order ?? 0) + 1 });
  }
  revalidatePath("/campaigns");
  redirect(`/campaigns?c=${campaignId}`);
}

// ───────────── Funded advances ─────────────

export async function createAdvance(fd: FormData) {
  const { supabase, agent } = await requireAgent();
  const funded = num(fd, "funded_amount", 0);
  const factor = num(fd, "factor_rate", 0);
  if (!(funded > 0) || !(factor >= 1)) flash("/advances", "error", "Enter a funded amount and a factor rate of at least 1.0.");
  const payback = Math.round(funded * factor * 100) / 100;
  const { error } = await supabase.from("funded_advances").insert({
    org_id: agent.org_id,
    agent_id: agent.id,
    contact_id: str(fd, "contact_id"),
    funder_name: str(fd, "funder_name") || null,
    funded_amount: funded,
    factor_rate: factor,
    payback_amount: payback,
    payment_frequency: str(fd, "payment_frequency") === "weekly" ? "weekly" : "daily",
    payment_amount: num(fd, "payment_amount", 0),
    remaining_balance: payback,
    funded_date: str(fd, "funded_date") || new Date().toISOString().slice(0, 10),
    next_payment_date: str(fd, "next_payment_date") || null,
    notify_merchant_payments: fd.get("notify_merchant_payments") === "on",
  });
  if (error) flash("/advances", "error", error.message);
  revalidatePath("/advances");
  flash("/advances", "ok", "Funded advance added.");
}

export async function recordPayment(fd: FormData) {
  const { supabase, agent } = await requireAgent();
  const advanceId = str(fd, "advance_id");
  const { data: adv } = await supabase.from("funded_advances").select("*").eq("id", advanceId).maybeSingle();
  if (!adv) flash("/advances", "error", "Advance not found");
  const amount = num(fd, "amount", Number(adv!.payment_amount));
  if (!(amount > 0)) flash("/advances", "error", "Enter a payment amount.");

  await supabase.from("advance_payments").insert({ advance_id: adv!.id, org_id: adv!.org_id, agent_id: adv!.agent_id, amount });
  const remaining = Math.max(0, Number(adv!.remaining_balance) - amount);
  const payback = Number(adv!.payback_amount);
  const paidPct = payback > 0 ? (payback - remaining) / payback : 0;
  const patch: Record<string, unknown> = { remaining_balance: remaining };
  if (remaining === 0) patch.status = "paid_off";
  if (adv!.next_payment_date) {
    const next = new Date(`${adv!.next_payment_date}T12:00:00Z`);
    next.setUTCDate(next.getUTCDate() + (adv!.payment_frequency === "weekly" ? 7 : 1));
    if (adv!.payment_frequency === "daily") while ([0, 6].includes(next.getUTCDay())) next.setUTCDate(next.getUTCDate() + 1);
    patch.next_payment_date = next.toISOString().slice(0, 10);
  }

  const db = adminDb();
  const { data: contact } = await db.from("contacts").select("business_name").eq("id", adv!.contact_id).single();
  if (paidPct >= 0.5 && !adv!.milestone_50_at) {
    patch.milestone_50_at = new Date().toISOString();
    patch.renewal_alert_sent_at = new Date().toISOString();
    await db.from("alerts").insert({
      org_id: adv!.org_id,
      agent_id: adv!.agent_id,
      contact_id: adv!.contact_id,
      kind: "renewal",
      message: `${contact?.business_name ?? "A merchant"} is 50% paid in and may be eligible for a renewal.`,
    });
  }
  await supabase.from("funded_advances").update(patch).eq("id", adv!.id);

  // Optional payment confirmation text to the merchant (transactional).
  if (adv!.notify_merchant_payments) {
    const { data: phone } = await db
      .from("contact_phones")
      .select("id, phone_e164")
      .eq("contact_id", adv!.contact_id)
      .order("priority")
      .limit(1)
      .maybeSingle();
    const { data: optOut } = phone
      ? await db.from("opt_outs").select("phone_e164").eq("org_id", adv!.org_id).eq("phone_e164", phone.phone_e164).maybeSingle()
      : { data: null };
    const creds = await getSendblueCreds(agent.id, agent.sendblue_phone_number);
    if (phone && !optOut && creds) {
      const fmt = (n: number) => n.toLocaleString("en-US", { style: "currency", currency: "USD" });
      const body =
        remaining === 0
          ? `Payment received, thank you! Your advance is fully paid off. - ${agent.full_name.split(/\s+/)[0]}`
          : `Payment of ${fmt(amount)} received. Remaining balance: ${fmt(remaining)} (${Math.round(paidPct * 100)}% paid). - ${agent.full_name.split(/\s+/)[0]}`;
      try {
        const r = await sendText(creds, phone.phone_e164 as string, body);
        await db.from("communications").insert({
          org_id: adv!.org_id, agent_id: adv!.agent_id, contact_id: adv!.contact_id, phone_id: phone.id, type: "sms",
          direction: "outbound", body_or_transcript: body, status: r.status, provider_id: r.messageHandle,
        });
      } catch {
        // Payment is recorded either way.
      }
    }
  }
  revalidatePath("/advances");
  flash("/advances", "ok", "Payment recorded.");
}

// ───────────── Alerts ─────────────

export async function markAlertsRead() {
  const { supabase, agent } = await requireAgent();
  await supabase.from("alerts").update({ read_at: new Date().toISOString() }).eq("agent_id", agent.id).is("read_at", null);
  revalidatePath("/", "layout");
}

// ───────────── Admin ─────────────

async function requireAdmin() {
  const s = await requireAgent();
  if (s.agent.role !== "admin") redirect("/contacts");
  return s;
}

export async function updateOrg(fd: FormData) {
  const { org } = await requireAdmin();
  const syncTime = str(fd, "sync_time");
  await adminDb()
    .from("organizations")
    .update({
      name: str(fd, "name") || org.name,
      timezone: str(fd, "timezone") || org.timezone,
      sync_time: /^\d{2}:\d{2}$/.test(syncTime) ? syncTime : org.sync_time,
      sync_weekdays_only: fd.get("sync_weekdays_only") === "on",
      require_consent: fd.get("require_consent") === "on",
      quiet_hours_end: Math.min(12, Math.max(6, num(fd, "quiet_hours_end", 8))),
      quiet_hours_start: Math.min(21, Math.max(17, num(fd, "quiet_hours_start", 20))),
    })
    .eq("id", org.id);
  revalidatePath("/admin");
  flash("/admin", "ok", "Agency settings saved.");
}

export async function createAgentAccount(fd: FormData) {
  const { org } = await requireAdmin();
  const email = str(fd, "email").toLowerCase();
  const password = str(fd, "password");
  const fullName = str(fd, "full_name");
  if (!email || !fullName || password.length < 10) flash("/admin", "error", "Name, email and a 10+ character temporary password are required.");
  const db = adminDb();
  const { data, error } = await db.auth.admin.createUser({ email, password, email_confirm: true, user_metadata: { full_name: fullName } });
  if (error || !data.user) flash("/admin", "error", error?.message ?? "Could not create user");
  const { error: agentErr } = await db.from("agents").insert({
    id: data.user!.id,
    org_id: org.id,
    email,
    full_name: fullName,
    role: str(fd, "role") === "admin" ? "admin" : "agent",
  });
  if (agentErr) flash("/admin", "error", agentErr.message);
  revalidatePath("/admin");
  flash("/admin", "ok", `Created ${fullName}. Share the temporary password with them securely.`);
}

export async function setAgentSplit(fd: FormData) {
  const { org } = await requireAdmin();
  const pct = Number(str(fd, "commission_split_pct").replace("%", ""));
  if (!Number.isFinite(pct) || pct < 0 || pct > 100) flash("/admin", "error", "Split must be between 0 and 100.");
  await adminDb().from("agents").update({ commission_split_pct: pct }).eq("id", str(fd, "agent_id")).eq("org_id", org.id);
  revalidatePath("/admin");
  revalidatePath("/dashboard");
  flash("/admin", "ok", "Commission split saved.");
}

export async function setAgentStatus(fd: FormData) {
  const { org, agent: me } = await requireAdmin();
  const id = str(fd, "agent_id");
  if (id === me.id) flash("/admin", "error", "You can't change your own account here.");
  const action = str(fd, "action");
  const patch = action === "deactivate" ? { active: false } : action === "activate" ? { active: true } : action === "make_admin" ? { role: "admin" } : { role: "agent" };
  await adminDb().from("agents").update(patch).eq("id", id).eq("org_id", org.id);
  revalidatePath("/admin");
  redirect("/admin");
}
