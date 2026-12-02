"use client";

import { useCallback, useEffect, useMemo, useRef, useState } from "react";
import { useSearchParams } from "next/navigation";
import {
  ChevronDown,
  CornerUpLeft,
  Download,
  FileText,
  GripVertical,
  Hash,
  ImagePlus,
  Lock,
  Paperclip,
  Pencil,
  Pin,
  PinOff,
  Plus,
  Reply,
  Search,
  Send,
  SmilePlus,
  Trash2,
  X,
} from "lucide-react";
import type { RealtimeChannel } from "@supabase/supabase-js";
import {
  DndContext,
  PointerSensor,
  TouchSensor,
  closestCenter,
  useDroppable,
  useSensor,
  useSensors,
  type DragEndEvent,
  type DragOverEvent,
} from "@dnd-kit/core";
import {
  SortableContext,
  useSortable,
  verticalListSortingStrategy,
} from "@dnd-kit/sortable";
import { CSS } from "@dnd-kit/utilities";
import { cn } from "@/lib/cn";
import { GroupMeBridgeButton } from "@/components/portal/chat/GroupMeBridgeButton";
import { linkifyText } from "@/lib/linkify";
import { getChatRealtimeClient } from "@/lib/chatRealtimeClient";
import {
  CHAT_ATTACHMENT_MAX_BYTES,
  CHAT_ATTACHMENT_TYPES,
  CHAT_IMAGE_MAX_BYTES,
  CHAT_IMAGE_TYPES,
  CHAT_MESSAGE_MAX,
  CHAT_POLL_ACTIVE_MS,
  CHAT_POLL_HIDDEN_MS,
  CHAT_REACTIONS,
  chatInitials,
  formatFileSize,
  markBackground,
} from "@/lib/chat";

/** The "no category" bucket at the top of the rail — not a real category id. */
const LOOSE = "loose";

/** Persists which category groups are collapsed, so the rail doesn't reset
 *  to fully expanded every time the page reloads. */
const COLLAPSED_CATEGORIES_KEY = "chat-collapsed-categories";

/** Persists which channel was last open, so a reload (or just coming back
 *  to /chat) picks up where the viewer left off instead of always landing
 *  on whichever channel happens to be first in the rail. */
const LAST_CHANNEL_KEY = "chat-last-channel";

/**
 * The team room.
 *
 * Polls rather than sockets, and slows right down when the tab is hidden —
 * which matters, because the normal state of a team chat is "open on a second
 * monitor all day". A backgrounded tab at 30s costs an agency's database
 * almost nothing; the same tab at 3s, times thirty agents, does not.
 */

type Category = { id: string; name: string };

type Channel = {
  id: string;
  slug: string;
  name: string;
  topic: string | null;
  minRole: "ADMIN" | "MANAGER" | "AGENT";
  restricted: boolean;
  memberIds?: string[];
  categoryId: string | null;
  unread: boolean;
  unreadCount: number;
  // Relays messages in from a connected GroupMe group — read-only for
  // everyone but admins, since posting here would never reach GroupMe.
  groupMeLinked: boolean;
};

type Member = { id: string; name: string; role: "ADMIN" | "MANAGER" | "AGENT" };

// "SPECIFIC" is this app's own audience option, layered on top of the two
// role tiers the server already understands — it maps to restricted:true
// with an explicit member list instead of a minRole.
type Audience = "AGENT" | "MANAGER" | "SPECIFIC";

type ModalState =
  | { kind: "category" }
  | { kind: "channel"; categoryId: string | null }
  | { kind: "renameChannel"; channel: Channel }
  | { kind: "archiveChannel"; channel: Channel }
  | { kind: "deleteMessage"; id: string }
  | null;

type Reaction = { emoji: string; count: number; mine: boolean };

type Message = {
  id: string;
  authorId: string | null;
  authorName: string;
  authorProfileImageUrl: string | null;
  body: string;
  imageUrl: string | null;
  createdAt: string;
  editedAt: string | null;
  pinnedAt: string | null;
  reactions: Reaction[];
  mentionedUserIds: string[];
  attachmentUrl: string | null;
  attachmentName: string | null;
  attachmentType: string | null;
  attachmentSize: number | null;
  replyToId: string | null;
  replyToAuthorName: string | null;
  replyToPreview: string | null;
};

type Mentionable = { id: string; name: string };

function MessageAvatar({ url, name }: { url: string | null; name: string }) {
  const markBg = markBackground(url);
  if (markBg) {
    return (
      <div
        className="flex h-8 w-8 shrink-0 items-center justify-center overflow-hidden rounded-full border-copper-dim-gradient"
        style={{ background: markBg }}
      >
        {/* eslint-disable-next-line @next/next/no-img-element */}
        <img src={url!} alt="" className="h-full w-full object-contain" />
      </div>
    );
  }
  return url ? (
    // eslint-disable-next-line @next/next/no-img-element
    <img
      src={url}
      alt=""
      className="h-8 w-8 shrink-0 rounded-full border-copper-dim-gradient object-cover"
    />
  ) : (
    <div className="flex h-8 w-8 shrink-0 items-center justify-center rounded-full border-copper-dim-gradient bg-surface2 text-sm font-bold text-muted">
      {chatInitials(name)}
    </div>
  );
}

function dayLabel(iso: string) {
  const d = new Date(iso);
  const today = new Date();
  const yesterday = new Date(today.getTime() - 86_400_000);
  if (d.toDateString() === today.toDateString()) return "Today";
  if (d.toDateString() === yesterday.toDateString()) return "Yesterday";
  return d.toLocaleDateString(undefined, { month: "short", day: "numeric" });
}

const timeLabel = (iso: string) =>
  new Date(iso).toLocaleTimeString(undefined, {
    hour: "numeric",
    minute: "2-digit",
  });

// A response without a JSON {error} body (a raw 500/404 page, a network
// hiccup) previously collapsed into one indistinguishable generic string.
// Falling back to the status code instead means the next failure is
// diagnosable from the UI alone, not just from server logs.
async function errorFrom(res: Response, fallback: string): Promise<string> {
  const data = (await res.json().catch(() => ({}))) as { error?: string };
  return data.error ?? `${fallback} (HTTP ${res.status})`;
}

/** A container's drop target — the raw area a channel can land on, including
 *  the empty space below an existing list (or the whole area when there are
 *  no channels in it yet, since an empty SortableContext has no item to be
 *  "over"). */
function DroppableContainer({
  id,
  children,
  className,
}: {
  id: string;
  children: React.ReactNode;
  className?: string;
}) {
  const { setNodeRef } = useDroppable({ id });
  return (
    <div ref={setNodeRef} className={className}>
      {children}
    </div>
  );
}

function SortableChannel({
  channel,
  active,
  canManage,
  onSelect,
  onRename,
  onArchive,
}: {
  channel: Channel;
  active: boolean;
  canManage: boolean;
  onSelect: () => void;
  onRename: () => void;
  onArchive: () => void;
}) {
  const {
    attributes,
    listeners,
    setNodeRef,
    transform,
    transition,
    isDragging,
  } = useSortable({
    id: `chan:${channel.id}`,
  });
  const style = {
    transform: CSS.Transform.toString(transform),
    transition,
    opacity: isDragging ? 0.4 : 1,
  };

  return (
    <div ref={setNodeRef} style={style} className="group/chan relative">
      <button
        type="button"
        onClick={onSelect}
        className={cn(
          "font-condensed flex w-full items-center gap-2 rounded-md px-3 py-2 text-left text-sm font-bold tracking-[0.04em] uppercase transition-colors",
          active
            ? "toggle-pill-active"
            : "text-muted hover:bg-surface2 hover:text-foreground",
        )}
      >
        {canManage && (
          // Always visible (not hover-only) — a drag handle only agents can
          // find on hover is useless on a touchscreen, which has no hover.
          <span
            {...attributes}
            {...listeners}
            onClick={(e) => e.stopPropagation()}
            aria-label={`Reorder ${channel.name}`}
            className={cn(
              "shrink-0 cursor-grab touch-none active:cursor-grabbing",
              active ? "text-black/50" : "text-muted/60",
            )}
          >
            <GripVertical className="h-3.5 w-3.5" />
          </span>
        )}
        {channel.restricted || channel.minRole !== "AGENT" ? (
          <Lock className="h-3.5 w-3.5 shrink-0" />
        ) : (
          <Hash className="h-3.5 w-3.5 shrink-0" />
        )}
        <span className="truncate">{channel.name}</span>
        {channel.unread && !active && (
          <span className="metal-copper-surface ml-auto flex h-4 min-w-4 shrink-0 items-center justify-center rounded-full px-1 text-[10px] font-bold text-black">
            {channel.unreadCount > 99 ? "99+" : channel.unreadCount}
          </span>
        )}
      </button>
      {canManage && (
        <div className="absolute top-1/2 right-2 hidden -translate-y-1/2 items-center gap-1.5 group-hover/chan:flex">
          <GroupMeBridgeButton channel={channel} />
          <button
            type="button"
            onClick={onRename}
            aria-label={`Rename ${channel.name}`}
            className={cn(
              "text-xs",
              active ? "text-black/70" : "text-muted hover:text-foreground",
            )}
          >
            Edit
          </button>
          <button
            type="button"
            onClick={onArchive}
            aria-label={`Remove ${channel.name}`}
            className={cn(
              active ? "text-black/70" : "text-muted hover:text-red-light",
            )}
          >
            <Trash2 className="h-3.5 w-3.5" />
          </button>
        </div>
      )}
    </div>
  );
}

