import { db } from "@/lib/db";
import { getOutboundSecret } from "@/lib/outbound/secrets";
import { submitClipToOpusClip, OpusClipApiError } from "@/lib/socials/opusClip";

function baseUrl(): string {
  return process.env.NEXTAUTH_URL ?? "http://localhost:3000";
}

/** The AI clipping pipeline's real next step, once a source video has
 * finished uploading — OpusClip's own hosted API now does the two things
 * this app can't run itself (transcription, and ffmpeg-based cutting +
 * captioning outside a Vercel serverless function), so this submits the
 * upload to the agent's own OpusClip account rather than running either
 * step locally. See lib/socials/opusClip.ts for the actual API calls and
 * the webhook/polling ingestion that turns OpusClip's output into real
 * ClipSegment rows.
 *
 * Every agent brings their own OpusClip account — if this one hasn't
 * saved an API key yet, the Clip is left at QUEUED with an honest
 * errorMessage instead of silently never progressing. */
export async function submitClipForProcessing(clipId: string, userId: string): Promise<void> {
  const clip = await db.clip.findUnique({ where: { id: clipId } });
  if (!clip) return;

  const apiKey = await getOutboundSecret("opusclip_api_key", userId);
  if (!apiKey) {
    await db.clip.update({
      where: { id: clip.id },
      data: { errorMessage: "Add your OpusClip API key in AI Clips Studio to start generating clips from this upload." },
    });
    return;
  }

  try {
    const projectId = await submitClipToOpusClip(
      apiKey,
      { title: clip.title, sourceVideoUrl: clip.sourceVideoUrl },
      `${baseUrl()}/api/socials/clips/opus-webhook`,
    );
    await db.clip.update({ where: { id: clip.id }, data: { status: "CLIPPING", opusProjectId: projectId, errorMessage: null } });
  } catch (err) {
    await db.clip.update({
      where: { id: clip.id },
      data: {
        status: "FAILED",
        errorMessage: err instanceof OpusClipApiError ? err.message : "Couldn't submit this video to OpusClip — try again.",
      },
    });
  }
}
