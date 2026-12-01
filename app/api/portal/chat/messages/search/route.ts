import { NextRequest, NextResponse } from "next/server";
import { auth } from "@/lib/auth";
import { db } from "@/lib/db";
import { openChannelFor } from "@/lib/chatAccess";
import { MESSAGE_SELECT, shapeMessages } from "@/lib/chatMessages";

export const dynamic = "force-dynamic";

const SEARCH_RESULTS_MAX = 30;

/**
 * In-channel message search. Returns full message content inline (not a
 * "jump to it in scrollback" position) — ChatRoom only ever loads the most
 * recent CHAT_PAGE_SIZE messages, with no older-message pagination to jump
 * into, so a result has to be self-contained to be useful.
 */
export async function GET(req: NextRequest) {
  const session = await auth();
  if (!session)
    return NextResponse.json({ error: "Unauthorized" }, { status: 401 });

  const channel = await openChannelFor(
    req.nextUrl.searchParams.get("channelId"),
    session.user.id,
    session.user.role,
  );
  if (!channel)
    return NextResponse.json({ error: "Not found" }, { status: 404 });

  const q = (req.nextUrl.searchParams.get("q") ?? "").trim();
  if (!q) return NextResponse.json({ messages: [] });

  const rows = await db.chatMessage.findMany({
    where: {
      channelId: channel.id,
      deletedAt: null,
      body: { contains: q, mode: "insensitive" },
    },
    orderBy: { createdAt: "desc" },
    take: SEARCH_RESULTS_MAX,
    select: MESSAGE_SELECT,
  });

  return NextResponse.json({
    messages: shapeMessages(rows, session.user.id),
  });
}
