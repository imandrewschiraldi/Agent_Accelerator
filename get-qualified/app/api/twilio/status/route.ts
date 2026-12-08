import { adminDb } from "@/lib/supabase/admin";
import { getTwilioSecrets, validTwilioSignature } from "@/lib/twilio";

// Call status / recording callbacks from Twilio; updates the call in the timeline.
export async function POST(request: Request) {
  const url = new URL(request.url);
  const commId = url.searchParams.get("comm");
  const agentId = url.searchParams.get("agent");
  const kind = url.searchParams.get("kind");
  const form = await request.formData();
  const params: Record<string, string> = {};
  form.forEach((v, k) => (params[k] = String(v)));

  if (!commId || !agentId) return new Response("<Response/>", { headers: { "content-type": "text/xml" } });
  const { authToken } = await getTwilioSecrets(agentId);
  const fullUrl = `${process.env.APP_URL}${url.pathname}${url.search}`;
  if (!authToken || !validTwilioSignature(authToken, request.headers.get("x-twilio-signature"), fullUrl, params)) {
    return new Response("forbidden", { status: 403 });
  }

  const patch: Record<string, unknown> = {};
  if (kind === "recording" && params.RecordingUrl) patch.recording_url = `${params.RecordingUrl}.mp3`;
  if (params.DialCallStatus) patch.status = params.DialCallStatus;
  else if (params.CallStatus) patch.status = params.CallStatus;
  const duration = params.DialCallDuration ?? params.CallDuration;
  if (duration) patch.duration_sec = Number(duration);
  if (Object.keys(patch).length) {
    await adminDb().from("communications").update(patch).eq("id", commId).eq("agent_id", agentId);
  }
  // The <Dial action> expects TwiML back; an empty response ends the call.
  return new Response("<Response/>", { headers: { "content-type": "text/xml" } });
}
