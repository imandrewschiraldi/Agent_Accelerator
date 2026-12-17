import { NextResponse } from "next/server";
import { handleUpload, type HandleUploadBody } from "@vercel/blob/client";
import { requireAnyRole } from "@/lib/apiAuth";
import { CLIP_SOURCE_VIDEO_MAX_BYTES, CLIP_SOURCE_VIDEO_TYPES } from "@/lib/socials/clipConstants";

export const dynamic = "force-dynamic";

/** Same direct-to-Blob pattern as Training's own video upload
 * (app/api/admin/training/video/route.ts) — a source video can easily
 * exceed what a Vercel serverless function's own body limit allows. */
export async function POST(request: Request) {
  const guard = await requireAnyRole();
  if ("error" in guard) return guard.error;

  if (!process.env.BLOB_READ_WRITE_TOKEN) {
    return NextResponse.json({ error: "File storage isn't configured yet — BLOB_READ_WRITE_TOKEN is missing." }, { status: 500 });
  }

  const body = (await request.json()) as HandleUploadBody;

  try {
    const jsonResponse = await handleUpload({
      body,
      request,
      onBeforeGenerateToken: async () => ({
        allowedContentTypes: [...CLIP_SOURCE_VIDEO_TYPES],
        maximumSizeInBytes: CLIP_SOURCE_VIDEO_MAX_BYTES,
        addRandomSuffix: true,
        validUntil: Date.now() + 6 * 60 * 60 * 1000,
      }),
    });
    return NextResponse.json(jsonResponse);
  } catch (err) {
    return NextResponse.json({ error: err instanceof Error ? err.message : "Upload failed." }, { status: 400 });
  }
}
