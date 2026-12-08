import "server-only";
import { adminDb } from "@/lib/supabase/admin";
import { businessDayAt } from "@/lib/time";
import type { Agent, CampaignStep, ContactPhone, Organization } from "@/lib/types";

/** Picks the number for a step: the requested priority if usable, else the next usable one. */
export function pickPhone(phones: ContactPhone[], priority: number, optedOut: Set<string>): ContactPhone | null {
  const usable = phones
    .filter((p) => p.status === "active" && !optedOut.has(p.phone_e164))
    .sort((a, b) => a.priority - b.priority);
  return usable.find((p) => p.priority === priority) ?? usable.find((p) => p.priority > priority) ?? usable[0] ?? null;
}

export async function loadOptOuts(orgId: string, phones: string[]): Promise<Set<string>> {
  if (phones.length === 0) return new Set();
  const { data } = await adminDb().from("opt_outs").select("phone_e164").eq("org_id", orgId).in("phone_e164", phones);
  return new Set((data ?? []).map((r) => r.phone_e164 as string));
}

async function latestScheduled(agentId: string): Promise<number> {
  const { data } = await adminDb()
    .from("outbound_queue")
    .select("scheduled_for")
    .eq("agent_id", agentId)
    .eq("status", "pending")
    .order("scheduled_for", { ascending: false })
    .limit(1)
    .maybeSingle();
  return data ? new Date(data.scheduled_for as string).getTime() : 0;
}

function jitter(agent: Agent) {
  const min = Math.max(5, agent.send_interval_min_sec);
  const max = Math.max(min, agent.send_interval_max_sec);
  return (min + Math.random() * (max - min)) * 1000;
}

/**
 * Enrolls contacts into the agent's morning campaign and queues step 1,
 * staggered send_interval seconds apart after anything already queued.
 */
export async function enrollContacts(agent: Agent, org: Organization, contactIds: string[]) {
  const db = adminDb();
  if (contactIds.length === 0) return { queued: 0, note: null as string | null };

  const { data: campaign } = await db
    .from("campaigns")
    .select("id, starts_at")
    .eq("agent_id", agent.id)
    .eq("is_morning_default", true)
    .eq("is_active", true)
    .maybeSingle();
  if (!campaign) {
    return { queued: 0, note: "Contacts saved, but no texts queued: set an active morning campaign on the Campaigns tab." };
  }
  const { data: steps } = await db
    .from("campaign_steps")
    .select("*")
    .eq("campaign_id", campaign.id)
    .order("step_order")
    .returns<CampaignStep[]>();
  const first = steps?.[0];
  if (!first) return { queued: 0, note: "Your morning campaign has no steps yet." };

  const { data: phones } = await db
    .from("contact_phones")
    .select("*")
    .in("contact_id", contactIds)
    .returns<(ContactPhone & { contact_id: string })[]>();
  const optedOut = await loadOptOuts(org.id, (phones ?? []).map((p) => p.phone_e164));

  const now = Date.now();
  const stepStart = businessDayAt(new Date(), first.day_offset, org.sync_time, org.timezone).getTime();
  const startsAt = campaign.starts_at ? new Date(campaign.starts_at as string).getTime() : 0;
  let cursor = Math.max(now, first.day_offset === 0 ? now : stepStart, startsAt, await latestScheduled(agent.id));

  let queued = 0;
  for (const contactId of contactIds) {
    const phone = pickPhone((phones ?? []).filter((p) => p.contact_id === contactId), first.phone_priority, optedOut);
    if (!phone) {
      await db.from("contacts").update({ texting_status: "skipped", skip_reason: "All numbers opted out" }).eq("id", contactId);
      continue;
    }
    const { data: enrollment, error } = await db
      .from("campaign_enrollments")
      .insert({ org_id: org.id, agent_id: agent.id, campaign_id: campaign.id, contact_id: contactId })
      .select("id")
      .single();
    if (error || !enrollment) continue; // already enrolled

    cursor += queued === 0 ? 0 : jitter(agent);
    await db.from("outbound_queue").insert({
      org_id: org.id,
      agent_id: agent.id,
      contact_id: contactId,
      phone_id: phone.id,
      enrollment_id: enrollment.id,
      step_id: first.id,
      scheduled_for: new Date(cursor).toISOString(),
    });
    await db.from("contacts").update({ texting_status: "queued" }).eq("id", contactId);
    queued++;
  }
  return { queued, note: null as string | null };
}

/** Stops every automated text to a contact (reply, opt-out, booking). */
export async function haltContact(contactId: string, reason: string) {
  const db = adminDb();
  await db
    .from("outbound_queue")
    .update({ status: "cancelled", error: reason, updated_at: new Date().toISOString() })
    .eq("contact_id", contactId)
    .eq("status", "pending");
  await db
    .from("campaign_enrollments")
    .update({ status: "stopped", stop_reason: reason })
    .eq("contact_id", contactId)
    .eq("status", "active");
}

/** Queues every consented, un-texted contact of an agent (the 10:30 blast). */
export async function queueUntexted(agent: Agent, org: Organization) {
  const ids: string[] = [];
  for (let from = 0; ; from += 1000) {
    const { data } = await adminDb()
      .from("contacts")
      .select("id")
      .eq("agent_id", agent.id)
      .eq("texting_status", "untexted")
      .order("created_at")
      .range(from, from + 999);
    ids.push(...(data ?? []).map((r) => r.id as string));
    if (!data || data.length < 1000) break;
  }
  return enrollContacts(agent, org, ids);
}
