import "server-only";
import { adminDb } from "@/lib/supabase/admin";
import { toE164 } from "@/lib/phone";
import { classifyReply, writeReply, type Classification } from "@/lib/ai";
import { getSendblueCreds, sendText } from "@/lib/sendblue";
import { haltContact } from "@/lib/campaigns";
import { recentHistory } from "@/lib/queue";
import { ensureDeal, touchDeal } from "@/lib/deals";
import type { Agent, Contact, Organization } from "@/lib/types";

// Clear opt-out wording is handled without waiting on the AI.
const STOP_WORDS =
  /^\s*(stop|stopall|stop all|unsubscribe|cancel|end|quit|optout|opt out|opt-out|revoke|remove)\s*[.!]*\s*$/i;
const STOP_PHRASES =
  /\b(stop (texting|messaging|contacting)|don'?t (text|contact|message)|do not (text|contact|message)|remove me|take me off|unsubscribe|wrong number|lose my number|leave me alone)\b/i;

export function isClearOptOut(text: string) {
  return STOP_WORDS.test(text) || STOP_PHRASES.test(text);
}

export interface SendbluePayload {
  content?: string;
  from_number?: string;
  to_number?: string;
  number?: string;
  sendblue_number?: string;
  is_outbound?: boolean;
  message_handle?: string;
  status?: string;
  error_message?: string | null;
  type?: string;
  [key: string]: unknown;
}

async function alert(orgId: string, agentId: string, contactId: string | null, kind: string, message: string) {
  await adminDb().from("alerts").insert({ org_id: orgId, agent_id: agentId, contact_id: contactId, kind, message });
}

/** Outbound delivery updates from Sendblue. */
export async function handleStatusCallback(p: SendbluePayload) {
  if (!p.message_handle) return;
  await adminDb()
    .from("communications")
    .update({ status: p.status ?? null, error: p.error_message ?? null })
    .eq("provider_id", p.message_handle);
}

/** Finds which agent's contact an inbound number belongs to. */
async function resolveContact(from: string, line: string | null) {
  const db = adminDb();
  const { data: matches } = await db
    .from("contact_phones")
    .select("id, contact_id, agent_id, org_id, contacts!inner(last_outbound_at), agents!inner(sendblue_phone_number)")
    .eq("phone_e164", from);
  if (!matches?.length) return null;
  type Row = (typeof matches)[number] & {
    contacts: { last_outbound_at: string | null };
    agents: { sendblue_phone_number: string | null };
  };
  const rows = matches as unknown as Row[];
  const onLine = line ? rows.filter((r) => toE164(r.agents.sendblue_phone_number) === line) : [];
  const pool = onLine.length ? onLine : rows;
  pool.sort((a, b) => (b.contacts.last_outbound_at ?? "").localeCompare(a.contacts.last_outbound_at ?? ""));
  return pool[0];
}

export async function optOutNumber(orgId: string, phone: string, contactId: string, reason: string) {
  const db = adminDb();
  await db.from("opt_outs").upsert({ org_id: orgId, phone_e164: phone, reason }, { onConflict: "org_id,phone_e164" });
  await db.from("contact_phones").update({ status: "opted_out" }).eq("org_id", orgId).eq("phone_e164", phone);
  await haltContact(contactId, "opted_out");
}

/** Inbound text from a prospect. Runs after the webhook has answered 200. */
export async function handleInbound(p: SendbluePayload) {
  const db = adminDb();
  const from = toE164(p.from_number);
  const text = String(p.content ?? "").trim();
  if (!from) return;
  const line = toE164(p.to_number ?? p.sendblue_number ?? null);

  const match = await resolveContact(from, line);
  if (!match) return; // Not one of ours.

  const { data: contact } = await db.from("contacts").select("*").eq("id", match.contact_id).single<Contact>();
  const { data: agent } = await db.from("agents").select("*").eq("id", match.agent_id).single<Agent>();
  if (!contact || !agent) return;
  const { data: org } = await db.from("organizations").select("*").eq("id", agent.org_id).single<Organization>();
  if (!org) return;

  // Idempotent: the same message_handle may be delivered more than once.
  const { error: dupErr } = await db.from("communications").insert({
    org_id: org.id,
    agent_id: agent.id,
    contact_id: contact.id,
    phone_id: match.id,
    type: "sms",
    direction: "inbound",
    body_or_transcript: text,
    status: "RECEIVED",
    provider_id: p.message_handle ?? null,
  });
  if (dupErr?.code === "23505") return;

  // Number waterfall lock: any reply stops all automated sequence texts.
  await haltContact(contact.id, "replied");
  await db.from("contact_phones").update({ status: "replied" }).eq("id", match.id).eq("status", "active");
  await db
    .from("contacts")
    .update({ texting_status: "replied", last_inbound_at: new Date().toISOString(), updated_at: new Date().toISOString() })
    .eq("id", contact.id)
    .neq("texting_status", "opted_out");

  const history = await recentHistory(contact.id);
  let label: Classification | null = null;
  try {
    label = await classifyReply(history, { agentId: agent.id, orgId: org.id });
  } catch (err) {
    await alert(org.id, agent.id, contact.id, "ai_error", `Couldn't classify a reply: ${(err as Error).message}`);
  }

  const optOut = isClearOptOut(text) || label?.opt_out === true;
  if (optOut || label?.sentiment === "negative") {
    await optOutNumber(org.id, from, contact.id, optOut ? `Reply: "${text.slice(0, 120)}"` : "Negative reply");
    await db.from("contacts").update({ texting_status: "opted_out", sentiment_tag: "negative" }).eq("id", contact.id);
    if (optOut) {
      // One confirmation text is allowed right after an opt-out request.
      const creds = await getSendblueCreds(agent.id, agent.sendblue_phone_number);
      if (creds) {
        const body = `You're unsubscribed and won't get more texts from ${agent.full_name.split(/\s+/)[0]} at ${org.name}.`;
        try {
          const r = await sendText(creds, from, body);
          await db.from("communications").insert({
            org_id: org.id, agent_id: agent.id, contact_id: contact.id, phone_id: match.id, type: "sms",
            direction: "outbound", body_or_transcript: body, status: r.status, provider_id: r.messageHandle,
          });
        } catch {
          // The opt-out itself is already recorded.
        }
      }
    }
    return;
  }

  if (label) {
    await db
      .from("contacts")
      .update({ ai_summary: label.summary, ...(contact.sentiment_tag !== "booked" ? { sentiment_tag: label.sentiment } : {}) })
      .eq("id", contact.id);
    // Interested leads land on the Home pipeline automatically.
    if (["interested", "booked"].includes(label.sentiment)) await ensureDeal(contact.id, "contacted");
    await touchDeal(contact.id);
  }
  if (label?.needs_human) {
    await db.from("contacts").update({ ai_paused: true }).eq("id", contact.id);
    await alert(org.id, agent.id, contact.id, "needs_human", `${contact.business_name || from}: ${label.reason}`);
    return;
  }

  if (!agent.ai_auto_reply_enabled || contact.ai_paused) return;
  if (!label || !["positive", "interested", "neutral"].includes(label.sentiment)) return;

  const creds = await getSendblueCreds(agent.id, agent.sendblue_phone_number);
  if (!creds) return;
  try {
    const draft = await writeReply({ agent, orgName: org.name, contact, history, billing: { agentId: agent.id, orgId: org.id } });
    if (draft.hand_off || !draft.reply.trim()) {
      await db.from("contacts").update({ ai_paused: true }).eq("id", contact.id);
      await alert(org.id, agent.id, contact.id, "needs_human", `${contact.business_name || from}: ${draft.hand_off_reason}`);
      return;
    }
    const r = await sendText(creds, from, draft.reply.trim());
    await db.from("communications").insert({
      org_id: org.id, agent_id: agent.id, contact_id: contact.id, phone_id: match.id, type: "sms",
      direction: "outbound", body_or_transcript: draft.reply.trim(), status: r.status, provider_id: r.messageHandle,
      ai_generated: true,
    });
    await db.from("contacts").update({ last_outbound_at: new Date().toISOString() }).eq("id", contact.id);
  } catch (err) {
    await alert(org.id, agent.id, contact.id, "ai_error", `Auto-reply failed: ${(err as Error).message}`);
  }
}

/** Sendblue call_log webhook: saves calls placed from the Sendblue dashboard. */
export async function handleCallLog(p: SendbluePayload) {
  const callee = toE164((p.to_number ?? p.number ?? p.from_number) as string | undefined);
  if (!callee) return;
  const match = await resolveContact(callee, toE164((p.sendblue_number ?? p.from_number) as string | undefined));
  if (!match) return;
  const transcript = typeof p.transcript === "string" ? p.transcript : null;
  const disposition = typeof p.disposition === "string" ? p.disposition : typeof p.status === "string" ? p.status : null;
  await adminDb().from("communications").upsert(
    {
      org_id: match.org_id,
      agent_id: match.agent_id,
      contact_id: match.contact_id,
      phone_id: match.id,
      type: "call",
      direction: p.is_outbound === false ? "inbound" : "outbound",
      body_or_transcript: transcript,
      duration_sec: typeof p.duration === "number" ? p.duration : null,
      status: disposition,
      provider_id: typeof p.call_id === "string" ? `sb-call-${p.call_id}` : null,
    },
    { onConflict: "provider_id" },
  );
}
