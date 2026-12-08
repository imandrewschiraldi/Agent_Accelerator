import "server-only";
import { adminDb } from "@/lib/supabase/admin";
import { toE164 } from "@/lib/phone";
import { classifyReply, writeReply, type Classification, type OfferedSlot } from "@/lib/ai";
import { summarizeCommunication } from "@/lib/calls";
import { getSendblueCreds, sendText } from "@/lib/sendblue";
import { haltContact } from "@/lib/campaigns";
import { recentHistory } from "@/lib/queue";
import { ensureDeal, touchDeal } from "@/lib/deals";
import { advanceDeal, applyFacts, createCallbackTask, describeChanges } from "@/lib/automation";
import { analyzeDocument, saveTextedFiles } from "@/lib/statements";
import { bookSlot, openSlots } from "@/lib/calendar";
import { tzForState } from "@/lib/time";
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
  media_url?: string | string[] | null;
  /** Sendblue's own opt-out flag for this number. */
  opted_out?: boolean;
  [key: string]: unknown;
}

async function alert(orgId: string, agentId: string, contactId: string | null, kind: string, message: string) {
  await adminDb().from("alerts").insert({ org_id: orgId, agent_id: agentId, contact_id: contactId, kind, message });
}

/** Outbound delivery updates from Sendblue. */
export async function handleStatusCallback(p: SendbluePayload) {
  if (!p.message_handle) return;
  const { data: comm } = await adminDb()
    .from("communications")
    .update({ status: p.status ?? null, error: p.error_message ?? null })
    .eq("provider_id", p.message_handle)
    .select("org_id, contact_id, phone_id, contact_phones(phone_e164)")
    .maybeSingle();
  // Sendblue says this number has opted out: block it here too.
  if (p.opted_out === true && comm) {
    const phone = (comm.contact_phones as { phone_e164?: string } | { phone_e164?: string }[] | null);
    const e164 = Array.isArray(phone) ? phone[0]?.phone_e164 : phone?.phone_e164;
    if (e164) await optOutNumber(comm.org_id as string, e164, comm.contact_id as string, "Opted out (reported by Sendblue)");
  }
}

/**
 * Last check before the AI answers: this inbound text is still the newest
 * one (a later text gets its own, better-informed reply), nobody has texted
 * the lead since it arrived, and the number isn't opted out. Stops double
 * replies when a lead sends several texts in a row.
 */
