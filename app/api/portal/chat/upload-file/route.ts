import { NextRequest, NextResponse } from "next/server";
import { put } from "@vercel/blob";
import { auth } from "@/lib/auth";
import { CHAT_ATTACHMENT_MAX_BYTES, CHAT_ATTACHMENT_TYPES } from "@/lib/chat";

export const dynamic = "force-dynamic";

/**
 * Uploads one chat attachment (not an image — those go through /upload) to
 * Blob storage. Same not-itself-channel-gated shape as the image route: the
 * message it ends up on is what's actually checked.
 */
export async function POST(req: NextRequest) {
  const session = await auth();
  if (!session)
    return NextResponse.json({ error: "Unauthorized" }, { status: 401 });

  const formData = await req.formData();
  const file = formData.get("file");

  if (!(file instanceof File)) {
    return NextResponse.json({ error: "No file uploaded" }, { status: 400 });
  }
  if (
    !CHAT_ATTACHMENT_TYPES.includes(
      file.type as (typeof CHAT_ATTACHMENT_TYPES)[number],
    )
  ) {
    return NextResponse.json(
      { error: "That file type isn't supported here." },
      { status: 400 },
    );
  }
  if (file.size > CHAT_ATTACHMENT_MAX_BYTES) {
    return NextResponse.json(
      { error: "That file is too large (20MB max)" },
      { status: 400 },
    );
  }

  if (!process.env.BLOB_READ_WRITE_TOKEN) {
    return NextResponse.json(
      {
        error:
          "File storage isn't configured yet — BLOB_READ_WRITE_TOKEN is missing.",
      },
      { status: 500 },
    );
  }

  const blob = await put(
    `chat-attachments/${session.user.id}-${Date.now()}-${file.name}`,
    file,
    { access: "public" },
  );

  return NextResponse.json({
    url: blob.url,
    name: file.name,
    type: file.type,
    size: file.size,
  });
}
