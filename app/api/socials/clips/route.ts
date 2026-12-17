import { NextResponse } from "next/server";
import { requireAnyRole } from "@/lib/apiAuth";
import { createClip, listClips } from "@/lib/socials/clips";

export const dynamic = "force-dynamic";

export async function GET() {
  const guard = await requireAnyRole();
  if ("error" in guard) return guard.error;
  const clips = await listClips(guard.session.user.id);
  return NextResponse.json({ clips });
}

export async function POST(request: Request) {
  const guard = await requireAnyRole();
  if ("error" in guard) return guard.error;
  const body = (await request.json().catch(() => null)) as { title?: string; sourceVideoUrl?: string } | null;
  if (!body?.title?.trim() || !body.sourceVideoUrl) {
    return NextResponse.json({ error: "Missing title or source video." }, { status: 400 });
  }
  const clip = await createClip(guard.session.user.id, body.title, body.sourceVideoUrl);
  return NextResponse.json({ clip });
}
