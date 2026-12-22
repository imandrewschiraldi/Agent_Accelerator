import { NextResponse } from "next/server";
import type { SocialPlatform } from "@prisma/client";
import { requireAnyRole } from "@/lib/apiAuth";
import { generateCaption } from "@/lib/socials/captions";

export const dynamic = "force-dynamic";

const KNOWN_PLATFORMS: SocialPlatform[] = ["INSTAGRAM", "THREADS", "LINKEDIN", "X", "TIKTOK"];

export async function POST(request: Request) {
  const guard = await requireAnyRole();
  if ("error" in guard) return guard.error;

  const body = (await request.json().catch(() => null)) as { platform?: string; topic?: string; tone?: string } | null;
  if (!body?.topic?.trim()) {
    return NextResponse.json({ error: "Give it a topic or a few notes to write from." }, { status: 400 });
  }
  const platform = KNOWN_PLATFORMS.find((p) => p === body.platform);
  if (!platform) {
    return NextResponse.json({ error: "Unknown platform." }, { status: 400 });
  }

  try {
    const caption = await generateCaption({ platform, topic: body.topic, tone: body.tone, userId: guard.session.user.id });
    return NextResponse.json({ caption });
  } catch {
    return NextResponse.json({ error: "Couldn't generate a caption right now — try again." }, { status: 500 });
  }
}
