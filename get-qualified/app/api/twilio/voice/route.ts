import { adminDb } from "@/lib/supabase/admin";
import { getTwilioSecrets, twiml, validTwilioSignature } from "@/lib/twilio";
import { toE164 } from "@/lib/phone";

// Voice URL of each agent's TwiML App: https://<app>/api/twilio/voice
// Twilio calls this when the browser dialer connects. It dials the contact
// with the agent's Sendblue number as caller ID and records both sides.
function xml(body: string, status = 200) {
  return new Response(body, { status, headers: { "content-type": "text/xml" } });
}

export async function POST(request: Request) {
  const form = await request.formData();
  const params: Record<string, string> = {};
  form.forEach((v, k) => (params[k] = String(v)));

  // From is "client:<identity>" = agent id.
  const agentId = (params.From ?? "").replace(/^client:/, "");
  const db = adminDb();
  const { data: agent } = await db
    .from("agents")
    .select("id, org_id, sendblue_phone_number, active, ai_call_summaries")
    .eq("id", agentId)
    .maybeSingle();
  const { authToken } = agent ? await getTwilioSecrets(agent.id) : { authToken: null };
  const url = `${process.env.APP_URL}/api/twilio/voice`;
  if (!agent || !agent.active || !authToken || !validTwilioSignature(authToken, request.headers.get("x-twilio-signature"), url, params)) {
    return xml("<Response><Reject/></Response>", 403);
  }

  const vr = twiml();
  const to = toE164(params.To);
  const contactId = params.contactId;
  const callerId = toE164(agent.sendblue_phone_number);
  if (!to || !contactId || !callerId) {
    vr.say("This call could not be placed.");
    return xml(vr.toString());
  }

  // The contact must belong to this agent, and the number must not be opted out.
  const { data: phone } = await db
    .from("contact_phones")
    .select("id, contact_id")
    .eq("contact_id", contactId)
    .eq("agent_id", agent.id)
    .eq("phone_e164", to)
    .maybeSingle();
  const { data: optOut } = await db.from("opt_outs").select("phone_e164").eq("org_id", agent.org_id).eq("phone_e164", to).maybeSingle();
  if (!phone || optOut) {
    vr.say(optOut ? "This number has opted out and cannot be called." : "This number is not on the contact.");
    return xml(vr.toString());
  }

  const { data: comm } = await db
    .from("communications")
    .insert({
      org_id: agent.org_id,
      agent_id: agent.id,
      contact_id: contactId,
      phone_id: phone.id,
      type: "call",
      direction: "outbound",
      status: "initiated",
      provider_id: params.CallSid ?? null,
    })
    .select("id")
    .single();

  const statusUrl = `${process.env.APP_URL}/api/twilio/status?comm=${comm?.id ?? ""}&agent=${agent.id}`;
  // Live transcription for the AI call summary. On this (browser) leg, the
  // inbound track is the agent's voice and the outbound track is the lead's.
  if (agent.ai_call_summaries && comm?.id) {
    vr.start().transcription({
      statusCallbackUrl: `${process.env.APP_URL}/api/twilio/transcription?comm=${comm.id}&agent=${agent.id}`,
      track: "both_tracks",
      inboundTrackLabel: "Agent",
      outboundTrackLabel: "Lead",
      partialResults: false,
    });
  }
  const dial = vr.dial({
    callerId,
    record: "record-from-answer-dual",
    recordingStatusCallback: `${statusUrl}&kind=recording`,
    action: `${statusUrl}&kind=dial`,
  });
  dial.number({ statusCallback: `${statusUrl}&kind=leg`, statusCallbackEvent: ["answered", "completed"] }, to);
  return xml(vr.toString());
}