function SortableCategoryGroup({
  category,
  canManage,
  collapsed,
  onToggleCollapsed,
  onAddChannel,
  children,
}: {
  category: Category;
  canManage: boolean;
  collapsed: boolean;
  onToggleCollapsed: () => void;
  onAddChannel: () => void;
  children: React.ReactNode;
}) {
  const {
    attributes,
    listeners,
    setNodeRef,
    transform,
    transition,
    isDragging,
  } = useSortable({
    id: `cat:${category.id}`,
  });
  const style = {
    transform: CSS.Transform.toString(transform),
    transition,
    opacity: isDragging ? 0.5 : 1,
  };

  return (
    <div ref={setNodeRef} style={style} className="mt-4">
      <div className="mb-1 flex items-center gap-1 px-1">
        {canManage && (
          <span
            {...attributes}
            {...listeners}
            aria-label={`Reorder ${category.name}`}
            className="shrink-0 cursor-grab touch-none text-muted/60 active:cursor-grabbing"
          >
            <GripVertical className="h-3 w-3" />
          </span>
        )}
        <button
          type="button"
          onClick={onToggleCollapsed}
          aria-expanded={!collapsed}
          className="flex flex-1 items-center gap-1 text-left text-muted hover:text-foreground"
        >
          <ChevronDown
            className={cn(
              "h-3 w-3 shrink-0 transition-transform",
              collapsed && "-rotate-90",
            )}
          />
          <p className="font-condensed flex-1 text-[10px] font-extrabold tracking-[0.18em] uppercase">
            {category.name}
          </p>
        </button>
        {canManage && (
          <button
            type="button"
            onClick={onAddChannel}
            aria-label={`New channel in ${category.name}`}
            className="text-muted hover:text-[var(--copper-metal)]"
          >
            <Plus className="h-3 w-3" />
          </button>
        )}
      </div>
      <div className={collapsed ? "hidden" : undefined}>{children}</div>
    </div>
  );
}

