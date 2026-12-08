import "server-only";
import { adminDb } from "@/lib/supabase/admin";
import { renderTemplate, writeOutbound, type ChatLine } from "@/lib/ai";
import { getSendblueCreds, sendText } from "@/lib/sendblue";
import { businessDayAt, campaignHours, inSendWindow, localParts, nextCampaignWindow, nextSendWindow, tzForState, zonedTime } from "@/lib/time";
import { loadOptOuts, pickPhone } from "@/lib/campaigns";
import type { Agent, Campaign, CampaignStep, Contact, ContactPhone, Organization } from "@/lib/types";

interface QueueItem {
  id: string;
  agent_id: string;
  contact_id: string;
  phone_id: string | null;
  enrollment_id: string | null;
  step_id: string | null;
  scheduled_for: string;
  variant: number | null;
}

export async function recentHistory(contactId: string, limit = 20): Promise<ChatLine[]> {
  const { data } = await adminDb()
    .from("communications")
    .select("direction, body_or_transcript, type, created_at")
    .eq("contact_id", contactId)
    .order("created_at", { ascending: false })
    .limit(limit);
  return (data ?? [])
    .reverse()
    .filter((c) => c.body_or_transcript)
    .map((c) => ({
      from: c.direction === "outbound" ? ("us" as const) : ("them" as const),
      text: c.type === "call" ? `[phone call] ${c.body_or_transcript}` : (c.body_or_transcript as string),
    }));
}

async function sentToday(agentId: string, tz: string): Promise<number> {
  const p = localParts(new Date(), tz);
  const midnight = zonedTime(p.year, p.month, p.day, 0, 0, tz);
  const { count } = await adminDb()
    .from("communications")
    .select("id", { count: "exact", head: true })
    .eq("agent_id", agentId)
    .eq("type", "sms")
    .eq("direction", "outbound")
    .gte("created_at", midnight.toISOString());
  return count ?? 0;
}

async function setItem(id: string, patch: Record<string, unknown>) {
  await adminDb().from("outbound_queue").update({ ...patch, updated_at: new Date().toISOString() }).eq("id", id);
}

/** Sends due queue items. Called every minute by the cron tick. */
export async function processQueue(maxItems = 15, deadlineMs = 240_000) {
  const db = adminDb();
  const started = Date.now();
  const { data: due } = await db
    .from("outbound_queue")
    .select("id, agent_id, contact_id, phone_id, enrollment_id, step_id, scheduled_for, variant")
    .eq("status", "pending")
    .lte("scheduled_for", new Date().toISOString())
    .order("scheduled_for")
    .limit(maxItems)
    .returns<QueueItem[]>();

  let sent = 0;
  // One item per agent per tick keeps each line paced by its interval.
  const perAgent = new Set<string>();
  for (const item of due ?? []) {
    if (Date.now() - started > deadlineMs) break;
    if (perAgent.has(item.agent_id)) continue;

    // Claim it so an overlapping tick can't send it twice.
    const { data: claimed } = await db
      .from("outbound_queue")
      .update({ status: "sending", updated_at: new Date().toISOString() })
      .eq("id", item.id)
      .eq("status", "pending")
      .select("id");
    if (!claimed?.length) continue;
    perAgent.add(item.agent_id);

    try {
      if (await sendOne(item)) sent++;
    } catch (err) {
      await setItem(item.id, { status: "failed", error: (err as Error).message });
    }
  }
  return { sent };
}

