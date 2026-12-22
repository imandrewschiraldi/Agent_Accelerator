import { z } from "zod";
import { zodOutputFormat } from "@anthropic-ai/sdk/helpers/zod";
import { getAnthropicClient } from "@/lib/outbound/ai/client";
import { checkMarketingCompliance } from "@/lib/socials/compliance";
import { db } from "@/lib/db";
import { getOutboundSecret } from "@/lib/outbound/secrets";

const OPUS_API_BASE = "https://api.opus.pro";

/** Every agent brings their own OpusClip account (billed to them, not the
 * agency) — the API key is stored per-agent via OutboundSecret
 * ("opusclip_api_key", see lib/outbound/secrets.ts), never a shared
 * platform-wide credential. Callers here always pass that agent's own key
 * in explicitly, rather than this module reading a single env var. */

type OpusCreateProjectResponse = Record<string, unknown>;

/** OpusClip's own API reference doesn't document the create-project
 * response's shape at all (confirmed empty on their docs site as of this
 * writing) — this checks every field name their other examples use for an
 * id, rather than betting on one guess. */
function extractProjectId(body: OpusCreateProjectResponse): string | null {
  const direct = body.id ?? body.projectId ?? body.project_id;
  if (typeof direct === "string") return direct;
  const nested = (body.data ?? body.project) as Record<string, unknown> | undefined;
  const nestedId = nested?.id ?? nested?.projectId;
  return typeof nestedId === "string" ? nestedId : null;
}

export class OpusClipApiError extends Error {}

/** Submits an already-uploaded (publicly reachable) source video to
 * OpusClip for AI clipping. Portrait 15–60s clips, OpusClip's default
 * "ClipBasic" curation model — matches the lengths/aspect ratio this app's
 * own Clips page always advertised. `webhookUrl` is OpusClip's documented
 * `conclusionActions` completion callback; app/api/socials/clips/opus-
 * webhook/route.ts is the receiving end, with a polling cron as a fallback
 * in case that delivery never arrives. */
export async function submitClipToOpusClip(
  apiKey: string,
  clip: { title: string; sourceVideoUrl: string },
  webhookUrl: string,
): Promise<string> {
  const res = await fetch(`${OPUS_API_BASE}/api/clip-projects`, {
    method: "POST",
    headers: { "content-type": "application/json", authorization: `Bearer ${apiKey}` },
    body: JSON.stringify({
      videoUrl: clip.sourceVideoUrl,
      uploadedVideoAttr: { title: clip.title },
      curationPref: { model: "ClipBasic", clipDurations: [[15, 60]] },
      renderPref: { layoutAspectRatio: "portrait" },
      conclusionActions: [{ type: "WEBHOOK", url: webhookUrl, notifyFailure: true }],
    }),
  });
  if (!res.ok) {
    throw new OpusClipApiError(`OpusClip rejected the clip project (HTTP ${res.status}): ${(await res.text().catch(() => "")).slice(0, 300)}`);
  }
  const body = (await res.json().catch(() => ({}))) as OpusCreateProjectResponse;
  const projectId = extractProjectId(body);
  if (!projectId) {
    throw new OpusClipApiError("OpusClip accepted the project but the response didn't contain a recognizable project id.");
  }
  return projectId;
}

export type OpusExportableClip = {
  title?: string;
  description?: string;
  text?: string;
  uriForExport?: string;
  timeRanges?: [number, number][];
  durationMs?: number;
};

/** OpusClip's own `uriForExport`/`timeRanges` are documented, in seconds on
 * one page and shown as milliseconds in that same page's own example — the
 * durationMs on every sample response is consistent only with
 * milliseconds, so that's what this reads them as. */
export async function fetchOpusClipResults(apiKey: string, projectId: string): Promise<OpusExportableClip[]> {
  const res = await fetch(`${OPUS_API_BASE}/api/exportable-clips?q=findByProjectId&projectId=${encodeURIComponent(projectId)}`, {
    headers: { authorization: `Bearer ${apiKey}` },
  });
  if (!res.ok) {
    throw new OpusClipApiError(`OpusClip clip lookup failed (HTTP ${res.status}): ${(await res.text().catch(() => "")).slice(0, 300)}`);
  }
  const body = await res.json().catch(() => null);
  if (Array.isArray(body)) return body;
  if (body && Array.isArray((body as { data?: unknown }).data)) return (body as { data: OpusExportableClip[] }).data;
  return [];
}

