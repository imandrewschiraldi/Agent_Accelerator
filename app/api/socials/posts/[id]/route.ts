import { NextResponse } from "next/server";
import { requireAnyRole } from "@/lib/apiAuth";
import { deleteSocialPost, updateSocialPost } from "@/lib/socials/posts";

export const dynamic = "force-dynamic";

export async function PATCH(request: Request, { params }: { params: Promise<{ id: string }> }) {
  const guard = await requireAnyRole();
  if ("error" in guard) return guard.error;
  const { id } = await params;
  const patch = await request.json().catch(() => ({}));

  try {
    const post = await updateSocialPost(guard.session.user.id, id, patch);
    return NextResponse.json({ post });
  } catch (err) {
    const message = err instanceof Error ? err.message : "Couldn't update this post.";
    return NextResponse.json({ error: message }, { status: 400 });
  }
}

export async function DELETE(_request: Request, { params }: { params: Promise<{ id: string }> }) {
  const guard = await requireAnyRole();
  if ("error" in guard) return guard.error;
  const { id } = await params;

  try {
    await deleteSocialPost(guard.session.user.id, id);
    return NextResponse.json({ ok: true });
  } catch (err) {
    const message = err instanceof Error ? err.message : "Couldn't delete this post.";
    return NextResponse.json({ error: message }, { status: 400 });
  }
}
