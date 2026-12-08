import { after } from "next/server";
import { adminDb } from "@/lib/supabase/admin";
import { getTwilioSecrets, validTwilioSignature } from "@/lib/twilio";
import { summarizeCommunication } from "@/lib/calls";

export const maxDuration = 120;

// Twilio real-time transcription callbacks (<Start><Transcription> in the voice route).
// Final pieces are stored as they arrive; when transcription stops, the call is summarized.
export async function POST(request: Request) {
  const url = new URL(request.url);
  const commId = url.searchParams.get("comm");
  const agentId = url.searchParams.get("agent");
  const form = await request.formData();
  const params: Record<string, string> = {};
  form.forEach((v, k) => (params[k] = String(v)));
  if (!commId || !agentId) return new Response(null, { status: 204 });

  const { authToken } = await getTwilioSecrets(agentId);
  const fullUrl = `${process.env.APP_URL}${url.pathname}${url.search}`;
  if (!authToken || !validTwilioSignature(authToken, request.headers.get("x-twilio-signature"), fullUrl, params)) {
    return new Response("forbidden", { status: 403 });
  }
  const db = adminDb();
  // The call must belong to the agent in the URL.
  const { data: comm } = await db.from("communications").select("id").eq("id", commId).eq("agent_id", agentId).maybeSingle();
  if (!comm) return new Response(null, { status: 204 });

  const event = params.TranscriptionEvent;
  if (event === "transcription-content" && params.Final !== "false") {
    let text = "";
    try {
      text = String((JSON.parse(params.TranscriptionData ?? "{}") as { transcript?: string }).transcript ?? "").trim();
    } catch {
      text = "";
    }
    if (text) {
      const speaker = params.Track === "inbound_track" ? "Agent" : "Lead";
      await db
        .from("call_transcript_lines")
        .upsert(
          { communication_id: commId, seq: Number(params.SequenceId ?? 0) || 0, speaker, text: text.slice(0, 4000) },
          { onConflict: "communication_id,seq,speaker", ignoreDuplicates: true },
        );
    }
  }
  if (event === "transcription-stopped") {
    // Late pieces can trail the stop event by a moment.
    after(async () => {
      await new Promise((r) => setTimeout(r, 4000));
      await summarizeCommunication(commId);
    });
  }
  return new Response(null, { status: 204 });
}
