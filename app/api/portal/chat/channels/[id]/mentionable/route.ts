import { NextRequest, NextResponse } from "next/server";
import { auth } from "@/lib/auth";
import { channelMentionCandidates, openChannelFor } from "@/lib/chatAccess";

export const dynamic = "force-dynamic";

type Params = { params: Promise<{ id: string }> };

/** Who the @mention picker may offer in this channel. */
export async function GET(req: NextRequest, { params }: Params) {
  const session = await auth();
  if (!session)
    return NextResponse.json({ error: "Unauthorized" }, { status: 401 });

  const { id } = await params;
  const channel = await openChannelFor(id, session.user.id, session.user.role);
  if (!channel)
    return NextResponse.json({ error: "Not found" }, { status: 404 });

  const users = await channelMentionCandidates(channel);
  return NextResponse.json({ users });
}
