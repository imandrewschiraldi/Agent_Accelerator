import { db } from "@/lib/db";

/**
 * Touches a channel's content-free "something changed" signal (see the
 * ChatChannelPing model's own doc comment) — called by every write that
 * changes what a channel's messages look like. A client already watching
 * this channel via Supabase Realtime reacts to the touch by refetching
 * through the normal authenticated REST endpoint; it never sees this row's
 * own content, since it has none.
 *
 * Best-effort: a failure here should never fail the write it's reporting
 * on — a missed realtime nudge just means that one client's own fallback
 * poll (see lib/chat.ts) catches up a little later instead of instantly.
 */
export async function pingChannel(channelId: string) {
  try {
    await db.chatChannelPing.upsert({
      where: { channelId },
      create: { channelId },
      update: { updatedAt: new Date() },
    });
  } catch (err) {
    console.error("Failed to ping chat channel for realtime delivery", err);
  }
}