async function stillMyTurn(contactId: string, inboundId: string, orgId: string, phone: string): Promise<boolean> {
  const db = adminDb();
  const { data: mine } = await db.from("communications").select("created_at").eq("id", inboundId).single();
  if (!mine) return false;
  const [{ data: newerIn }, { data: outSince }, { data: optOut }] = await Promise.all([
    db.from("communications").select("id").eq("contact_id", contactId).eq("direction", "inbound").gt("created_at", mine.created_at).limit(1),
    db.from("communications").select("id").eq("contact_id", contactId).eq("direction", "outbound").eq("type", "sms").gt("created_at", mine.created_at).limit(1),
    db.from("opt_outs").select("phone_e164").eq("org_id", orgId).eq("phone_e164", phone).maybeSingle(),
  ]);
  return !newerIn?.length && !outSince?.length && !optOut;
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
  const mediaUrls = (Array.isArray(p.media_url) ? p.media_url : p.media_url ? [p.media_url] : []).filter(
    (u): u is string => typeof u === "string" && u.startsWith("https://"),
  );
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
  const { data: inbound, error: dupErr } = await db.from("communications").insert({
    org_id: org.id,
    agent_id: agent.id,
    contact_id: contact.id,
    phone_id: match.id,
    type: "sms",
    direction: "inbound",
    body_or_transcript: text || (mediaUrls.length ? `[sent ${mediaUrls.length} file${mediaUrls.length > 1 ? "s" : ""}]` : ""),
    media_urls: mediaUrls.length ? mediaUrls : null,
    status: "RECEIVED",
    provider_id: p.message_handle ?? null,
  }).select("id").single();
  if (dupErr?.code === "23505" || !inbound) return;

  // Sendblue already treats this number as opted out: record it and stop.
  if (p.opted_out === true) {
    await optOutNumber(org.id, from, contact.id, "Opted out (reported by Sendblue)");
    return;
  }

  // Number waterfall lock: any reply stops all automated sequence texts.
  await haltContact(contact.id, "replied");
  await db.from("contact_phones").update({ status: "replied" }).eq("id", match.id).eq("status", "active");
  await db
    .from("contacts")
    .update({ texting_status: "replied", last_inbound_at: new Date().toISOString(), updated_at: new Date().toISOString() })
    .eq("id", contact.id)
    .neq("texting_status", "opted_out");

  // Files the lead texted (statements, apps) go to the document vault and get read.
  if (mediaUrls.length) {
    const docIds = await saveTextedFiles(mediaUrls, { orgId: org.id, agentId: agent.id, contactId: contact.id });
    if (docIds.length) {
      await alert(org.id, agent.id, contact.id, "files", `${contact.business_name || from} texted ${docIds.length} file${docIds.length > 1 ? "s" : ""}. They're in the document vault.`);
      for (const id of docIds) await analyzeDocument(id).catch(() => undefined);
      await touchDeal(contact.id);
    }
    if (!text) return; // Nothing to classify or answer.
  }

  const leadTz = tzForState(contact.state, org.timezone);
  const history = await recentHistory(contact.id);
  let label: Classification | null = null;
  try {
    label = await classifyReply(history, { agentId: agent.id, orgId: org.id }, leadTz);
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
    if (["interested", "booked"].includes(label.sentiment) || label.agreed_to_send_statements) await ensureDeal(contact.id, "contacted");
    // Fill empty fields, move the deal up, add any callback the lead asked for.
    const filled = await applyFacts(contact.id, label.facts, agent);
    const moved = label.agreed_to_send_statements && (await advanceDeal(contact.id, "statements_requested", agent)) ? "statements_requested" : null;
    const callback = await createCallbackTask(contact.id, label.callback, leadTz, agent);
    const note = describeChanges({ filled, moved, callback, timeZone: leadTz });
    if (callback && note) await alert(org.id, agent.id, contact.id, "ai_update", `${contact.business_name || from}: ${note}`);
    await touchDeal(contact.id);
  }
  if (label?.needs_human) {
    await db.from("contacts").update({ ai_paused: true }).eq("id", contact.id);
    await alert(org.id, agent.id, contact.id, "needs_human", `${contact.business_name || from}: ${label.reason}`);
    return;
  }

  if (!agent.ai_auto_reply_enabled || contact.ai_paused) return;
  // The campaign that texted them can turn AI replies off.
  const { data: lastEnrollment } = await db
    .from("campaign_enrollments")
    .select("campaigns(ai_replies)")
    .eq("contact_id", contact.id)
    .order("enrolled_at", { ascending: false })
    .limit(1)
    .maybeSingle();
  const enrolledIn = lastEnrollment?.campaigns as { ai_replies?: boolean } | { ai_replies?: boolean }[] | null | undefined;
  if ((Array.isArray(enrolledIn) ? enrolledIn[0] : enrolledIn)?.ai_replies === false) return;

  // When the agent lets the AI book calls, it offers real open times instead of the link.
  let slots: OfferedSlot[] = [];
  if (agent.ai_books_calls && agent.google_calendar_id && contact.sentiment_tag !== "booked") {
    try {
      slots = await openSlots(agent, org.timezone, leadTz);
    } catch (err) {
      await alert(org.id, agent.id, contact.id, "calendar_error", `Couldn't read your calendar, so the AI sent your booking link instead: ${(err as Error).message}`);
    }
  }
  const allowed = slots.length ? ["positive", "interested", "neutral", "booked"] : ["positive", "interested", "neutral"];
  if (!label || !allowed.includes(label.sentiment)) return;

  const creds = await getSendblueCreds(agent.id, agent.sendblue_phone_number);
  if (!creds) return;
  try {
    const draft = await writeReply({ agent, orgName: org.name, contact, history, billing: { agentId: agent.id, orgId: org.id }, slots });
    // Another text arrived, someone replied, or they opted out while we were writing.
    if (!(await stillMyTurn(contact.id, inbound.id as string, org.id, from))) return;
    const chosen = draft.book_slot_id ? slots.find((x) => x.id === draft.book_slot_id) : undefined;
    if (draft.book_slot_id && !chosen) {
      draft.hand_off = true;
      draft.hand_off_reason = "The AI tried to book a time that wasn't offered.";
    }
    let booking: { eventId: string; end: Date } | null = null;
    if (chosen && !draft.hand_off) {
      try {
        booking = await bookSlot(agent, new Date(chosen.id), {
          title: `Funding call: ${contact.business_name || contact.owner_name || from}`,
          description: `${contact.owner_name} · ${from}\nBooked by the AI texting assistant in Get Qualified.\n${label.summary}`,
        });
      } catch (err) {
        draft.hand_off = true;
        draft.hand_off_reason = `Lead picked ${chosen.label}, but booking failed: ${(err as Error).message}`;
      }
    }
    if (draft.hand_off || !draft.reply.trim()) {
      await db.from("contacts").update({ ai_paused: true }).eq("id", contact.id);
      await alert(org.id, agent.id, contact.id, "needs_human", `${contact.business_name || from}: ${draft.hand_off_reason}`);
      return;
    }
    // Checked again unless a call was just booked (that confirmation must go out).
    if (!booking && !(await stillMyTurn(contact.id, inbound.id as string, org.id, from))) return;
    const r = await sendText(creds, from, draft.reply.trim());
    await db.from("communications").insert({
      org_id: org.id, agent_id: agent.id, contact_id: contact.id, phone_id: match.id, type: "sms",
      direction: "outbound", body_or_transcript: draft.reply.trim(), status: r.status, provider_id: r.messageHandle,
      ai_generated: true,
    });
    await db.from("contacts").update({ last_outbound_at: new Date().toISOString() }).eq("id", contact.id);
    if (chosen && booking) await recordBooking({ org, agent, contact, from, slot: chosen, booking });
  } catch (err) {
    await alert(org.id, agent.id, contact.id, "ai_error", `Auto-reply failed: ${(err as Error).message}`);
  }
}

