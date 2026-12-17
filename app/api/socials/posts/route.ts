import { NextResponse } from "next/server";
import { requireAnyRole } from "@/lib/apiAuth";
import { createSocialPost, listSocialPosts, type CreateSocialPostInput } from "@/lib/socials/posts";

export const dynamic = "force-dynamic";

export async function GET() {
  const guard = await requireAnyRole();
  if ("error" in guard) return guard.error;
  const posts = await listSocialPosts(guard.session.user.id);
  return NextResponse.json({ posts });
}

export async function POST(request: Request) {
  const guard = await requireAnyRole();
  if ("error" in guard) return guard.error;

  const body = (await request.json().catch(() => null)) as Partial<CreateSocialPostInput> | null;
  if (!body || !body.content?.trim() || !Array.isArray(body.accountIds) || body.accountIds.length === 0) {
    return NextResponse.json({ error: "A post needs content and at least one target account." }, { status: 400 });
  }

  try {
    const post = await createSocialPost({
      userId: guard.session.user.id,
      content: body.content,
      mediaUrls: body.mediaUrls ?? [],
      accountIds: body.accountIds,
      clipSegmentId: body.clipSegmentId ?? null,
      scheduledAt: body.scheduledAt ?? null,
      requiresManagerApproval: body.requiresManagerApproval ?? false,
      utmCampaignTag: body.utmCampaignTag ?? null,
    });
    return NextResponse.json({ post });
  } catch (err) {
    const message = err instanceof Error ? err.message : "Couldn't create this post.";
    return NextResponse.json({ error: message }, { status: 400 });
  }
}
