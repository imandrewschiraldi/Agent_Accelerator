import { NextRequest, NextResponse } from "next/server";
import { auth } from "@/lib/auth";
import { db } from "@/lib/db";
import {
  CHAT_PAGE_SIZE,
  ADMIN_MARK_URL,
  BOT_MARK_URL,
  normaliseMessage,
} from "@/lib/chat";
import { openChannelFor, channelRecipientIds } from "@/lib/chatAccess";
import { sendPushToUser } from "@/lib/push";
import { syncGroupMePollBridge } from "@/lib/groupmePoll";
import { pingChannel } from "@/lib/chatRealtime";

export const dynamic = "force-dynamic";

/** Everything the client renders for one message. */
const MESSAGE_SELECT = {
  id: true,
  authorId: true,
  authorName: true,
  body: true,
  imageUrl: true,
  createdAt: true,
  editedAt: true,
  pinnedAt: true,
  externalAvatarUrl: true,
  externalId: true,
  reactions: { select: { emoji: true, userId: true } },
  // Live-joined rather than denormalised like authorName — an avatar should
  // follow an agent's current photo everywhere, including their old
  // messages, not freeze at send time the way the name intentionally does.
  author: { select: { profileImageUrl: true, role: true } },
} as const;

type Row = {
  authorId: string | null;
  authorName: string;
  externalAvatarUrl: string | null;
  externalId: string | null;
  reactions: { emoji: string; userId: string }[];
  author: { profileImageUrl: string | null; role: string } | null;
} & Record<string, unknown>;

/**
 * Collapse per-person reaction rows into one entry per emoji, and flatten
 * the joined author's avatar onto the message itself.
 *
 * The client needs the count and whether *you* are in it — a bare tally can
 * give the first but never the second.
 *
 * Admin-authored messages and system posts (Sales Bot, authorId null) are
 * re-labelled/re-pictured here rather than at send time, so the override
 * also applies to messages sent before this existed.
 */
function shape(rows: Row[], me: string) {
  return rows.map(
    ({
      reactions,
      author,
      authorId,
      authorName,
      externalAvatarUrl,
      externalId,
      ...rest
    }) => {
      const byEmoji = new Map<
        string,
        { emoji: string; count: number; mine: boolean }
      >();
      for (const r of reactions) {
        const entry = byEmoji.get(r.emoji) ?? {
          emoji: r.emoji,
          count: 0,
          mine: false,
        };
        entry.count += 1;
        entry.mine ||= r.userId === me;
        byEmoji.set(r.emoji, entry);
      }
      // "Test Agent" is a leftover demo account's denormalised name from
      // messages sent before it was cleaned up — relabelled the same way an
      // admin's own name is, rather than shown as if a real agent sent it.
      const isAdmin = author?.role === "ADMIN" || authorName === "Test Agent";
      // A bridged post (GroupMe) is authorId-null too, but it's a real
      // person, not the in-app Sales Bot — externalId is only ever set on
      // a bridged row, so it's what tells the two apart. A bridged post
      // with no avatar of its own (the GroupMe member never set a photo)
      // gets null here, same as any other photo-less sender — the client
      // already falls back to initials for that, which is what GroupMe's
      // own UI shows them as too. The Sales Bot mark is reserved for an
      // actual in-app system post (externalId null).
      const isBridged = externalId !== null;
      const isSystem = authorId === null && !isBridged;
      return {
        ...rest,
        authorId,
        authorName: isAdmin ? "Admin" : authorName,
        authorProfileImageUrl: isAdmin
          ? ADMIN_MARK_URL
          : externalAvatarUrl
            ? externalAvatarUrl
            : isSystem
              ? BOT_MARK_URL
              : (author?.profileImageUrl ?? null),
        reactions: [...byEmoji.values()],
      };
    },
  );
}