const ClipPolishSchema = z.object({
  hookScore: z.number().int().min(1).max(100).describe("How likely this clip's first few seconds are to hook a viewer, 1-100."),
  suggestedCaption: z.string().describe("A short, ready-to-post social caption for this specific clip."),
});

/** OpusClip's own API exposes no virality/hook score (its dashboard UI
 * shows one, but it isn't part of the API response) — this fills that gap
 * with the same Claude-based scoring ClipSegment.hookScore's own doc
 * comment always called for, run against OpusClip's clip title/description
 * text as the closest available stand-in for a transcript excerpt. */
async function polishOpusClip(text: string): Promise<{ hookScore: number | null; suggestedCaption: string | null }> {
  try {
    const response = await getAnthropicClient().messages.parse({
      model: "claude-sonnet-5-5",
      max_tokens: 400,
      system:
        "You score short-form video clips for a licensed life insurance, final-expense, and annuity agent's personal-brand social content. Score how likely the clip's opening seconds are to hook a scrolling viewer (1-100), and write one ready-to-post caption (punchy, informal, at most 2 hashtags).",
      messages: [{ role: "user", content: text || "No description available for this clip." }],
      output_config: { format: zodOutputFormat(ClipPolishSchema) },
    });
    return response.parsed_output ?? { hookScore: null, suggestedCaption: null };
  } catch {
    return { hookScore: null, suggestedCaption: null };
  }
}

/** Called once OpusClip's results are ready for a project — from the
 * webhook route (the normal path) or the polling-cron fallback. Idempotent
 * against re-delivery: skips any OpusClip clip whose videoUrl already has
 * a matching ClipSegment on this Clip. */
export async function ingestOpusClipProject(clipId: string, apiKey: string): Promise<"ingested" | "not_ready" | "failed"> {
  const clip = await db.clip.findUnique({ where: { id: clipId } });
  if (!clip?.opusProjectId) return "failed";

  let opusClips: OpusExportableClip[];
  try {
    opusClips = await fetchOpusClipResults(apiKey, clip.opusProjectId);
  } catch (err) {
    await db.clip.update({
      where: { id: clip.id },
      data: { status: "FAILED", errorMessage: err instanceof Error ? err.message : "OpusClip lookup failed." },
    });
    return "failed";
  }

  if (opusClips.length === 0) return "not_ready";

  const existing = await db.clipSegment.findMany({ where: { clipId: clip.id }, select: { videoUrl: true } });
  const existingUrls = new Set(existing.map((s) => s.videoUrl));

  for (const oc of opusClips) {
    if (!oc.uriForExport || existingUrls.has(oc.uriForExport)) continue;

    const [startMs, endMs] = oc.timeRanges?.[0] ?? [0, oc.durationMs ?? 0];
    const sourceText = [oc.title, oc.description, oc.text].filter(Boolean).join(" — ");
    const polish = await polishOpusClip(sourceText);
    const suggestedCaption = polish.suggestedCaption ?? oc.title ?? clip.title;
    const compliance = await checkMarketingCompliance(suggestedCaption);

    await db.clipSegment.create({
      data: {
        clipId: clip.id,
        title: oc.title ?? clip.title,
        videoUrl: oc.uriForExport,
        startSeconds: startMs / 1000,
        endSeconds: endMs / 1000,
        hookScore: polish.hookScore,
        transcriptSegment: sourceText || null,
        suggestedCaption,
        complianceStatus: compliance.status,
        complianceNotes: compliance.notes || null,
      },
    });
  }

  await db.clip.update({ where: { id: clip.id }, data: { status: "COMPLETED" } });
  return "ingested";
}

/** Fallback safety net for the webhook above — OpusClip's own webhook
 * delivery isn't guaranteed, so the daily cron (see
 * app/api/cron/socials-opus-poll/route.ts) re-checks every Clip still
 * waiting on a project, same "poll in case the push never arrives"
 * pattern as this app's other async integrations. */
export async function pollPendingOpusClipProjects(): Promise<{ checked: number; ingested: number }> {
  const pending = await db.clip.findMany({
    where: { status: "CLIPPING", opusProjectId: { not: null } },
  });

  let ingested = 0;
  for (const clip of pending) {
    const apiKey = await getOutboundSecret("opusclip_api_key", clip.userId);
    if (!apiKey) continue;
    try {
      const result = await ingestOpusClipProject(clip.id, apiKey);
      if (result === "ingested") ingested += 1;
    } catch (err) {
      console.error(`OpusClip poll failed for clip ${clip.id}`, err);
    }
  }
  return { checked: pending.length, ingested };
}
