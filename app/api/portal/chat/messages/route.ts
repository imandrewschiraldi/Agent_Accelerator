import { NextRequest, NextResponse } from "next/server";
import { auth } from "@/lib/auth";
import { db } from "@/lib/db";
import { CHAT_PAGE_SIZE, normaliseMessage } from "@/lib/chat";
import { openChannelFor, channelRecipientIds } from "@/lib/chatAccess";
import { sendPushToUser } from "@/lib/push";
import { syncGroupMePollBridge } from "@/lib/groupmePoll";
import { pingChannel } from "@/lib/chatRealtime";
import { MESSAGE_SELECT, shapeMessages } from "@/lib/chatMessages";

export const dynamic = "force-dynamic";

type Row = Parameters<typeof shapeMessages>[0][number];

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
      messages: shapeMessages(pins as unknown as Row[], session.user.id),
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
    touched = shapeMessages(recent as unknown as Row[], session.user.id);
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
    messages: shapeMessages(ordered as unknown as Row[], session.user.id),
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
    attachmentUrl?: string;
    attachmentName?: string;
    attachmentType?: string;
    attachmentSize?: number;
    mentionedUserIds?: unknown;
    replyToId?: string;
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

  // An image- or attachment-only message is valid (body ends up ""); text
  // alone is the common case; nothing at all is the only thing rejected.
  const text = normaliseMessage(body.body) ?? "";
  const imageUrl =
    typeof body.imageUrl === "string" && body.imageUrl.startsWith("https://")
      ? body.imageUrl
      : null;
  const attachmentUrl =
    typeof body.attachmentUrl === "string" &&
    body.attachmentUrl.startsWith("https://") &&
    typeof body.attachmentName === "string" &&
    typeof body.attachmentType === "string" &&
    typeof body.attachmentSize === "number"
      ? body.attachmentUrl
      : null;
  if (!text && !imageUrl && !attachmentUrl)
    return NextResponse.json({ error: "Message is empty" }, { status: 400 });

  // The picker only ever offers who could already see the channel, but
  // re-check here too — never trust ids the client sent straight into a
  // notification fan-out.
  const allRecipients = await channelRecipientIds(channel);
  const mentionedUserIds = Array.isArray(body.mentionedUserIds)
    ? [
        ...new Set(
          body.mentionedUserIds.filter(
            (id): id is string =>
              typeof id === "string" &&
              id !== session.user.id &&
              allRecipients.includes(id),
          ),
        ),
      ]
    : [];

  // A snapshot, not a live join — a reply still reads sensibly even if the
  // parent later gets edited, deleted, or ages out of the most-recent-60
  // window this app ever loads. Silently dropped (not rejected) if the
  // given id isn't actually a message in this same channel, since reply
  // context is a nicety, not something worth failing the whole send over.
  let replyToId: string | null = null;
  let replyToAuthorName: string | null = null;
  let replyToPreview: string | null = null;
  if (typeof body.replyToId === "string") {
    const parent = await db.chatMessage.findUnique({
      where: { id: body.replyToId },
      select: { channelId: true, authorName: true, body: true, deletedAt: true },
    });
    if (parent && !parent.deletedAt && parent.channelId === channel.id) {
      replyToId = body.replyToId;
      replyToAuthorName = parent.authorName;
      replyToPreview =
        parent.body.length > 140 ? `${parent.body.slice(0, 137)}...` : parent.body;
    }
  }

  const message = await db.chatMessage.create({
    data: {
      channelId: channel.id,
      authorId: session.user.id,
      authorName: session.user.name ?? session.user.email ?? "Agent",
      body: text,
      imageUrl,
      attachmentUrl,
      attachmentName: attachmentUrl ? (body.attachmentName ?? null) : null,
      attachmentType: attachmentUrl ? (body.attachmentType ?? null) : null,
      attachmentSize: attachmentUrl ? (body.attachmentSize ?? null) : null,
      mentionedUserIds,
      replyToId,
      replyToAuthorName,
      replyToPreview,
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

  const recipients = allRecipients.filter((id) => id !== session.user.id);
  const preview = text
    ? text.length > 120
      ? `${text.slice(0, 117)}...`
      : text
    : attachmentUrl
      ? `Sent a file: ${body.attachmentName}`
      : "Sent a photo";
  await Promise.all(
    recipients.map((userId) =>
      sendPushToUser(userId, mentionedUserIds.includes(userId)
        ? {
            title: `${message.authorName} mentioned you in #${channel.name}`,
            body: preview,
            url: "/chat",
          }
        : {
            title: `#${channel.name}`,
            body: `${message.authorName}: ${preview}`,
            url: "/chat",
          },
      ),
    ),
  );

  return NextResponse.json({
    message: shapeMessages([message as unknown as Row], session.user.id)[0],
  });
}

/**
 * Edit a message's own text — author-only, no admin override. Deleting
 * someone else's message is moderation; rewriting their words in place is a
 * different thing and isn't offered even to admins.
 */
export async function PATCH(req: NextRequest) {
  const session = await auth();
  if (!session)
    return NextResponse.json({ error: "Unauthorized" }, { status: 401 });

  const patchBody = (await req.json()) as { id?: string; body?: string };
  if (!patchBody.id)
    return NextResponse.json({ error: "id is required" }, { status: 400 });

  const existing = await db.chatMessage.findUnique({
    where: { id: patchBody.id },
    select: { authorId: true, channelId: true, deletedAt: true, imageUrl: true },
  });
  if (!existing || existing.deletedAt)
    return NextResponse.json({ error: "Not found" }, { status: 404 });
  if (existing.authorId !== session.user.id)
    return NextResponse.json({ error: "Forbidden" }, { status: 403 });

  const text = normaliseMessage(patchBody.body) ?? "";
  if (!text && !existing.imageUrl)
    return NextResponse.json({ error: "Message is empty" }, { status: 400 });

  const message = await db.chatMessage.update({
    where: { id: patchBody.id },
    data: { body: text, editedAt: new Date() },
    select: MESSAGE_SELECT,
  });
  await pingChannel(existing.channelId);

  return NextResponse.json({
    message: shapeMessages([message as unknown as Row], session.user.id)[0],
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