/**
 * Messages in a channel.
 *
 * Three modes:
 *  - `pinned=1`: the pinned list, newest pin first.
 *  - no `after`: the opening page, newest CHAT_PAGE_SIZE, oldest-first.
 *  - `after=<iso>`: only what has arrived since — on a quiet channel that is
 *    an index scan returning nothing, which is what makes polling cheap.
 *
 * The incremental pass also returns `touched`: ids of older messages whose
 * reactions or pin state changed. A reaction does not move `createdAt`, so
 * without this an emoji added to yesterday's message would never appear.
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

  // A POLL-mode GroupMe bridge has no bot callback to push new messages
  // in — this channel's own normal poll cadence (every open tab already
  // calls this route every few seconds) is what drives the sync instead,
  // throttled inside syncGroupMePollBridge so it doesn't actually hit
  // GroupMe on every single call.
  const bridge = await db.chatGroupMeBridge.findUnique({
    where: { channelId: channel.id },
  });
  if (bridge?.mode === "POLL") {
    await syncGroupMePollBridge(bridge);
  }

  if (req.nextUrl.searchParams.get("pinned")) {
    const pins = await db.chatMessage.findMany({
      where: {
        channelId: channel.id,
        deletedAt: null,
        pinnedAt: { not: null },
      },
      orderBy: { pinnedAt: "desc" },
      take: 50,
      select: MESSAGE_SELECT,
    });
    return NextResponse.json({
      messages: shape(pins as unknown as Row[], session.user.id),
    });
  }

  const after = req.nextUrl.searchParams.get("after");
  const afterDate = after ? new Date(after) : null;
  const incremental = Boolean(afterDate && !Number.isNaN(afterDate.getTime()));

  const rows = await db.chatMessage.findMany({
    where: {
      channelId: channel.id,
      deletedAt: null,
      ...(incremental ? { createdAt: { gt: afterDate! } } : {}),
    },
    orderBy: { createdAt: incremental ? "asc" : "desc" },
    take: incremental ? 200 : CHAT_PAGE_SIZE,
    select: MESSAGE_SELECT,
  });

  const ordered = incremental ? rows : rows.reverse();

  // Re-read the visible window's reactions and pins so late edits to older
  // messages land. Bounded to the page size, so it stays one indexed lookup.
  let touched: unknown[] = [];
  if (incremental) {
    const recent = await db.chatMessage.findMany({
      where: {
        channelId: channel.id,
        deletedAt: null,
        createdAt: { lte: afterDate! },
      },
      orderBy: { createdAt: "desc" },
      take: CHAT_PAGE_SIZE,
      select: MESSAGE_SELECT,
    });
    touched = shape(recent as unknown as Row[], session.user.id);
  }

  if (!incremental || ordered.length > 0) {
    const at = ordered.at(-1)?.createdAt ?? new Date();
    await db.chatRead.upsert({
      where: {
        channelId_userId: { channelId: channel.id, userId: session.user.id },
      },
      update: { lastReadAt: at },
      create: {
        channelId: channel.id,
        userId: session.user.id,
        lastReadAt: at,
      },
    });
  }

  return NextResponse.json({
    messages: shape(ordered as unknown as Row[], session.user.id),
    touched,
    me: session.user.id,
  });
}

export async function POST(req: NextRequest) {
  const session = await auth();
  if (!session)
    return NextResponse.json({ error: "Unauthorized" }, { status: 401 });

  const body = (await req.json()) as {
    channelId?: string;
    body?: string;
    imageUrl?: string;
  };
  const channel = await openChannelFor(
    body.channelId ?? null,
    session.user.id,
    session.user.role,
  );
  if (!channel)
    return NextResponse.json({ error: "Not found" }, { status: 404 });

  // A channel bridged to GroupMe only relays messages in — posting from
  // here would never reach GroupMe, so letting anyone but an admin type
  // into it would be misleading, not just redundant. Checked here (not
  // folded into openChannelFor) since read access and post access are
  // genuinely different questions for this one channel type.
  if (session.user.role !== "ADMIN") {
    const bridge = await db.chatGroupMeBridge.findUnique({
      where: { channelId: channel.id },
      select: { id: true },
    });
    if (bridge) {
      return NextResponse.json(
        {
          error:
            "This channel only relays messages from GroupMe — you can't post here.",
        },
        { status: 403 },
      );
    }
  }

  // An image-only message is valid (body ends up ""); text-only is the
  // common case; empty-and-imageless is the only thing rejected.
  const text = normaliseMessage(body.body) ?? "";
  const imageUrl =
    typeof body.imageUrl === "string" && body.imageUrl.startsWith("https://")
      ? body.imageUrl
      : null;
  if (!text && !imageUrl)
    return NextResponse.json({ error: "Message is empty" }, { status: 400 });

  const message = await db.chatMessage.create({
    data: {
      channelId: channel.id,
      authorId: session.user.id,
      authorName: session.user.name ?? session.user.email ?? "Agent",
      body: text,
      imageUrl,
    },
    select: MESSAGE_SELECT,
  });

  await db.chatRead.upsert({
    where: {
      channelId_userId: { channelId: channel.id, userId: session.user.id },
    },
    update: { lastReadAt: message.createdAt },
    create: {
      channelId: channel.id,
      userId: session.user.id,
      lastReadAt: message.createdAt,
    },
  });

  await pingChannel(channel.id);

  const recipients = (await channelRecipientIds(channel)).filter(
    (id) => id !== session.user.id,
  );
  const preview = text
    ? text.length > 120
      ? `${text.slice(0, 117)}...`
      : text
    : "Sent a photo";
  await Promise.all(
    recipients.map((userId) =>
      sendPushToUser(userId, {
        title: `#${channel.name}`,
        body: `${message.authorName}: ${preview}`,
        url: "/chat",
      }),
    ),
  );

  return NextResponse.json({
    message: shape([message as unknown as Row], session.user.id)[0],
  });
}

/** Authors retract their own; admins can retract anyone's. */
export async function DELETE(req: NextRequest) {
  const session = await auth();
  if (!session)
    return NextResponse.json({ error: "Unauthorized" }, { status: 401 });

  const id = req.nextUrl.searchParams.get("id");
  if (!id)
    return NextResponse.json({ error: "id is required" }, { status: 400 });

  const message = await db.chatMessage.findUnique({
    where: { id },
    select: { authorId: true, channelId: true },
  });
  if (!message)
    return NextResponse.json({ error: "Not found" }, { status: 404 });
  if (message.authorId !== session.user.id && session.user.role !== "ADMIN") {
    return NextResponse.json({ error: "Forbidden" }, { status: 403 });
  }

  // Soft delete: the row stays so the surrounding conversation still reads in
  // order, and so an agency can answer "what was said" if it is ever asked.
  await db.chatMessage.update({
    where: { id },
    data: { deletedAt: new Date(), pinnedAt: null, pinnedById: null },
  });
  await pingChannel(message.channelId);
  return NextResponse.json({ ok: true });
}