/** After the AI books a call: calendar entry, Booked tag, stop the drip, deal, task and alert. */
async function recordBooking(o: {
  org: Organization;
  agent: Agent;
  contact: Contact;
  from: string;
  slot: OfferedSlot;
  booking: { eventId: string; end: Date };
}) {
  const db = adminDb();
  const start = new Date(o.slot.id);
  const who = o.contact.business_name || o.contact.owner_name || o.from;
  await db.from("calendar_events").insert({
    org_id: o.org.id, agent_id: o.agent.id, contact_id: o.contact.id, title: `Funding call: ${who}`,
    starts_at: start.toISOString(), ends_at: o.booking.end.toISOString(), notes: "Booked by AI", google_event_id: o.booking.eventId,
  });
  await db.from("contacts").update({ sentiment_tag: "booked", ai_paused: true }).eq("id", o.contact.id);
  await haltContact(o.contact.id, "booked");
  const dealId = await ensureDeal(o.contact.id, "contacted");
  await db.from("tasks").insert({
    org_id: o.org.id, agent_id: o.agent.id, contact_id: o.contact.id, deal_id: dealId,
    title: `Booked call with ${o.contact.owner_name || who} (AI)`, due_at: start.toISOString(),
  });
  await alert(o.org.id, o.agent.id, o.contact.id, "booked", `AI booked a call with ${who} for ${o.slot.label}. AI replies are paused on this lead.`);
}

/** Sendblue call_log webhook: saves calls placed from the Sendblue dashboard. */
export async function handleCallLog(p: SendbluePayload) {
  const callee = toE164((p.to_number ?? p.number ?? p.from_number) as string | undefined);
  if (!callee) return;
  const match = await resolveContact(callee, toE164((p.sendblue_number ?? p.from_number) as string | undefined));
  if (!match) return;
  const transcript = typeof p.transcript === "string" ? p.transcript : null;
  const disposition = typeof p.disposition === "string" ? p.disposition : typeof p.status === "string" ? p.status : null;
  const { data: saved } = await adminDb().from("communications").upsert(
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
  ).select("id").single();
  // Sendblue sends its own transcript; summarize it like a browser call.
  if (saved && transcript) await summarizeCommunication(saved.id as string);
}
