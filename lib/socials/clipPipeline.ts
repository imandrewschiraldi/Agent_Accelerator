/** The AI clipping pipeline's real next step, after a source video has
 * finished uploading — and the one piece of this feature that genuinely
 * can't run yet, not just an unfinished code path:
 *
 * 1. Transcribe the source video (word-level timestamps). This needs a
 *    speech-to-text service — there's no API key for one in this app yet
 *    (Claude itself has no audio-input capability this code can call).
 * 2. Cut the long-form video into short vertical clips and burn in
 *    captions. This needs ffmpeg running somewhere that isn't a Vercel
 *    serverless function — those don't ship ffmpeg and aren't built for
 *    long-running CPU-bound jobs, so this step needs a separate worker
 *    process (a small VPS or a container host) that this app calls out
 *    to, not something that runs inside Next.js itself.
 *
 * Once a transcript exists, lib/socials/compliance.ts's
 * checkMarketingCompliance() and a Claude call modeled on it already
 * cover the "pick highlight-worthy moments + flag risky claims" half of
 * this — that part doesn't need new infrastructure, only a transcript to
 * run against.
 *
 * This function exists so the rest of the app (the upload flow, the Clip
 * model, the Clips page) has a real integration point to call once either
 * piece above is wired up, instead of that work being undiscoverable. */
export async function transcribeSourceVideo(_sourceVideoUrl: string): Promise<never> {
  throw new Error(
    "Transcription isn't set up yet — this needs a speech-to-text API key (e.g. a Whisper-compatible provider) and a place to run video processing outside Vercel's serverless functions.",
  );
}
