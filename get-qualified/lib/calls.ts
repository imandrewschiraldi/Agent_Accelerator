import "server-only";
import { adminDb } from "@/lib/supabase/admin";
import { summarizeCall } from "@/lib/ai";
import { advanceDeal, alert, applyFacts, createCallbackTask, describeChanges } from "@/lib/automation";
import { ensureDeal, touchDeal } from "@/lib/deals";
import { tzForState } from "@/lib/time";
import type { Agent } from "@/lib/types";

// Turns a finished call's transcript into a summary on the timeline, and
// applies the same automations as texts (fields, stage, callback task).

/** Joins live-transcription lines into "Agent: … / Lead: …" text. */
async function transcriptFromLines(commId: string): Promise<string> {
  const { data } = await adminDb()
    .from("call_transcript_lines")
    .select("seq, speaker, text, created_at")
    .eq("communication_id", commId)
    .order("created_at")
    .order("seq")
    .limit(5000);
  return (data ?? []).map((l) => `${l.speaker}: ${l.text}`).join("\n");
}

export async function summarizeCommunication(commId: string) {
  const db = adminDb();
  const { data: comm } = await db
    .from("communications")
    .select("id, org_id, agent_id, contact_id, type, body_or_transcript, ai_summary")
    .eq("id", commId)
    .single();
  if (!comm || comm.type !== "call" || comm.ai_summary) return;
  const { data: agent } = await db
    .from("agents")
    .select("id, org_id, ai_call_summaries, ai_fill_fields, ai_move_stages, ai_create_tasks")
    .eq("id", comm.agent_id)
    .single<Pick<Agent, "id" | "org_id" | "ai_call_summaries" | "ai_fill_fields" | "ai_move_stages" | "ai_create_tasks">>();
  if (!agent?.ai_call_summaries) return;

  const fromLines = await transcriptFromLines(comm.id as string);
  const transcript = fromLines || ((comm.body_or_transcript as string | null) ?? "");
  if (transcript.trim().split(/\s+/).length < 8) return; // voicemail / no answer
  const { data: contact } = await db.from("contacts").select("business_name, state").eq("id", comm.contact_id).single();
  const { data: org } = await db.from("organizations").select("timezone").eq("id", comm.org_id).single();
  const tz = tzForState(contact?.state as string | null, (org?.timezone as string) ?? "America/New_York");

  try {
    const s = await summarizeCall(transcript, { agentId: agent.id, orgId: agent.org_id }, tz);
    const summary = [s.summary, ...s.next_steps.map((n) => `• ${n}`)].join("\n");
    await db
      .from("communications")
      .update({ ai_summary: summary, ...(fromLines ? { body_or_transcript: fromLines } : {}) })
      .eq("id", comm.id);
    const contactId = comm.contact_id as string;
    if (s.agreed_to_send_statements) await ensureDeal(contactId, "contacted");
    const filled = await applyFacts(contactId, s.facts, agent);
    const moved = s.agreed_to_send_statements && (await advanceDeal(contactId, "statements_requested", agent)) ? "statements_requested" : null;
    const callback = await createCallbackTask(contactId, s.callback, tz, agent);
    const note = describeChanges({ filled, moved, callback, timeZone: tz });
    await alert(agent.org_id, agent.id, contactId, "call_summary", `Call with ${contact?.business_name || "lead"} summarized.${note ? ` ${note}` : ""}`);
    await touchDeal(contactId);
  } catch (err) {
    await alert(agent.org_id, agent.id, comm.contact_id as string, "ai_error", `Couldn't summarize a call: ${(err as Error).message}`);
  }
}