export function ChatRoom({
  me,
  myName,
  canManage,
}: {
  me: string;
  myName: string;
  canManage: boolean;
}) {
  // The Overview Team Chat widget's "View All" links here with the slug of
  // whichever channel most recently had a message — read once up front so
  // loadRail's first resolution can give it priority over the ordinary
  // "last channel you had open" restore.
  const linkedChannelSlug = useSearchParams().get("channel");

  const [categories, setCategories] = useState<Category[]>([]);
  const [channels, setChannels] = useState<Channel[]>([]);
  const [activeId, setActiveId] = useState<string | null>(null);
  // Every real selection (not the delete-flow's reset-to-null, which should
  // let loadRail's own restore-or-first logic run again) goes through this
  // so "last channel" always reflects where the viewer actually is.
  const selectChannel = useCallback((id: string) => {
    setActiveId(id);
    localStorage.setItem(LAST_CHANNEL_KEY, id);
  }, []);
  const [messages, setMessages] = useState<Message[]>([]);
  const [pins, setPins] = useState<Message[]>([]);
  const [showPins, setShowPins] = useState(false);
  const [showSearch, setShowSearch] = useState(false);
  const [searchQuery, setSearchQuery] = useState("");
  const [searchResults, setSearchResults] = useState<Message[] | null>(null);
  const [searching, setSearching] = useState(false);
  const [picker, setPicker] = useState<string | null>(null);
  const [draft, setDraft] = useState("");
  // Who the @mention autocomplete may offer in the active channel — loaded
  // once per channel switch, and reused to recognise "@Name" when rendering
  // sent messages too, so both only ever need the one request.
  const [mentionable, setMentionable] = useState<Mentionable[] | null>(null);
  const [mentionQuery, setMentionQuery] = useState<string | null>(null);
  const [mentionActive, setMentionActive] = useState(0);
  // Name -> id for everyone picked from the dropdown into the CURRENT draft.
  // A ref, not state: it only needs reading at send time, never drives a
  // render on its own.
  const mentionPicks = useRef<Map<string, string>>(new Map());
  const [sending, setSending] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [pendingImage, setPendingImage] = useState<{
    file: File;
    previewUrl: string;
  } | null>(null);
  // Mutually exclusive with pendingImage — one attachment per message, same
  // as GroupMe and Slack's own composers.
  const [pendingFile, setPendingFile] = useState<File | null>(null);
  const [lightbox, setLightbox] = useState<string | null>(null);
  const [editingId, setEditingId] = useState<string | null>(null);
  const [editDraft, setEditDraft] = useState("");
  const [replyingTo, setReplyingTo] = useState<Message | null>(null);
  const [highlightId, setHighlightId] = useState<string | null>(null);

  // Jumps to a replied-to message if it's still in the currently-loaded
  // window — a no-op otherwise, since there's no pagination to fetch an
  // older one into view with (the same reason /messages/search shows full
  // content inline rather than a "jump to it" link).
  function scrollToMessage(id: string) {
    const el = document.querySelector(`[data-message-id="${id}"]`);
    if (!el) return;
    el.scrollIntoView({ behavior: "smooth", block: "center" });
    setHighlightId(id);
    setTimeout(() => setHighlightId((h) => (h === id ? null : h)), 1500);
  }
  // Typing indicator — purely a Supabase Realtime broadcast, never
  // persisted and never polled: there's no sane fallback for something this
  // transient, so it simply doesn't appear when realtime isn't connected
  // (local dev, or a dropped websocket), same as every other chat app.
  const realtimeChannelRef = useRef<RealtimeChannel | null>(null);
  const lastTypingSentAt = useRef(0);
  const typingRef = useRef<Map<string, { name: string; expires: number }>>(
    new Map(),
  );
  const [typingNames, setTypingNames] = useState<string[]>([]);
  const imageInput = useRef<HTMLInputElement>(null);
  const fileInput = useRef<HTMLInputElement>(null);
  const draftInput = useRef<HTMLTextAreaElement>(null);

  // Grows the composer with what's typed instead of scrolling the typed
  // text out of view inside a fixed-height box — reset to "auto" first so
  // deleting a line shrinks it back down too, not just growth. CSS's own
  // max-h-40 on the textarea still caps how tall this can get; past that
  // the browser's native textarea scrolling takes over, same as before.
  useEffect(() => {
    const el = draftInput.current;
    if (!el) return;
    el.style.height = "auto";
    el.style.height = `${el.scrollHeight}px`;
  }, [draft]);

  // Admin actions below use an in-app modal rather than window.prompt/confirm:
  // this app is used as an installed PWA, and native dialogs are unreliable
  // (often silent no-ops) in a standalone display, not just a plain browser tab.
  const [modal, setModal] = useState<ModalState>(null);
  const [modalInput, setModalInput] = useState("");
  const [modalAudience, setModalAudience] = useState<Audience>("AGENT");
  const [modalMemberIds, setModalMemberIds] = useState<string[]>([]);
  const [modalError, setModalError] = useState<string | null>(null);
  const [modalBusy, setModalBusy] = useState(false);
  const [members, setMembers] = useState<Member[] | null>(null);

  // Which category groups are collapsed — starts empty (matching SSR) and
  // syncs from localStorage right after mount, same pattern as the sidebar's
  // own collapse state.
  const [collapsedCategories, setCollapsedCategories] = useState<Set<string>>(
    new Set(),
  );

  useEffect(() => {
    const raw = localStorage.getItem(COLLAPSED_CATEGORIES_KEY);
    if (raw) {
      try {
        // eslint-disable-next-line react-hooks/set-state-in-effect
        setCollapsedCategories(new Set(JSON.parse(raw)));
      } catch {
        // Ignore malformed storage — falls back to everything expanded.
      }
    }
  }, []);

  function toggleCategoryCollapsed(categoryId: string) {
    setCollapsedCategories((prev) => {
      const next = new Set(prev);
      if (next.has(categoryId)) next.delete(categoryId);
      else next.add(categoryId);
      localStorage.setItem(COLLAPSED_CATEGORIES_KEY, JSON.stringify([...next]));
      return next;
    });
  }

  // Drag-and-drop reordering, admin-only. `containers` maps a container key
  // (LOOSE, or a category id) to its channel ids in display order, and
  // `categoryOrder` is the categories themselves in display order — both are
  // real state (not derived) so a drag can move ids between them live. The
  // sync effects below keep them following the server's data whenever a
  // drag isn't actually in progress; `dragging` guards against a poll
  // landing mid-drag and clobbering the gesture the admin is mid-way through.
  const [containers, setContainers] = useState<Record<string, string[]>>({
    [LOOSE]: [],
  });
  const [categoryOrder, setCategoryOrder] = useState<string[]>([]);
  const dragging = useRef(false);

  useEffect(() => {
    if (dragging.current) return;
    const next: Record<string, string[]> = { [LOOSE]: [] };
    for (const cat of categories) next[cat.id] = [];
    for (const ch of channels) {
      const key = ch.categoryId && next[ch.categoryId] ? ch.categoryId : LOOSE;
      next[key].push(ch.id);
    }
    setContainers(next);
  }, [channels, categories]);

  useEffect(() => {
    if (dragging.current) return;
    setCategoryOrder(categories.map((c) => c.id));
  }, [categories]);

  const channelById = useMemo(
    () => new Map(channels.map((c) => [c.id, c])),
    [channels],
  );

  const sensors = useSensors(
    // A small activation distance so a plain click/tap still selects a
    // channel instead of every tap being interpreted as a drag start.
    useSensor(PointerSensor, { activationConstraint: { distance: 5 } }),
    useSensor(TouchSensor, {
      activationConstraint: { delay: 150, tolerance: 5 },
    }),
  );

  function containerOf(channelId: string): string | null {
    for (const [key, ids] of Object.entries(containers)) {
      if (ids.includes(channelId)) return key;
    }
    return null;
  }

  function handleDragStart() {
    dragging.current = true;
  }

  // Live-previews a channel moving into a different category while it's
  // still being dragged, so the rail visibly reshapes before the drop —
  // the standard multi-container drag-and-drop pattern.
  function handleDragOver(event: DragOverEvent) {
    const { active, over } = event;
    if (!over) return;
    const activeId = String(active.id);
    const overId = String(over.id);
    if (!activeId.startsWith("chan:")) return;

    const activeChannelId = activeId.slice(5);
    const fromContainer = containerOf(activeChannelId);
    const toContainer = overId.startsWith("chan:")
      ? containerOf(overId.slice(5))
      : overId;
    if (!fromContainer || !toContainer || fromContainer === toContainer) return;

    setContainers((prev) => {
      const from = prev[fromContainer].filter((id) => id !== activeChannelId);
      const overIndex = overId.startsWith("chan:")
        ? prev[toContainer].indexOf(overId.slice(5))
        : prev[toContainer].length;
      const to = [...prev[toContainer]];
      to.splice(overIndex === -1 ? to.length : overIndex, 0, activeChannelId);
      return { ...prev, [fromContainer]: from, [toContainer]: to };
    });
  }

  async function handleDragEnd(event: DragEndEvent) {
    dragging.current = false;
    const { active, over } = event;
    if (!over) return;
    const activeId = String(active.id);
    const overId = String(over.id);

    if (activeId.startsWith("cat:")) {
      const from = categoryOrder.indexOf(activeId.slice(4));
      const to = overId.startsWith("cat:")
        ? categoryOrder.indexOf(overId.slice(4))
        : -1;
      if (from === -1 || to === -1 || from === to) return;
      const next = [...categoryOrder];
      const [moved] = next.splice(from, 1);
      next.splice(to, 0, moved);
      setCategoryOrder(next);
      await fetch("/api/portal/chat/categories/reorder", {
        method: "PATCH",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ categoryIds: next }),
      });
      return;
    }

    if (!activeId.startsWith("chan:")) return;
    const activeChannelId = activeId.slice(5);
    const container = containerOf(activeChannelId);
    if (!container) return;

    // Same-container reorder: dragOver already handled any cross-container
    // move, so this just repositions within the (possibly already-updated)
    // container's own id list.
    let finalContainers = containers;
    if (overId.startsWith("chan:")) {
      const overChannelId = overId.slice(5);
      const ids = containers[container];
      const from = ids.indexOf(activeChannelId);
      const to = ids.indexOf(overChannelId);
      if (from !== -1 && to !== -1 && from !== to) {
        const next = [...ids];
        next.splice(from, 1);
        next.splice(to, 0, activeChannelId);
        finalContainers = { ...containers, [container]: next };
        setContainers(finalContainers);
      }
    }

    const payload = Object.entries(finalContainers).flatMap(([key, ids]) =>
      ids.map((id, order) => ({
        id,
        categoryId: key === LOOSE ? null : key,
        order,
      })),
    );
    await fetch("/api/portal/chat/channels/reorder", {
      method: "PATCH",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({ channels: payload }),
    });
  }

  const scroller = useRef<HTMLDivElement>(null);
  const atBottom = useRef(true);
  const cursor = useRef<string | null>(null);
  // True once the active channel's Supabase Realtime subscription is live
  // (see the effect below) — the poll loop right after this one only
  // actually schedules itself while this is false, so realtime is the
  // primary delivery path and polling is purely the fallback for whenever
  // it isn't connected (local dev with no Supabase env configured, or a
  // dropped websocket).
  const [realtimeConnected, setRealtimeConnected] = useState(false);

  const loadRail = useCallback(async () => {
    const res = await fetch("/api/portal/chat/channels");
    if (!res.ok) return;
    const data = (await res.json()) as {
      categories: Category[];
      channels: Channel[];
    };
    setCategories(data.categories);
    setChannels(data.channels);
    setActiveId((current) => {
      if (current) return current;
      const linked = linkedChannelSlug
        ? data.channels.find((c) => c.slug === linkedChannelSlug)?.id
        : undefined;
      if (linked) {
        localStorage.setItem(LAST_CHANNEL_KEY, linked);
        return linked;
      }
      const last = localStorage.getItem(LAST_CHANNEL_KEY);
      if (last && data.channels.some((c) => c.id === last)) return last;
      return data.channels[0]?.id ?? null;
    });
  }, [linkedChannelSlug]);

  const loadPins = useCallback(async (channelId: string) => {
    const res = await fetch(
      `/api/portal/chat/messages?pinned=1&channelId=${channelId}`,
    );
    if (res.ok)
      setPins(((await res.json()) as { messages: Message[] }).messages);
  }, []);

  const loadMentionable = useCallback(async (channelId: string) => {
    const res = await fetch(
      `/api/portal/chat/channels/${channelId}/mentionable`,
    );
    if (res.ok)
      setMentionable(
        ((await res.json()) as { users: Mentionable[] }).users,
      );
  }, []);

  const runSearch = useCallback(async (channelId: string, q: string) => {
    if (!q.trim()) {
      setSearchResults(null);
      return;
    }
    setSearching(true);
    const url = new URL(
      "/api/portal/chat/messages/search",
      window.location.origin,
    );
    url.searchParams.set("channelId", channelId);
    url.searchParams.set("q", q);
    const res = await fetch(url);
    if (res.ok)
      setSearchResults(
        ((await res.json()) as { messages: Message[] }).messages,
      );
    setSearching(false);
  }, []);

  useEffect(() => {
    if (!showSearch || !activeId) return;
    const t = setTimeout(() => runSearch(activeId, searchQuery), 300);
    return () => clearTimeout(t);
  }, [showSearch, activeId, searchQuery, runSearch]);

  const loadMessages = useCallback(
    async (channelId: string, incremental: boolean) => {
      const url = new URL("/api/portal/chat/messages", window.location.origin);
      url.searchParams.set("channelId", channelId);
      if (incremental && cursor.current)
        url.searchParams.set("after", cursor.current);

      const res = await fetch(url);
      if (!res.ok) return;
      const data = (await res.json()) as {
        messages: Message[];
        touched?: Message[];
      };

      setMessages((prev) => {
        if (!incremental) return data.messages;
        // Reactions and pins do not move createdAt, so `touched` re-states the
        // visible window; new arrivals are appended after it.
        const patched = data.touched?.length
          ? prev.map((m) => data.touched!.find((t) => t.id === m.id) ?? m)
          : prev;
        if (data.messages.length === 0) return patched;
        const seen = new Set(patched.map((m) => m.id));
        return [...patched, ...data.messages.filter((m) => !seen.has(m.id))];
      });

      if (data.messages.length > 0)
        cursor.current = data.messages.at(-1)!.createdAt;
      else if (!incremental)
        cursor.current = data.messages.at(-1)?.createdAt ?? cursor.current;
    },
    [],
  );

  useEffect(() => {
    loadRail();
  }, [loadRail]);

  useEffect(() => {
    if (!activeId) return;
    cursor.current = null;
    setMessages([]);
    setShowPins(false);
    setShowSearch(false);
    setSearchQuery("");
    setSearchResults(null);
    setMentionable(null);
    setMentionQuery(null);
    mentionPicks.current = new Map();
    setEditingId(null);
    setReplyingTo(null);
    typingRef.current = new Map();
    setTypingNames([]);
    atBottom.current = true;
    loadMessages(activeId, false);
    loadPins(activeId);
    loadMentionable(activeId);
    setChannels((prev) =>
      prev.map((c) =>
        c.id === activeId ? { ...c, unread: false, unreadCount: 0 } : c,
      ),
    );
  }, [activeId, loadMessages, loadPins, loadMentionable]);

  // Primary delivery path: subscribe to this channel's content-free "ping"
  // row (see the ChatChannelPing model's own doc comment) over Supabase
  // Realtime — every write that changes the channel's messages touches it,
  // so a new message, edit, delete, reaction or pin lands here the instant
  // it happens instead of waiting on the poll loop below. The ping carries
  // no content of its own; this just triggers the same authenticated
  // refetch the poll loop already does, so restricted/role-gated channel
  // access is enforced exactly the same way either path.
  useEffect(() => {
    if (!activeId) return;
    const client = getChatRealtimeClient();
    if (!client) return; // No Supabase env configured — poll loop handles delivery instead.

    // eslint-disable-next-line react-hooks/set-state-in-effect
    setRealtimeConnected(false);
    typingRef.current = new Map();
    setTypingNames([]);
    const channel = client
      .channel(`chat-ping:${activeId}`)
      .on(
        "postgres_changes",
        {
          event: "*",
          schema: "public",
          table: "chat_channel_pings",
          filter: `channelId=eq.${activeId}`,
        },
        () => {
          loadMessages(activeId, true);
          loadRail();
        },
      )
      // Typing indicator — a broadcast, not a DB row: nothing to persist for
      // something that's stale the instant it's sent. Piggybacks on this
      // same channel subscription rather than opening a second socket.
      .on(
        "broadcast",
        { event: "typing" },
        ({ payload }: { payload: { userId: string; name: string } }) => {
          if (payload.userId === me) return;
          typingRef.current.set(payload.userId, {
            name: payload.name,
            expires: Date.now() + 4_000,
          });
          setTypingNames([...typingRef.current.values()].map((v) => v.name));
        },
      )
      .subscribe((status) => {
        setRealtimeConnected(status === "SUBSCRIBED");
      });
    realtimeChannelRef.current = channel;

    // Prunes stale typers even when no new broadcast arrives — otherwise
    // "Dana is typing..." would stick around forever once she actually stops.
    const prune = setInterval(() => {
      const now = Date.now();
      let changed = false;
      for (const [id, v] of typingRef.current) {
        if (v.expires <= now) {
          typingRef.current.delete(id);
          changed = true;
        }
      }
      if (changed)
        setTypingNames([...typingRef.current.values()].map((v) => v.name));
    }, 1_000);

    return () => {
      setRealtimeConnected(false);
      realtimeChannelRef.current = null;
      clearInterval(prune);
      client.removeChannel(channel);
    };
  }, [activeId, me, loadMessages, loadRail]);

  // Fallback delivery path — only actually schedules itself while the
  // realtime subscription above isn't connected, so it never double-fires
  // against it. Covers local dev (no Supabase env there) and the brief
  // window around a dropped/reconnecting websocket.
  useEffect(() => {
    if (!activeId || realtimeConnected) return;
    let timer: ReturnType<typeof setTimeout>;

    const tick = () => {
      const wait =
        document.visibilityState === "visible"
          ? CHAT_POLL_ACTIVE_MS
          : CHAT_POLL_HIDDEN_MS;
      timer = setTimeout(async () => {
        await loadMessages(activeId, true);
        await loadRail();
        tick();
      }, wait);
    };

    // A tab coming back into focus catches up at once, not on the next beat.
    const onVisible = () => {
      if (document.visibilityState !== "visible") return;
      clearTimeout(timer);
      loadMessages(activeId, true);
      loadRail();
      tick();
    };

    tick();
    document.addEventListener("visibilitychange", onVisible);
    return () => {
      clearTimeout(timer);
      document.removeEventListener("visibilitychange", onVisible);
    };
  }, [activeId, realtimeConnected, loadMessages, loadRail]);

  // Follow new messages only if you were already at the bottom — yanking the
  // view while somebody reads back is the classic chat annoyance.
  useEffect(() => {
    if (atBottom.current)
      scroller.current?.scrollTo({ top: scroller.current.scrollHeight });
  }, [messages]);

  function pickImage(file: File | undefined) {
    if (!file) return;
    setError(null);
    if (
      !CHAT_IMAGE_TYPES.includes(file.type as (typeof CHAT_IMAGE_TYPES)[number])
    ) {
      setError("Only PNG, JPEG, GIF, or WebP images are allowed.");
      return;
    }
    if (file.size > CHAT_IMAGE_MAX_BYTES) {
      setError("That image is too large (8MB max).");
      return;
    }
    setPendingFile(null);
    setPendingImage((prev) => {
      if (prev) URL.revokeObjectURL(prev.previewUrl);
      return { file, previewUrl: URL.createObjectURL(file) };
    });
  }

  function clearPendingImage() {
    setPendingImage((prev) => {
      if (prev) URL.revokeObjectURL(prev.previewUrl);
      return null;
    });
  }

  function pickFile(file: File | undefined) {
    if (!file) return;
    setError(null);
    if (
      !CHAT_ATTACHMENT_TYPES.includes(
        file.type as (typeof CHAT_ATTACHMENT_TYPES)[number],
      )
    ) {
      setError("That file type isn't supported here.");
      return;
    }
    if (file.size > CHAT_ATTACHMENT_MAX_BYTES) {
      setError("That file is too large (20MB max).");
      return;
    }
    clearPendingImage();
    setPendingFile(file);
  }

  function clearPendingFile() {
    setPendingFile(null);
  }

  // Matches the "@partial-name" the viewer is currently mid-typing, if any —
  // only when it's a fresh token (start of string or after whitespace), so
  // an email address or a mid-word "@" never triggers the picker.
  const MENTION_TRIGGER = /(?:^|\s)@([^\s@]*)$/;

  const mentionCandidates = useMemo(() => {
    if (mentionQuery === null || !mentionable) return [];
    const q = mentionQuery.toLowerCase();
    return mentionable
      .filter((m) => m.name.toLowerCase().includes(q))
      .slice(0, 6);
  }, [mentionQuery, mentionable]);

  function pickMention(person: Mentionable) {
    const el = draftInput.current;
    const pos = el?.selectionStart ?? draft.length;
    const match = MENTION_TRIGGER.exec(draft.slice(0, pos));
    if (!match) return;
    const start = pos - match[1].length - 1;
    const before = draft.slice(0, start);
    const after = draft.slice(pos);
    const inserted = `@${person.name} `;
    mentionPicks.current.set(person.name, person.id);
    setDraft(`${before}${inserted}${after}`.slice(0, CHAT_MESSAGE_MAX));
    setMentionQuery(null);
    requestAnimationFrame(() => {
      el?.focus();
      const caret = before.length + inserted.length;
      el?.setSelectionRange(caret, caret);
    });
  }

  async function send() {
    const body = draft.trim();
    if ((!body && !pendingImage && !pendingFile) || !activeId || sending)
      return;
    setSending(true);
    setError(null);
    const image = pendingImage;
    const file = pendingFile;
    // Only a pick whose "@Name" text is still actually in the draft counts —
    // covers someone backspacing over an inserted mention after picking it.
    const mentionedUserIds = [...mentionPicks.current.entries()]
      .filter(([name]) => body.includes(`@${name}`))
      .map(([, id]) => id);
    const replyTarget = replyingTo;
    setDraft("");
    // Cleared without revoking yet — a failed send below restores this same
    // object (and its still-valid preview URL) rather than re-picking.
    setPendingImage(null);
    setPendingFile(null);
    setReplyingTo(null);
    atBottom.current = true;

    let imageUrl: string | undefined;
    if (image) {
      const form = new FormData();
      form.append("file", image.file);
      const uploadRes = await fetch("/api/portal/chat/upload", {
        method: "POST",
        body: form,
      });
      if (!uploadRes.ok) {
        setDraft(body);
        setPendingImage(image);
        setError(await errorFrom(uploadRes, "That image didn't upload."));
        setSending(false);
        return;
      }
      imageUrl = ((await uploadRes.json()) as { url: string }).url;
    }

    let attachment:
      | { url: string; name: string; type: string; size: number }
      | undefined;
    if (file) {
      const form = new FormData();
      form.append("file", file);
      const uploadRes = await fetch("/api/portal/chat/upload-file", {
        method: "POST",
        body: form,
      });
      if (!uploadRes.ok) {
        setDraft(body);
        setPendingFile(file);
        setError(await errorFrom(uploadRes, "That file didn't upload."));
        setSending(false);
        return;
      }
      attachment = (await uploadRes.json()) as typeof attachment;
    }

    const res = await fetch("/api/portal/chat/messages", {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({
        channelId: activeId,
        body,
        imageUrl,
        attachmentUrl: attachment?.url,
        attachmentName: attachment?.name,
        attachmentType: attachment?.type,
        attachmentSize: attachment?.size,
        mentionedUserIds,
        replyToId: replyTarget?.id,
      }),
    });

    if (res.ok) {
      if (image) URL.revokeObjectURL(image.previewUrl);
      mentionPicks.current = new Map();
      const { message } = (await res.json()) as { message: Message };
      cursor.current = message.createdAt;
      setMessages((prev) => [...prev, message]);
    } else {
      setDraft(body);
      setPendingImage(image);
      setPendingFile(file);
      setReplyingTo(replyTarget);
      setError(await errorFrom(res, "That didn't send."));
    }
    setSending(false);
  }

  async function react(messageId: string, emoji: string) {
    setPicker(null);
    // Optimistic: a reaction should feel instant, and the next poll corrects
    // it if the write lost a race.
    const apply = (list: Message[]) =>
      list.map((m) => {
        if (m.id !== messageId) return m;
        const existing = m.reactions.find((r) => r.emoji === emoji);
        if (!existing)
          return {
            ...m,
            reactions: [...m.reactions, { emoji, count: 1, mine: true }],
          };
        const count = existing.count + (existing.mine ? -1 : 1);
        const reactions =
          count === 0
            ? m.reactions.filter((r) => r.emoji !== emoji)
            : m.reactions.map((r) =>
                r.emoji === emoji ? { ...r, count, mine: !r.mine } : r,
              );
        return { ...m, reactions };
      });

    setMessages(apply);
    setPins(apply);
    await fetch("/api/portal/chat/reactions", {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({ messageId, emoji }),
    });
  }

  async function togglePin(message: Message) {
    const pinned = Boolean(message.pinnedAt);
    await fetch(`/api/portal/chat/messages/${message.id}/pin`, {
      method: pinned ? "DELETE" : "POST",
    });
    setMessages((prev) =>
      prev.map((m) =>
        m.id === message.id
          ? { ...m, pinnedAt: pinned ? null : new Date().toISOString() }
          : m,
      ),
    );
    if (activeId) loadPins(activeId);
  }

  function closeModal() {
    setModal(null);
    setModalInput("");
    setModalAudience("AGENT");
    setModalMemberIds([]);
    setModalError(null);
    setModalBusy(false);
  }

  // The member picker is admin-only and rarely needed, so it's fetched lazily
  // the first time a channel/audience modal opens rather than on every mount.
  async function ensureMembersLoaded() {
    if (members !== null) return;
    const res = await fetch("/api/portal/chat/members");
    if (res.ok) setMembers(((await res.json()) as { users: Member[] }).users);
    else setMembers([]);
  }

  function openDeleteMessageModal(id: string) {
    setModal({ kind: "deleteMessage", id });
    setModalError(null);
  }

  function startEdit(message: Message) {
    setEditingId(message.id);
    setEditDraft(message.body);
  }

  function cancelEdit() {
    setEditingId(null);
    setEditDraft("");
  }

  async function saveEdit(message: Message) {
    const text = editDraft.trim();
    if (!text && !message.imageUrl) return;
    const res = await fetch("/api/portal/chat/messages", {
      method: "PATCH",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({ id: message.id, body: text }),
    });
    if (res.ok) {
      const { message: updated } = (await res.json()) as { message: Message };
      setMessages((prev) =>
        prev.map((m) => (m.id === updated.id ? updated : m)),
      );
      setEditingId(null);
      setEditDraft("");
    } else {
      setError(await errorFrom(res, "That edit didn't save."));
    }
  }

  function openCategoryModal() {
    setModal({ kind: "category" });
    setModalInput("");
    setModalError(null);
  }

  function openChannelModal(categoryId: string | null) {
    setModal({ kind: "channel", categoryId });
    setModalInput("");
    setModalAudience("AGENT");
    setModalMemberIds([]);
    setModalError(null);
    ensureMembersLoaded();
  }

  function openRenameModal(channel: Channel) {
    setModal({ kind: "renameChannel", channel });
    setModalInput(channel.name);
    setModalAudience(
      channel.restricted
        ? "SPECIFIC"
        : channel.minRole === "MANAGER"
          ? "MANAGER"
          : "AGENT",
    );
    setModalMemberIds(channel.memberIds ?? []);
    setModalError(null);
    ensureMembersLoaded();
  }

  function openArchiveModal(channel: Channel) {
    setModal({ kind: "archiveChannel", channel });
    setModalError(null);
  }

  async function submitModal() {
    if (!modal) return;
    setModalBusy(true);
    setModalError(null);

    if (modal.kind === "deleteMessage") {
      const res = await fetch(`/api/portal/chat/messages?id=${modal.id}`, {
        method: "DELETE",
      });
      if (!res.ok) {
        setModalError(await errorFrom(res, "Could not delete that message."));
        setModalBusy(false);
        return;
      }
      setMessages((prev) => prev.filter((m) => m.id !== modal.id));
      setPins((prev) => prev.filter((m) => m.id !== modal.id));
      closeModal();
      return;
    }

    if (modal.kind === "category") {
      const name = modalInput.trim();
      if (!name) {
        setModalBusy(false);
        return;
      }
      const res = await fetch("/api/portal/chat/categories", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ name }),
      });
      if (!res.ok) {
        setModalError(await errorFrom(res, "Could not create that category."));
        setModalBusy(false);
        return;
      }
      await loadRail();
      closeModal();
      return;
    }

    if (modal.kind === "channel") {
      const name = modalInput.trim();
      if (!name) {
        setModalBusy(false);
        return;
      }
      if (modalAudience === "SPECIFIC" && modalMemberIds.length === 0) {
        setModalError("Select at least one person.");
        setModalBusy(false);
        return;
      }
      const res = await fetch("/api/portal/chat/channels", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          name,
          categoryId: modal.categoryId,
          ...(modalAudience === "SPECIFIC"
            ? { restricted: true, memberIds: modalMemberIds }
            : { restricted: false, minRole: modalAudience }),
        }),
      });
      if (!res.ok) {
        setModalError(await errorFrom(res, "Could not create that channel."));
        setModalBusy(false);
        return;
      }
      const { channel } = (await res.json()) as { channel: Channel };
      await loadRail();
      selectChannel(channel.id);
      closeModal();
      return;
    }

    if (modal.kind === "renameChannel") {
      const name = modalInput.trim();
      if (!name) {
        setModalBusy(false);
        return;
      }
      if (modalAudience === "SPECIFIC" && modalMemberIds.length === 0) {
        setModalError("Select at least one person.");
        setModalBusy(false);
        return;
      }
      const res = await fetch(`/api/portal/chat/channels/${modal.channel.id}`, {
        method: "PATCH",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          name,
          ...(modalAudience === "SPECIFIC"
            ? { restricted: true, memberIds: modalMemberIds }
            : { restricted: false, minRole: modalAudience }),
        }),
      });
      if (!res.ok) {
        setModalError(await errorFrom(res, "Could not save that channel."));
        setModalBusy(false);
        return;
      }
      await loadRail();
      closeModal();
      return;
    }

    if (modal.kind === "archiveChannel") {
      const res = await fetch(`/api/portal/chat/channels/${modal.channel.id}`, {
        method: "DELETE",
      });
      if (!res.ok) {
        setModalError(await errorFrom(res, "Could not remove that channel."));
        setModalBusy(false);
        return;
      }
      setActiveId(null);
      await loadRail();
      closeModal();
    }
  }

  const active = channels.find((c) => c.id === activeId) ?? null;
  // A channel relaying GroupMe messages in — view-only for everyone but
  // admins, since nothing typed here would ever reach GroupMe anyway.
  const readOnly = Boolean(active?.groupMeLinked) && !canManage;

  // Highlights "@Name" for every name in the channel's own mention roster —
  // not just whoever this particular message actually tagged, so a plain
  // "@Dana, can you..." still reads clearly even if the sender typed it by
  // hand instead of picking it from the dropdown.
  function renderMessageBody(body: string) {
    if (!mentionable || mentionable.length === 0) return linkifyText(body);
    const names = [...mentionable]
      .sort((a, b) => b.name.length - a.name.length)
      .map((m) => m.name.replace(/[.*+?^${}()|[\]\\]/g, "\\$&"));
    const re = new RegExp(`@(?:${names.join("|")})\\b`, "g");
    const parts: React.ReactNode[] = [];
    let last = 0;
    let match: RegExpExecArray | null;
    while ((match = re.exec(body))) {
      if (match.index > last)
        parts.push(linkifyText(body.slice(last, match.index)));
      parts.push(
        <strong
          key={match.index}
          className="font-bold text-[var(--copper-metal)]"
        >
          {match[0]}
        </strong>,
      );
      last = match.index + match[0].length;
    }
    if (last < body.length) parts.push(linkifyText(body.slice(last)));
    return parts;
  }

  function messageRow(
    message: Message,
    prev: Message | undefined,
    inPinList: boolean,
  ) {
    const mentionsMe = message.mentionedUserIds?.includes(me);
    const newDay =
      !inPinList &&
      (!prev || dayLabel(prev.createdAt) !== dayLabel(message.createdAt));
    // Consecutive messages from one person in a short window read as one turn,
    // so only the first carries a name and a timestamp. Compares authorId
    // too, not just the displayed name — every admin shows as "Admin", so
    // two different admins posting back to back must not merge into one.
    const isGrouped =
      !inPinList &&
      !newDay &&
      prev?.authorId === message.authorId &&
      prev?.authorName === message.authorName &&
      new Date(message.createdAt).getTime() -
        new Date(prev.createdAt).getTime() <
        300_000;

    return (
      <div key={message.id}>
        {newDay && (
          <div className="my-4 flex items-center gap-3">
            <div className="h-px flex-1 bg-border" />
            <span className="font-condensed text-[11px] font-bold tracking-[0.16em] text-muted uppercase">
              {dayLabel(message.createdAt)}
            </span>
            <div className="h-px flex-1 bg-border" />
          </div>
        )}
        <div
          data-message-id={message.id}
          className={cn(
            "group relative flex items-start gap-2.5 rounded-md transition-colors",
            isGrouped ? "mt-0.5" : "mt-3",
            mentionsMe && "-mx-2 bg-copper/10 px-2 py-1",
            highlightId === message.id && "-mx-2 bg-copper/20 px-2 py-1",
          )}
        >
          <div className="w-8 shrink-0">
            {!isGrouped && (
              <MessageAvatar
                url={message.authorProfileImageUrl}
                name={message.authorName}
              />
            )}
          </div>
          <div className="min-w-0 flex-1">
            {!isGrouped && (
              <div className="flex items-baseline gap-2">
                <span className="font-condensed metal-copper-text text-sm font-extrabold tracking-wide uppercase">
                  {message.authorName}
                </span>
                <span className="text-xs text-muted">
                  {timeLabel(message.createdAt)}
                </span>
                {message.pinnedAt && !inPinList && (
                  <Pin className="h-3 w-3 text-[var(--copper-metal)]" />
                )}
              </div>
            )}

            {message.replyToId && (
              <button
                type="button"
                onClick={() => scrollToMessage(message.replyToId!)}
                className="mb-0.5 flex max-w-full items-center gap-1 text-left text-xs text-muted hover:text-[var(--copper-metal)]"
              >
                <CornerUpLeft className="h-3 w-3 shrink-0" />
                <span className="truncate">
                  <span className="font-semibold">
                    {message.replyToAuthorName}
                  </span>
                  {message.replyToPreview ? `: ${message.replyToPreview}` : ""}
                </span>
              </button>
            )}

            {editingId === message.id ? (
              <div className="mt-0.5">
                <textarea
                  autoFocus
                  value={editDraft}
                  onChange={(e) =>
                    setEditDraft(e.target.value.slice(0, CHAT_MESSAGE_MAX))
                  }
                  onFocus={(e) =>
                    e.currentTarget.setSelectionRange(
                      e.currentTarget.value.length,
                      e.currentTarget.value.length,
                    )
                  }
                  onKeyDown={(e) => {
                    if (e.key === "Enter" && !e.shiftKey) {
                      e.preventDefault();
                      saveEdit(message);
                    }
                    if (e.key === "Escape") {
                      e.preventDefault();
                      cancelEdit();
                    }
                  }}
                  rows={2}
                  className="max-h-40 w-full resize-none overflow-y-auto rounded-lg border-copper-focus-gradient bg-surface2 px-3 py-2 text-[15px] text-foreground focus:outline-none"
                />
                <div className="mt-1 flex items-center gap-3">
                  <button
                    type="button"
                    onClick={() => saveEdit(message)}
                    className="font-condensed text-xs font-bold tracking-[0.08em] text-[var(--copper-metal)] uppercase"
                  >
                    Save
                  </button>
                  <button
                    type="button"
                    onClick={cancelEdit}
                    className="font-condensed text-xs font-bold tracking-[0.08em] text-muted uppercase"
                  >
                    Cancel
                  </button>
                  <span className="text-xs text-muted">
                    Enter to save, Esc to cancel
                  </span>
                </div>
              </div>
            ) : (
              message.body && (
                <p className="whitespace-pre-wrap break-words text-[15px] leading-relaxed text-foreground">
                  {renderMessageBody(message.body)}
                  {message.editedAt && (
                    <span className="ml-1.5 text-xs text-muted">
                      (edited)
                    </span>
                  )}
                </p>
              )
            )}

            {message.imageUrl && (
              // eslint-disable-next-line @next/next/no-img-element
              <img
                src={message.imageUrl}
                alt=""
                onClick={() => setLightbox(message.imageUrl)}
                className="mt-1.5 max-h-72 max-w-full cursor-zoom-in rounded-lg border border-border object-contain"
              />
            )}

            {message.attachmentUrl && (
              <a
                href={message.attachmentUrl}
                target="_blank"
                rel="noreferrer"
                download={message.attachmentName ?? undefined}
                className="mt-1.5 flex max-w-xs items-center gap-2.5 rounded-lg border border-border bg-surface2 px-3 py-2.5 transition-colors hover:border-copper-gradient"
              >
                <FileText className="h-5 w-5 shrink-0 text-[var(--copper-metal)]" />
                <div className="min-w-0 flex-1">
                  <p className="truncate text-sm font-medium text-foreground">
                    {message.attachmentName}
                  </p>
                  {message.attachmentSize !== null && (
                    <p className="text-xs text-muted">
                      {formatFileSize(message.attachmentSize)}
                    </p>
                  )}
                </div>
                <Download className="h-4 w-4 shrink-0 text-muted" />
              </a>
            )}

            {message.reactions.length > 0 && (
              <div className="mt-1.5 flex flex-wrap gap-1.5">
                {message.reactions.map((r) => (
                  <button
                    key={r.emoji}
                    type="button"
                    onClick={() => react(message.id, r.emoji)}
                    className={cn(
                      "flex items-center gap-1 rounded-full border px-2 py-0.5 text-xs transition-colors",
                      r.mine
                        ? "border-copper-gradient bg-copper-gradient-15 text-foreground"
                        : "border-border bg-surface2 text-muted hover:border-copper-gradient",
                    )}
                  >
                    <span className="text-[13px] leading-none">{r.emoji}</span>
                    <span className="tabular-nums">{r.count}</span>
                  </button>
                ))}
              </div>
            )}
          </div>

          {/* Hover actions, pinned to the right of the row. */}
          <div className="absolute -top-2 right-0 hidden items-center gap-1 rounded-md border border-border bg-surface2 px-1.5 py-1 group-hover:flex">
            {!readOnly && (
              <button
                type="button"
                onClick={() => {
                  setReplyingTo(message);
                  draftInput.current?.focus();
                }}
                aria-label="Reply"
                className="text-muted hover:text-[var(--copper-metal)]"
              >
                <Reply className="h-3.5 w-3.5" />
              </button>
            )}
            <button
              type="button"
              onClick={() =>
                setPicker(picker === message.id ? null : message.id)
              }
              aria-label="Add reaction"
              className="text-muted hover:text-[var(--copper-metal)]"
            >
              <SmilePlus className="h-3.5 w-3.5" />
            </button>
            {canManage && (
              <button
                type="button"
                onClick={() => togglePin(message)}
                aria-label={message.pinnedAt ? "Unpin" : "Pin"}
                className={cn(
                  "hover:text-[var(--copper-metal)]",
                  message.pinnedAt
                    ? "text-[var(--copper-metal)]"
                    : "text-muted",
                )}
              >
                {message.pinnedAt ? (
                  <PinOff className="h-3.5 w-3.5" />
                ) : (
                  <Pin className="h-3.5 w-3.5" />
                )}
              </button>
            )}
            {message.authorId === me && (
              <button
                type="button"
                onClick={() => startEdit(message)}
                aria-label="Edit message"
                className="text-muted hover:text-[var(--copper-metal)]"
              >
                <Pencil className="h-3.5 w-3.5" />
              </button>
            )}
            {(message.authorId === me || canManage) && (
              <button
                type="button"
                onClick={() => openDeleteMessageModal(message.id)}
                aria-label="Delete message"
                className="text-muted hover:text-red-light"
              >
                <Trash2 className="h-3.5 w-3.5" />
              </button>
            )}
          </div>

          {picker === message.id && (
            <div className="absolute -top-9 right-0 z-10 flex gap-1 rounded-lg border border-border bg-surface2 px-2 py-1.5 shadow-lg">
              {CHAT_REACTIONS.map((emoji) => (
                <button
                  key={emoji}
                  type="button"
                  onClick={() => react(message.id, emoji)}
                  className="text-lg leading-none transition-transform hover:scale-125"
                >
                  {emoji}
                </button>
              ))}
            </div>
          )}
        </div>
      </div>
    );
  }

  return (
    <div className="grid gap-4 lg:grid-cols-[236px_minmax(0,1fr)]">
      {/* Rail ---------------------------------------------------------- */}
      <DndContext
        sensors={sensors}
        collisionDetection={closestCenter}
        onDragStart={handleDragStart}
        onDragOver={handleDragOver}
        onDragEnd={handleDragEnd}
      >
        <aside
          data-tour="chat-channel-list"
          className="rounded-[10px] border-copper-gradient glow-copper-gradient bg-surface p-3"
        >
          <div className="mb-2 flex items-center justify-between px-1">
            <p className="font-condensed text-[11px] font-extrabold tracking-[0.18em] text-muted uppercase">
              Channels
            </p>
            {canManage && (
              <div className="flex items-center gap-2">
                <button
                  type="button"
                  onClick={openCategoryModal}
                  className="font-condensed text-[10px] font-bold tracking-[0.1em] text-muted uppercase hover:metal-copper-text"
                >
                  + Category
                </button>
                <button
                  type="button"
                  onClick={() => openChannelModal(null)}
                  aria-label="New channel"
                  className="text-muted hover:text-[var(--copper-metal)]"
                >
                  <Plus className="h-4 w-4" />
                </button>
              </div>
            )}
          </div>

          <DroppableContainer id={LOOSE} className="min-h-[8px] space-y-1">
            <SortableContext
              items={containers[LOOSE].map((id) => `chan:${id}`)}
              strategy={verticalListSortingStrategy}
            >
              {containers[LOOSE].map((id) => {
                const channel = channelById.get(id);
                if (!channel) return null;
                return (
                  <SortableChannel
                    key={id}
                    channel={channel}
                    active={channel.id === activeId}
                    canManage={canManage}
                    onSelect={() => selectChannel(channel.id)}
                    onRename={() => openRenameModal(channel)}
                    onArchive={() => openArchiveModal(channel)}
                  />
                );
              })}
            </SortableContext>
          </DroppableContainer>

          <SortableContext
            items={categoryOrder.map((id) => `cat:${id}`)}
            strategy={verticalListSortingStrategy}
          >
            {categoryOrder.map((catId) => {
              const category = categories.find((c) => c.id === catId);
              if (!category) return null;
              const ids = containers[catId] ?? [];
              return (
                <SortableCategoryGroup
                  key={catId}
                  category={category}
                  canManage={canManage}
                  collapsed={collapsedCategories.has(catId)}
                  onToggleCollapsed={() => toggleCategoryCollapsed(catId)}
                  onAddChannel={() => openChannelModal(catId)}
                >
                  <DroppableContainer
                    id={catId}
                    className="min-h-[8px] space-y-1"
                  >
                    <SortableContext
                      items={ids.map((id) => `chan:${id}`)}
                      strategy={verticalListSortingStrategy}
                    >
                      {ids.map((id) => {
                        const channel = channelById.get(id);
                        if (!channel) return null;
                        return (
                          <SortableChannel
                            key={id}
                            channel={channel}
                            active={channel.id === activeId}
                            canManage={canManage}
                            onSelect={() => selectChannel(channel.id)}
                            onRename={() => openRenameModal(channel)}
                            onArchive={() => openArchiveModal(channel)}
                          />
                        );
                      })}
                    </SortableContext>
                  </DroppableContainer>
                </SortableCategoryGroup>
              );
            })}
          </SortableContext>

          {channels.length === 0 && (
            <p className="px-1 py-2 text-sm text-muted">No channels yet.</p>
          )}
        </aside>
      </DndContext>

      {/* Room ---------------------------------------------------------- */}
      {/* 118px accounts for everything above it (the fixed header, the
          divider, PageHeading's own margins/image height) — measured via a
          throwaway scratch route rather than guessed, so the box reaches
          down to the same ~32px bottom margin every other page's content
          ends on instead of stopping well short of it. */}
      <section className="flex h-[calc(100vh-118px)] min-h-[420px] flex-col rounded-[10px] border-copper-gradient glow-copper-gradient bg-surface">
        {active && (
          <header className="shrink-0 border-b-2 border-copper/25 px-5 py-3">
            <div className="flex items-start justify-between gap-4">
              <div className="min-w-0">
                <h2 className="font-condensed text-lg font-extrabold tracking-wide text-white uppercase">
                  {active.restricted || active.minRole !== "AGENT"
                    ? "🔒 "
                    : "#"}
                  {active.name}
                </h2>
                {active.topic && (
                  <p className="mt-0.5 text-sm text-muted">{active.topic}</p>
                )}
                {active.restricted ? (
                  <p className="mt-0.5 text-xs text-muted">
                    {active.memberIds
                      ? `Visible to ${active.memberIds.length} selected ${active.memberIds.length === 1 ? "person" : "people"} only.`
                      : "Visible to specific people only."}
                  </p>
                ) : (
                  active.minRole !== "AGENT" && (
                    <p className="mt-0.5 text-xs text-muted">
                      Visible to{" "}
                      {active.minRole === "MANAGER"
                        ? "managers and admins"
                        : "admins"}{" "}
                      only.
                    </p>
                  )
                )}
              </div>
              <div className="flex shrink-0 items-center gap-2">
                <button
                  type="button"
                  onClick={() => {
                    setShowSearch((v) => !v);
                    setShowPins(false);
                  }}
                  aria-label="Search this channel"
                  className={cn(
                    "font-condensed flex items-center gap-1.5 rounded-md border-[1.5px] px-3 py-1.5 text-xs font-bold tracking-[0.08em] uppercase transition-colors",
                    showSearch ? "toggle-pill-active" : "btn-metal-copper",
                  )}
                >
                  <Search className="h-3 w-3" />
                  Search
                </button>
                {pins.length > 0 && (
                  <button
                    type="button"
                    onClick={() => {
                      setShowPins((v) => !v);
                      setShowSearch(false);
                    }}
                    className={cn(
                      "font-condensed flex items-center gap-1.5 rounded-md border-[1.5px] px-3 py-1.5 text-xs font-bold tracking-[0.08em] uppercase transition-colors",
                      showPins ? "toggle-pill-active" : "btn-metal-copper",
                    )}
                  >
                    <Pin className="h-3 w-3" />
                    {pins.length} pinned
                  </button>
                )}
              </div>
            </div>
          </header>
        )}

        {showSearch && (
          <div className="max-h-72 shrink-0 overflow-y-auto border-b border-border bg-surface2/60 px-5 py-3">
            <input
              autoFocus
              value={searchQuery}
              onChange={(e) => setSearchQuery(e.target.value)}
              placeholder={active ? `Search #${active.name}` : "Search"}
              className="mb-2 w-full rounded-md border-copper-focus-gradient bg-surface px-3 py-2 text-sm text-foreground placeholder:text-muted focus:outline-none"
            />
            {searching && (
              <p className="text-sm text-muted">Searching…</p>
            )}
            {!searching && searchQuery.trim() && searchResults?.length === 0 && (
              <p className="text-sm text-muted">No messages found.</p>
            )}
            {!searching &&
              searchResults?.map((m) => messageRow(m, undefined, true))}
          </div>
        )}

        {showPins && (
          <div className="max-h-56 shrink-0 overflow-y-auto border-b border-border bg-surface2/60 px-5 py-3">
            <p className="font-condensed mb-2 text-[11px] font-extrabold tracking-[0.18em] text-muted uppercase">
              Pinned
            </p>
            {pins.map((m) => messageRow(m, undefined, true))}
          </div>
        )}

        <div
          ref={scroller}
          onScroll={(e) => {
            const el = e.currentTarget;
            atBottom.current =
              el.scrollHeight - el.scrollTop - el.clientHeight < 80;
          }}
          className="flex-1 space-y-1 overflow-y-auto px-5 py-4"
        >
          {messages.length === 0 && (
            <p className="text-sm text-muted">
              {readOnly
                ? "Nothing here yet. Messages posted in the linked GroupMe group will show up here automatically."
                : "Nothing here yet. Say something and it shows up for the whole team."}
            </p>
          )}
          {messages.map((m, i) => messageRow(m, messages[i - 1], false))}
        </div>

        {typingNames.length > 0 && (
          <p className="shrink-0 px-5 pb-1 text-xs text-muted italic">
            {typingNames.length === 1
              ? `${typingNames[0]} is typing...`
              : typingNames.length === 2
                ? `${typingNames[0]} and ${typingNames[1]} are typing...`
                : `${typingNames.slice(0, -1).join(", ")}, and ${typingNames.at(-1)} are typing...`}
          </p>
        )}

        <div className="shrink-0 border-t-2 border-copper/25 p-3">
          {readOnly ? (
            <p className="font-condensed px-1 py-2.5 text-center text-[11px] font-bold tracking-[0.1em] text-muted uppercase">
              View only — this channel relays messages from GroupMe
            </p>
          ) : (
            <>
              {replyingTo && (
                <div className="mb-2 flex items-center gap-2 rounded-lg border border-border bg-surface2 px-3 py-1.5">
                  <CornerUpLeft className="h-3.5 w-3.5 shrink-0 text-muted" />
                  <p className="min-w-0 flex-1 truncate text-xs text-muted">
                    Replying to{" "}
                    <span className="font-semibold text-foreground">
                      {replyingTo.authorName}
                    </span>
                    {replyingTo.body && `: ${replyingTo.body}`}
                  </p>
                  <button
                    type="button"
                    onClick={() => setReplyingTo(null)}
                    aria-label="Cancel reply"
                    className="shrink-0 text-muted hover:text-red-light"
                  >
                    <X className="h-3.5 w-3.5" />
                  </button>
                </div>
              )}
              {error && (
                <p className="mb-2 px-1 text-sm text-red-light">{error}</p>
              )}
              {pendingImage && (
                <div className="relative mb-2 inline-block">
                  {/* eslint-disable-next-line @next/next/no-img-element */}
                  <img
                    src={pendingImage.previewUrl}
                    alt=""
                    className="max-h-28 rounded-lg border border-border object-contain"
                  />
                  <button
                    type="button"
                    onClick={clearPendingImage}
                    aria-label="Remove image"
                    className="absolute -top-2 -right-2 flex h-5 w-5 items-center justify-center rounded-full bg-black text-white hover:bg-red-light"
                  >
                    <X className="h-3 w-3" />
                  </button>
                </div>
              )}
              {pendingFile && (
                <div className="mb-2 flex items-center gap-2 rounded-lg border border-border bg-surface2 px-3 py-2">
                  <FileText className="h-4 w-4 shrink-0 text-muted" />
                  <span className="min-w-0 flex-1 truncate text-sm text-foreground">
                    {pendingFile.name}
                  </span>
                  <span className="shrink-0 text-xs text-muted">
                    {formatFileSize(pendingFile.size)}
                  </span>
                  <button
                    type="button"
                    onClick={clearPendingFile}
                    aria-label="Remove file"
                    className="shrink-0 text-muted hover:text-red-light"
                  >
                    <X className="h-3.5 w-3.5" />
                  </button>
                </div>
              )}
              <div className="flex items-end gap-2">
                <input
                  ref={imageInput}
                  type="file"
                  accept={CHAT_IMAGE_TYPES.join(",")}
                  onChange={(e) => {
                    pickImage(e.target.files?.[0]);
                    e.target.value = "";
                  }}
                  className="hidden"
                />
                <button
                  type="button"
                  onClick={() => imageInput.current?.click()}
                  disabled={!active}
                  aria-label="Attach image"
                  className="flex h-[42px] w-[42px] shrink-0 items-center justify-center rounded-lg border border-border text-muted transition-colors hover:border-copper-gradient hover:text-[var(--copper-metal)] disabled:opacity-40"
                >
                  <ImagePlus className="h-4 w-4" />
                </button>
                <input
                  ref={fileInput}
                  type="file"
                  accept={CHAT_ATTACHMENT_TYPES.join(",")}
                  onChange={(e) => {
                    pickFile(e.target.files?.[0]);
                    e.target.value = "";
                  }}
                  className="hidden"
                />
                <button
                  type="button"
                  onClick={() => fileInput.current?.click()}
                  disabled={!active}
                  aria-label="Attach file"
                  className="flex h-[42px] w-[42px] shrink-0 items-center justify-center rounded-lg border border-border text-muted transition-colors hover:border-copper-gradient hover:text-[var(--copper-metal)] disabled:opacity-40"
                >
                  <Paperclip className="h-4 w-4" />
                </button>
                <div className="relative flex-1">
                  {mentionQuery !== null && mentionCandidates.length > 0 && (
                    <div className="absolute bottom-full left-0 mb-1 w-56 overflow-hidden rounded-lg border border-border bg-surface2 shadow-lg">
                      {mentionCandidates.map((person, i) => (
                        <button
                          key={person.id}
                          type="button"
                          onMouseDown={(e) => {
                            e.preventDefault();
                            pickMention(person);
                          }}
                          className={cn(
                            "block w-full px-3 py-2 text-left text-sm",
                            i === mentionActive
                              ? "bg-copper/20 text-white"
                              : "text-foreground hover:bg-surface3",
                          )}
                        >
                          {person.name}
                        </button>
                      ))}
                    </div>
                  )}
                  <textarea
                    ref={draftInput}
                    data-tour="chat-composer"
                    value={draft}
                    onChange={(e) => {
                      const value = e.target.value.slice(0, CHAT_MESSAGE_MAX);
                      setDraft(value);
                      const pos = e.target.selectionStart ?? value.length;
                      const match = MENTION_TRIGGER.exec(
                        value.slice(0, pos),
                      );
                      setMentionQuery(match ? match[1] : null);
                      setMentionActive(0);

                      const now = Date.now();
                      if (
                        value.trim() &&
                        now - lastTypingSentAt.current > 2_500
                      ) {
                        lastTypingSentAt.current = now;
                        realtimeChannelRef.current?.send({
                          type: "broadcast",
                          event: "typing",
                          payload: { userId: me, name: myName },
                        });
                      }
                    }}
                    onKeyDown={(e) => {
                      if (mentionQuery !== null && mentionCandidates.length > 0) {
                        if (e.key === "ArrowDown") {
                          e.preventDefault();
                          setMentionActive(
                            (i) => (i + 1) % mentionCandidates.length,
                          );
                          return;
                        }
                        if (e.key === "ArrowUp") {
                          e.preventDefault();
                          setMentionActive(
                            (i) =>
                              (i - 1 + mentionCandidates.length) %
                              mentionCandidates.length,
                          );
                          return;
                        }
                        if (e.key === "Enter" || e.key === "Tab") {
                          e.preventDefault();
                          pickMention(mentionCandidates[mentionActive]);
                          return;
                        }
                        if (e.key === "Escape") {
                          setMentionQuery(null);
                          return;
                        }
                      }
                      // Enter sends, Shift+Enter is a new line — the same as every
                      // chat anyone on the team has already used.
                      if (e.key === "Enter" && !e.shiftKey) {
                        e.preventDefault();
                        send();
                      }
                    }}
                    rows={1}
                    placeholder={
                      active ? `Message ${active.name}` : "Pick a channel"
                    }
                    disabled={!active}
                    className="max-h-40 min-h-[42px] w-full resize-none overflow-y-auto rounded-lg border-copper-focus-gradient bg-surface2 px-3 py-2.5 text-[15px] text-foreground placeholder:text-muted focus:outline-none"
                  />
                </div>
                <button
                  type="button"
                  onClick={send}
                  disabled={
                    (!draft.trim() && !pendingImage && !pendingFile) ||
                    sending ||
                    !active
                  }
                  aria-label="Send"
                  className="btn-metal-copper flex h-[42px] w-[42px] shrink-0 items-center justify-center rounded-lg transition-colors disabled:opacity-40"
                >
                  <Send className="h-4 w-4" />
                </button>
              </div>
            </>
          )}
        </div>
      </section>

      {lightbox && (
        <div
          className="fixed inset-0 z-50 flex items-center justify-center bg-black/85 p-4"
          onClick={() => setLightbox(null)}
        >
          {/* eslint-disable-next-line @next/next/no-img-element */}
          <img
            src={lightbox}
            alt=""
            className="max-h-full max-w-full rounded-lg object-contain"
          />
          <button
            type="button"
            onClick={() => setLightbox(null)}
            aria-label="Close"
            className="absolute top-4 right-4 flex h-9 w-9 items-center justify-center rounded-full bg-black/60 text-white hover:bg-black/80"
          >
            <X className="h-5 w-5" />
          </button>
        </div>
      )}

      {modal && (
        <div
          className="fixed inset-0 z-50 flex items-center justify-center bg-black/60 px-4"
          onClick={closeModal}
        >
          <div
            className="w-full max-w-sm rounded-[10px] border border-border bg-surface p-5"
            onClick={(e) => e.stopPropagation()}
          >
            {modal.kind === "category" && (
              <>
                <h3 className="font-condensed mb-3 text-sm font-extrabold tracking-[0.1em] text-white uppercase">
                  New category
                </h3>
                <input
                  autoFocus
                  value={modalInput}
                  onChange={(e) => setModalInput(e.target.value)}
                  onKeyDown={(e) => e.key === "Enter" && submitModal()}
                  placeholder="Category name"
                  className="w-full rounded-lg border-copper-focus-gradient bg-surface2 px-3 py-2 text-sm text-foreground placeholder:text-muted focus:outline-none"
                />
              </>
            )}

            {(modal.kind === "channel" || modal.kind === "renameChannel") && (
              <>
                <h3 className="font-condensed mb-3 text-sm font-extrabold tracking-[0.1em] text-white uppercase">
                  {modal.kind === "channel" ? "New channel" : "Edit channel"}
                </h3>
                <input
                  autoFocus
                  value={modalInput}
                  onChange={(e) => setModalInput(e.target.value)}
                  placeholder="Channel name"
                  className="mb-3 w-full rounded-lg border-copper-focus-gradient bg-surface2 px-3 py-2 text-sm text-foreground placeholder:text-muted focus:outline-none"
                />

                <p className="font-condensed mb-1.5 text-[10px] font-bold tracking-[0.14em] text-muted uppercase">
                  Who can see this channel
                </p>
                <div className="mb-3 flex flex-col gap-1.5 text-sm text-muted">
                  <label className="flex items-center gap-1.5">
                    <input
                      type="radio"
                      name="modalAudience"
                      checked={modalAudience === "AGENT"}
                      onChange={() => setModalAudience("AGENT")}
                    />
                    Everyone
                  </label>
                  <label className="flex items-center gap-1.5">
                    <input
                      type="radio"
                      name="modalAudience"
                      checked={modalAudience === "MANAGER"}
                      onChange={() => setModalAudience("MANAGER")}
                    />
                    Managers &amp; admins only
                  </label>
                  <label className="flex items-center gap-1.5">
                    <input
                      type="radio"
                      name="modalAudience"
                      checked={modalAudience === "SPECIFIC"}
                      onChange={() => setModalAudience("SPECIFIC")}
                    />
                    Specific people
                  </label>
                </div>

                {modalAudience === "SPECIFIC" && (
                  <div className="max-h-48 overflow-y-auto rounded-lg border border-border bg-surface2 p-2">
                    {members === null && (
                      <p className="px-1 py-1 text-sm text-muted">
                        Loading people…
                      </p>
                    )}
                    {members?.length === 0 && (
                      <p className="px-1 py-1 text-sm text-muted">
                        No one to pick from.
                      </p>
                    )}
                    {members?.map((person) => (
                      <label
                        key={person.id}
                        className="flex items-center gap-2 rounded-md px-1.5 py-1.5 text-sm text-foreground hover:bg-surface"
                      >
                        <input
                          type="checkbox"
                          checked={modalMemberIds.includes(person.id)}
                          onChange={() =>
                            setModalMemberIds((prev) =>
                              prev.includes(person.id)
                                ? prev.filter((id) => id !== person.id)
                                : [...prev, person.id],
                            )
                          }
                        />
                        <span className="truncate">{person.name}</span>
                        <span className="ml-auto text-xs text-muted">
                          {person.role}
                        </span>
                      </label>
                    ))}
                  </div>
                )}
              </>
            )}

            {modal.kind === "archiveChannel" && (
              <p className="text-sm text-foreground">
                Remove{" "}
                <span className="font-bold metal-copper-text">
                  #{modal.channel.name}
                </span>{" "}
                from the rail? Its messages are kept.
              </p>
            )}

            {modal.kind === "deleteMessage" && (
              <p className="text-sm text-foreground">
                Delete this message for everyone?
              </p>
            )}

            {modalError && (
              <p className="mt-2 text-sm text-red-light">{modalError}</p>
            )}

            <div className="mt-4 flex justify-end gap-2">
              <button
                type="button"
                onClick={closeModal}
                className="font-condensed rounded-md px-3 py-1.5 text-xs font-bold tracking-[0.08em] text-muted uppercase hover:text-foreground"
              >
                Cancel
              </button>
              <button
                type="button"
                onClick={submitModal}
                disabled={
                  modalBusy ||
                  (["category", "channel", "renameChannel"].includes(
                    modal.kind,
                  ) &&
                    !modalInput.trim()) ||
                  ((modal.kind === "channel" ||
                    modal.kind === "renameChannel") &&
                    modalAudience === "SPECIFIC" &&
                    modalMemberIds.length === 0)
                }
                className="btn-metal-copper font-condensed rounded-md px-3 py-1.5 text-xs font-bold tracking-[0.08em] uppercase transition-colors disabled:opacity-40"
              >
                {modal.kind === "archiveChannel" ||
                modal.kind === "deleteMessage"
                  ? "Delete"
                  : "Save"}
              </button>
            </div>
          </div>
        </div>
      )}
    </div>
  );
}
