import { agentOrNull } from "@/lib/session";
import { getTwilioSecrets } from "@/lib/twilio";

/** Streams a call recording (Twilio media URLs need the account's credentials). */
export async function GET(_req: Request, ctx: { params: Promise<{ commId: string }> }) {
  const s = await agentOrNull();
  if (!s) return new Response("unauthorized", { status: 401 });
  const { commId } = await ctx.params;
  const { data: comm } = await s.supabase.from("communications").select("recording_url, agent_id").eq("id", commId).maybeSingle();
  if (!comm?.recording_url) return new Response("not found", { status: 404 });
  const { data: owner } = await s.supabase.from("agents").select("twilio_account_sid").eq("id", comm.agent_id).single();
  const { authToken } = await getTwilioSecrets(comm.agent_id as string);
  const res = await fetch(comm.recording_url as string, {
    headers: owner?.twilio_account_sid && authToken
      ? { authorization: `Basic ${Buffer.from(`${owner.twilio_account_sid}:${authToken}`).toString("base64")}` }
      : {},
  });
  if (!res.ok || !res.body) return new Response("recording unavailable", { status: 502 });
  return new Response(res.body, { headers: { "content-type": "audio/mpeg", "cache-control": "private, max-age=3600" } });
}
