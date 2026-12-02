import { ADMIN_MARK_URL, BOT_MARK_URL } from "@/lib/chat";

/** Everything the client renders for one message. Shared between the
 *  messages route and the search route so a search result renders exactly
 *  like the same message would in the normal scrollback. */
export const MESSAGE_SELECT = {
  id: true,
  authorId: true,
  authorName: true,
  body: true,
  imageUrl: true,
  attachmentUrl: true,
  attachmentName: true,
  attachmentType: true,
  attachmentSize: true,
  replyToId: true,
  replyToAuthorName: true,
  replyToPreview: true,
  createdAt: true,
  editedAt: true,
  pinnedAt: true,
  externalAvatarUrl: true,
  externalId: true,
  mentionedUserIds: true,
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
export function shapeMessages(rows: Row[], me: string) {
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
