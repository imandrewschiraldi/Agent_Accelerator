import { NextResponse } from "next/server";
import { db } from "@/lib/db";
import { getOutboundSecret } from "@/lib/outbound/secrets";
import { ingestOpusClipProject } from "@/lib/socials/opusClip";

export const dynamic = "force-dynamic";

/** OpusClip's own `conclusionActions` completion callback. Its payload
 * shape isn't documented, and the signing secret OpusClip's docs describe
 * (a separate org "secret key", distinct from the bearer API key this app
 * stores) isn't something this integration has a way to verify against
 * yet — so this route treats the webhook body as an untrusted trigger
 * only, never as data: it reads just enough to find which Clip the
 * callback is about, then re-fetches that project's results itself
 * through an authenticated call with the agent's own stored key (the
 * actual source of truth). A forged call can at worst cause one extra
 * authenticated read against a project id that has to already match a
 * real row in this app's own database. The polling cron is the real
 * safety net if a delivery never arrives at all. */
export async function POST(request: Request) {
  const body = (await request.json().catch(() => null)) as Record<string, unknown> | null;
  const projectId =
    (typeof body?.projectId === "string" && body.projectId) ||
    (typeof body?.project_id === "string" && body.project_id) ||
    (typeof (body?.data as Record<string, unknown> | undefined)?.projectId === "string" && (body!.data as Record<string, unknown>).projectId) ||
    null;

  if (!projectId || typeof projectId !== "string") {
    return NextResponse.json({ error: "No recognizable project id in this callback." }, { status: 400 });
  }

  const clip = await db.clip.findFirst({ where: { opusProjectId: projectId } });
  if (!clip || clip.status === "COMPLETED") {
    // Unknown project, or already ingested (duplicate delivery) — nothing
    // to do, but still 200 so OpusClip doesn't keep retrying.
    return NextResponse.json({ ok: true });
  }

  const apiKey = await getOutboundSecret("opusclip_api_key", clip.userId);
  if (!apiKey) {
    return NextResponse.json({ ok: true });
  }

  const result = await ingestOpusClipProject(clip.id, apiKey);
  return NextResponse.json({ ok: true, result });
}
