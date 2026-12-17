import { NextResponse } from "next/server";
import { requireAdminOrManager } from "@/lib/apiAuth";
import { approveSocialPost } from "@/lib/socials/posts";

export const dynamic = "force-dynamic";

export async function POST(_request: Request, { params }: { params: Promise<{ id: string }> }) {
  const guard = await requireAdminOrManager();
  if ("error" in guard) return guard.error;
  const { id } = await params;

  try {
    const post = await approveSocialPost(guard.session.user.id, id);
    return NextResponse.json({ post });
  } catch (err) {
    const message = err instanceof Error ? err.message : "Couldn't approve this post.";
    return NextResponse.json({ error: message }, { status: 400 });
  }
}