async function sendOne(item: QueueItem): Promise<boolean> {
  const db = adminDb();
  const [{ data: contact }, { data: agent }] = await Promise.all([
    db.from("contacts").select("*").eq("id", item.contact_id).single<Contact>(),
    db.from("agents").select("*").eq("id", item.agent_id).single<Agent>(),
  ]);
  if (!contact || !agent) return void (await setItem(item.id, { status: "cancelled", error: "Contact or agent missing" })), false;
  const { data: org } = await db.from("organizations").select("*").eq("id", agent.org_id).single<Organization>();
  if (!org) return false;

  if (!agent.active) return void (await setItem(item.id, { status: "cancelled", error: "Agent inactive" })), false;
  if (["replied", "opted_out"].includes(contact.texting_status) || contact.sentiment_tag === "booked") {
    return void (await setItem(item.id, { status: "cancelled", error: `Contact ${contact.texting_status}` })), false;
  }

  const { data: enrollment } = item.enrollment_id
    ? await db.from("campaign_enrollments").select("*").eq("id", item.enrollment_id).single()
    : { data: null };
  if (enrollment && enrollment.status !== "active") {
    return void (await setItem(item.id, { status: "cancelled", error: "Sequence stopped" })), false;
  }

  const { data: phones } = await db.from("contact_phones").select("*").eq("contact_id", contact.id).returns<ContactPhone[]>();
  const optedOut = await loadOptOuts(org.id, (phones ?? []).map((p) => p.phone_e164));
  let phone = (phones ?? []).find((p) => p.id === item.phone_id) ?? null;
  if (!phone || phone.status !== "active" || optedOut.has(phone.phone_e164)) {
    phone = pickPhone(phones ?? [], phone?.priority ?? 1, optedOut);
  }
  if (!phone) return void (await setItem(item.id, { status: "skipped", error: "No usable number" })), false;

  const { data: campaign } = enrollment
    ? await db.from("campaigns").select("*").eq("id", enrollment.campaign_id).single<Campaign>()
    : { data: null };
  const now = new Date();
  if (campaign && !campaign.is_active) {
    // Paused: hold the text until the campaign is started again.
    await setItem(item.id, { status: "pending", scheduled_for: new Date(now.getTime() + 30 * 60_000).toISOString(), error: "Campaign paused" });
    return false;
  }
  if (campaign?.starts_at && new Date(campaign.starts_at) > now) {
    await setItem(item.id, { status: "pending", scheduled_for: campaign.starts_at });
    return false;
  }

  // Sending hours and days in the contact's own time zone, never outside the legal window.
  const tz = tzForState(contact.state, org.timezone);
  if (campaign) {
    const hours = campaignHours(campaign.send_start_hour, campaign.send_end_hour, org.quiet_hours_start, org.quiet_hours_end);
    const next = nextCampaignWindow(now, tz, hours, campaign.send_days);
    if (next.getTime() > now.getTime()) {
      await setItem(item.id, { status: "pending", scheduled_for: next.toISOString() });
      return false;
    }
  } else if (!inSendWindow(now, tz, org.quiet_hours_start, org.quiet_hours_end)) {
    const next = nextSendWindow(now, tz, org.quiet_hours_start, org.quiet_hours_end);
    await setItem(item.id, { status: "pending", scheduled_for: next.toISOString() });
    return false;
  }

  if ((await sentToday(agent.id, org.timezone)) >= agent.daily_send_cap) {
    const tomorrow = businessDayAt(new Date(Date.now() + 86_400_000), 0, org.sync_time, org.timezone);
    await setItem(item.id, { status: "pending", scheduled_for: tomorrow.toISOString(), error: "Daily cap reached" });
    return false;
  }

  const creds = await getSendblueCreds(agent.id, agent.sendblue_phone_number);
  if (!creds) {
    await setItem(item.id, { status: "pending", scheduled_for: new Date(Date.now() + 60 * 60_000).toISOString(), error: "Sendblue credentials missing" });
    return false;
  }

  const { data: step } = item.step_id
    ? await db.from("campaign_steps").select("*").eq("id", item.step_id).single<CampaignStep>()
    : { data: null };
  const history = await recentHistory(contact.id);
  // A/B test: each lead gets one version at random (0 = the main text).
  const versions = step ? [step.message_template, ...(step.variants ?? []).filter((v) => v.trim())] : [];
  const variant = versions.length > 1 ? (item.variant ?? Math.floor(Math.random() * versions.length)) : versions.length ? 0 : null;
  const template = variant !== null ? versions[Math.min(variant, versions.length - 1)] : null;

  let body: string;
  let aiGenerated = false;
  if (!step || step.use_ai) {
    const draft = await writeOutbound({
      agent,
      orgName: org.name,
      contact,
      stepInstructions: template ?? "Short, friendly first touch about business funding options.",
      history,
    });
    if (draft.skip || !draft.message.trim()) {
      await setItem(item.id, { status: "skipped", variant, error: draft.skip_reason || "AI skipped" });
      await db.from("contacts").update({ texting_status: "skipped", skip_reason: draft.skip_reason }).eq("id", contact.id);
      return false;
    }
    body = draft.message.trim();
    aiGenerated = true;
  } else {
    body = renderTemplate(template ?? step.message_template, contact, agent, org.name);
  }

  const result = await sendText(creds, phone.phone_e164, body);
  const { data: comm } = await db
    .from("communications")
    .insert({
      org_id: org.id,
      agent_id: agent.id,
      contact_id: contact.id,
      phone_id: phone.id,
      type: "sms",
      direction: "outbound",
      body_or_transcript: body,
      status: result.status,
      provider_id: result.messageHandle,
      ai_generated: aiGenerated,
    })
    .select("id")
    .single();
  await setItem(item.id, { status: "sent", body, variant, communication_id: comm?.id ?? null, error: null });
  await db
    .from("contacts")
    .update({ is_texted: true, texting_status: "texted", last_outbound_at: new Date().toISOString(), skip_reason: null })
    .eq("id", contact.id)
    .in("texting_status", ["untexted", "queued", "texted"]);

  // Queue the next step of the sequence.
  if (enrollment && step) {
    const { data: next } = await db
      .from("campaign_steps")
      .select("*")
      .eq("campaign_id", step.campaign_id)
      .gt("step_order", step.step_order)
      .order("step_order")
      .limit(1)
      .maybeSingle<CampaignStep>();
    if (!next) {
      await db.from("campaign_enrollments").update({ status: "completed", current_step: step.step_order }).eq("id", enrollment.id);
    } else {
      const nextPhone = pickPhone(phones ?? [], next.phone_priority, optedOut);
      const enrolledAt = new Date(enrollment.enrolled_at as string);
      await db.from("campaign_enrollments").update({ current_step: step.step_order }).eq("id", enrollment.id);
      if (nextPhone) {
        await db.from("outbound_queue").insert({
          org_id: org.id,
          agent_id: agent.id,
          contact_id: contact.id,
          phone_id: nextPhone.id,
          enrollment_id: enrollment.id,
          step_id: next.id,
          // Keep the same spacing between contacts that step 1 had.
          scheduled_for: new Date(
            businessDayAt(enrolledAt, next.day_offset, org.sync_time, org.timezone).getTime() +
              Math.max(0, new Date(item.scheduled_for).getTime() - businessDayAt(new Date(item.scheduled_for), 0, org.sync_time, org.timezone).getTime()) % 86_400_000,
          ).toISOString(),
        });
      }
    }
  }
  return true;
}
