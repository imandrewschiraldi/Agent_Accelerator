"use client";

import { useEffect, useMemo, useState } from "react";
import { useSearchParams } from "next/navigation";
import { Phone, ExternalLink, Sparkles, Search } from "lucide-react";
import { cn } from "@/lib/cn";
import { Button } from "@/components/ui/Button";

type ThreadRow = {
  contactId: string;
  firstName: string;
  lastName: string;
  phone: string | null;
  state: string | null;
  sentimentTag: string;
  aiPaused: boolean;
  hasLead: boolean;
  lastMessage: { body: string; direction: "INBOUND" | "OUTBOUND"; createdAt: string } | null;
  awaitingReply: boolean;
};

type Communication = {
  id: string;
  direction: "INBOUND" | "OUTBOUND";
  body: string;
  aiGenerated: boolean;
  status: string;
  createdAt: string;
};

type ThreadDetail = {
  id: string;
  firstName: string;
  lastName: string;
  sentimentTag: string;
  aiSummary: string | null;
  leadId: string | null;
  state: string | null;
  phones: { phoneE164: string }[];
  communications: Communication[];
};

const SENTIMENT_OPTIONS = ["NEW", "POSITIVE", "INTERESTED", "NEUTRAL", "NEGATIVE", "BOOKED"];

type TabKey = "INTERESTED" | "ALL" | "BOOKED" | "NEUTRAL" | "LEADS" | "NEEDS_YOU";

// "Needs You" leads, as the one tab that's always worth a glance even when
// collapsed into the row with the others.
const TABS: { key: TabKey; label: string }[] = [
  { key: "NEEDS_YOU", label: "Needs You" },
  { key: "ALL", label: "All" },
  { key: "INTERESTED", label: "Interested" },
  { key: "BOOKED", label: "Booked" },
  { key: "NEUTRAL", label: "Neutral" },
  { key: "LEADS", label: "Leads" },
];

// A small fixed palette of the app's own metal-surface gradients, picked
// per contact by a stable hash of their id — gives each row/avatar a
// distinct but consistent color across reloads, instead of every contact
// looking identical. Red is left out (reserved for danger/error states
// elsewhere in the app).
const AVATAR_PALETTE = [
  "metal-copper-surface",
  "metal-green-surface",
  "metal-teal-surface",
  "metal-gold-surface",
  "metal-blue-surface",
  "metal-amber-surface",
  "metal-gray-surface",
] as const;

function avatarClass(id: string) {
  let hash = 0;
  for (let i = 0; i < id.length; i++) hash = (hash * 31 + id.charCodeAt(i)) >>> 0;
  return AVATAR_PALETTE[hash % AVATAR_PALETTE.length];
}

// A short relative stamp ("2m", "14m", "1h", "3d") for the thread list —
// the full day/time (formatDay/formatTime below) is for the conversation
// pane itself, where the extra precision is worth the space.
function formatRelative(iso: string) {
  const minutes = Math.round((Date.now() - new Date(iso).getTime()) / 60000);
  if (minutes < 1) return "now";
  if (minutes < 60) return `${minutes}m`;
  const hours = Math.round(minutes / 60);
  if (hours < 24) return `${hours}h`;
  return `${Math.round(hours / 24)}d`;
}

// Sendblue's own status string (see Communication.status in schema.prisma)
// collapsed to the handful of plain-English words an agent actually needs —
// anything not listed here (a status Sendblue adds later) just renders as-is.
const STATUS_LABELS: Record<string, string> = {
  DELIVERED: "Delivered",
  SUCCESS: "Delivered",
  SENT: "Sent",
  ACCEPTED: "Sent",
  QUEUED: "Sending…",
  PENDING: "Sending…",
  REGISTERED: "Sending…",
  RECEIVED: "Received",
  ERROR: "Failed",
  DECLINED: "Failed",
};

function initials(firstName: string, lastName: string) {
  return `${firstName[0] ?? ""}${lastName[0] ?? ""}`.toUpperCase();
}

function formatTime(iso: string) {
  return new Date(iso).toLocaleTimeString("en-US", { hour: "numeric", minute: "2-digit" });
}

function formatDay(iso: string) {
  return new Date(iso).toLocaleDateString("en-US", { weekday: "long", month: "short", day: "numeric" });
}

function sameDay(a: string, b: string) {
  return new Date(a).toDateString() === new Date(b).toDateString();
}

export function OutboundInbox() {
  const searchParams = useSearchParams();
  const needsHumanOnly = searchParams.get("filter") === "needs_human";

  const [threads, setThreads] = useState<ThreadRow[]>([]);
  const [selectedId, setSelectedId] = useState<string | null>(null);
  const [detail, setDetail] = useState<ThreadDetail | null>(null);
  const [reply, setReply] = useState("");
  const [sending, setSending] = useState(false);
  const [query, setQuery] = useState("");
  const [tab, setTab] = useState<TabKey>(needsHumanOnly ? "NEEDS_YOU" : "ALL");

  function loadThreads() {
    fetch("/api/agent/outbound/threads")
      .then((res) => (res.ok ? res.json() : null))
      .then((json) => {
        if (!json) return;
        setThreads(json.threads);
        setSelectedId((prev) => prev ?? json.threads[0]?.contactId ?? null);
      });
  }

  function loadDetail(contactId: string) {
    fetch(`/api/agent/outbound/threads/${contactId}`)
      .then((res) => (res.ok ? res.json() : null))
      .then((json) => json && setDetail(json.contact));
  }

  useEffect(() => {
    loadThreads();
  }, []);

  useEffect(() => {
    if (!selectedId) return;
    loadDetail(selectedId);
  }, [selectedId]);

  const filteredThreads = useMemo(() => {
    const q = query.trim().toLowerCase();
    return threads.filter((t) => {
      if (tab === "INTERESTED" && t.sentimentTag !== "INTERESTED" && t.sentimentTag !== "POSITIVE") return false;
      if (tab === "BOOKED" && t.sentimentTag !== "BOOKED") return false;
      if (tab === "NEUTRAL" && t.sentimentTag !== "NEUTRAL") return false;
      if (tab === "LEADS" && !t.hasLead) return false;
      if (tab === "NEEDS_YOU" && !t.aiPaused) return false;
      if (q) {
        const name = `${t.firstName} ${t.lastName}`.toLowerCase();
        const phone = (t.phone ?? "").toLowerCase();
        if (!name.includes(q) && !phone.includes(q)) return false;
      }
      return true;
    });
  }, [threads, tab, query]);

  async function sendReply() {
    if (!selectedId || !reply.trim()) return;
    setSending(true);
    try {
      await fetch(`/api/agent/outbound/threads/${selectedId}/reply`, {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ body: reply.trim() }),
      });
      setReply("");
      loadDetail(selectedId);
    } finally {
      setSending(false);
    }
  }

  async function markSentiment(value: string) {
    if (!selectedId) return;
    await fetch(`/api/agent/outbound/threads/${selectedId}/mark`, {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({ sentimentTag: value }),
    });
    setDetail((d) => (d ? { ...d, sentimentTag: value } : d));
    loadThreads();
  }

  async function optOut() {
    if (!selectedId) return;
    if (!confirm("Opt this contact out? They will never be texted again.")) return;
    await fetch(`/api/agent/outbound/threads/${selectedId}/opt-out`, { method: "POST" });
    loadThreads();
  }

  const phone = detail?.phones[0]?.phoneE164;
  const needsYouCount = threads.filter((t) => t.aiPaused).length;

  return (
    <div className="flex h-[calc(100vh-220px)] overflow-hidden rounded-[10px] border-[1.5px] border-border bg-surface">
      <div className="flex w-80 shrink-0 flex-col border-r border-border">
        <div className="px-5 pt-5 pb-3">
          <div className="relative flex items-center gap-2 rounded-[11px] border border-border bg-surface2 px-3 py-2">
            <Search className="h-3.5 w-3.5 shrink-0 text-muted" />
            <input
              value={query}
              onChange={(e) => setQuery(e.target.value)}
              placeholder="Search conversations..."
              className="w-full bg-transparent text-[13px] text-foreground placeholder:text-muted focus:outline-none"
            />
          </div>
        </div>

        <div className="flex flex-wrap items-center gap-1.5 border-b border-border px-5 pb-3.5">
          {TABS.map((t) => {
            const isNeedsYou = t.key === "NEEDS_YOU";
            const active = tab === t.key;
            return (
              <button
                key={t.key}
                type="button"
                onClick={() => setTab(t.key)}
                className={cn(
                  "inline-flex items-center gap-1 rounded-full border px-2.5 py-1 text-[11.5px] font-semibold transition-colors",
                  isNeedsYou
                    ? active
                      ? "border-copper-dim-gradient bg-copper-gradient-15 text-copper"
                      : "border-copper-dim-gradient text-copper hover:bg-copper-gradient-08"
                    : active
                      ? "border-white/30 bg-white/10 text-foreground"
                      : "border-border bg-surface2 text-muted hover:text-foreground",
                )}
              >
                {t.label}
                {isNeedsYou && needsYouCount > 0 && <span>{needsYouCount}</span>}
              </button>
            );
          })}
        </div>

        <div className="flex-1 overflow-y-auto">
          {filteredThreads.length === 0 && (
            <p className="p-4 text-sm text-muted">No conversations yet.</p>
          )}
          {filteredThreads.map((t) => (
            <button
              key={t.contactId}
              type="button"
              onClick={() => setSelectedId(t.contactId)}
              className={cn(
                "flex w-full items-center gap-2.5 border-b border-border px-5 py-3 text-left transition-colors",
                selectedId === t.contactId ? "bg-copper-gradient-08" : "hover:bg-surface2",
              )}
            >
              <span
                className={cn(
                  "flex h-9 w-9 shrink-0 items-center justify-center rounded-full text-[12px] font-bold text-black",
                  avatarClass(t.contactId),
                )}
              >
                {initials(t.firstName, t.lastName)}
              </span>
              <span className="min-w-0 flex-1">
                <span className="flex items-center justify-between gap-2">
                  <span className="flex min-w-0 items-center gap-1.5">
                    <span className="truncate text-sm font-semibold text-white">
                      {t.firstName} {t.lastName}
                    </span>
                    {t.hasLead && (
                      <span className="shrink-0 rounded-full border border-emerald-500/30 bg-emerald-600/20 px-1.5 py-0.5 text-[10px] font-bold text-emerald-400">
                        Lead
                      </span>
                    )}
                  </span>
                  <span className="flex shrink-0 flex-col items-end gap-1.5">
                    {t.lastMessage && (
                      <span className="text-[10px] text-muted">{formatRelative(t.lastMessage.createdAt)}</span>
                    )}
                    {t.awaitingReply && <span className="h-2 w-2 shrink-0 rounded-full metal-copper-surface" />}
                  </span>
                </span>
                <span className="block truncate text-xs text-muted">{t.lastMessage?.body ?? ""}</span>
              </span>
            </button>
          ))}
        </div>
      </div>

      <div className="flex min-w-0 flex-1 flex-col">
        {!detail ? (
          <p className="p-6 text-sm text-muted">Select a conversation.</p>
        ) : (
          <>
            <div className="flex flex-wrap items-center justify-between gap-3 border-b border-border px-6 py-4">
              <div className="flex min-w-0 items-center gap-3">
                <span
                  className={cn(
                    "flex h-9 w-9 shrink-0 items-center justify-center rounded-full text-sm font-bold text-black",
                    avatarClass(detail.id),
                  )}
                >
                  {initials(detail.firstName, detail.lastName)}
                </span>
                <span className="min-w-0">
                    <span className="flex items-center gap-1.5">
                      <span className="truncate text-sm font-bold text-white">
                        {detail.firstName} {detail.lastName}
                      </span>
                      {detail.leadId && (
                        <span className="shrink-0 rounded-full bg-emerald-600/20 px-1.5 py-0.5 text-[10px] font-bold text-emerald-400">
                          Lead
                        </span>
                      )}
                    </span>
                    <span className="block truncate text-xs text-muted">
                      {phone}
                      {detail.state ? ` · ${detail.state}` : ""}
                    </span>
                  </span>
                </div>
                <div className="flex shrink-0 items-center gap-2">
                  <select
                    value={detail.sentimentTag}
                    onChange={(e) => markSentiment(e.target.value)}
                    className="rounded-lg border border-border bg-input-bg px-2.5 py-1.5 text-[11px] font-semibold text-foreground focus:border-copper-dim-gradient focus:outline-none"
                  >
                    {SENTIMENT_OPTIONS.map((s) => (
                      <option key={s} value={s}>
                        Mark as {s}
                      </option>
                    ))}
                  </select>
                  {detail.leadId && (
                    <a
                      href={`/agent/leads/${detail.leadId}`}
                      className="inline-flex items-center gap-1 rounded-lg border border-border px-2.5 py-1.5 text-[11px] font-semibold text-muted transition-colors hover:border-copper-dim-gradient hover:text-foreground"
                    >
                      <ExternalLink className="h-3 w-3" />
                      In Leads
                    </a>
                  )}
                  {phone && (
                    <a
                      href={`tel:${phone}`}
                      className="inline-flex items-center gap-1 rounded-lg border border-border px-2.5 py-1.5 text-[11px] font-semibold text-muted transition-colors hover:border-copper-dim-gradient hover:text-foreground"
                    >
                      <Phone className="h-3 w-3" />
                      Call
                    </a>
                  )}
                </div>
              </div>

              {detail.aiSummary && (
                <div className="mx-6 mt-4 flex items-start gap-2 rounded-2xl border border-white/10 bg-copper-gradient-08 px-4 py-3 text-xs text-muted">
                  <Sparkles className="mt-0.5 h-3.5 w-3.5 shrink-0 text-[var(--copper-metal)]" />
                  <span>
                    <span className="font-semibold text-foreground">AI summary: </span>
                    {detail.aiSummary}
                  </span>
                </div>
              )}

              <div className="flex-1 space-y-1 overflow-y-auto px-6 py-5">
                {detail.communications.map((c, i) => {
                  const prev = detail.communications[i - 1];
                  const showDateSep = !prev || !sameDay(prev.createdAt, c.createdAt);
                  return (
                    <div key={c.id}>
                      {showDateSep && (
                        <p className="my-3 text-center text-[11px] font-semibold text-muted">
                          {formatDay(c.createdAt)}
                        </p>
                      )}
                      <div className={cn("flex", c.direction === "OUTBOUND" ? "justify-end" : "justify-start")}>
                        <div className="flex max-w-[62%] flex-col gap-1 py-1.5">
                          <div
                            className={cn(
                              "px-3.5 py-2.5 text-sm leading-relaxed",
                              c.direction === "OUTBOUND"
                                ? "metal-copper-surface rounded-2xl rounded-br-[4px] text-black"
                                : "rounded-2xl rounded-bl-[4px] border border-border bg-surface2 text-foreground",
                            )}
                          >
                            <p>{c.body}</p>
                          </div>
                          <p
                            className={cn(
                              "px-0.5 text-[10px] text-muted",
                              c.direction === "OUTBOUND" ? "text-right" : "text-left",
                            )}
                          >
                            {c.aiGenerated && <span className="font-semibold">AI reply · </span>}
                            {formatTime(c.createdAt)}
                            {c.direction === "OUTBOUND" && ` · ${STATUS_LABELS[c.status] ?? c.status}`}
                          </p>
                        </div>
                      </div>
                    </div>
                  );
                })}
              </div>

              <div className="mx-6 mb-5">
                <div className="flex items-end gap-2.5 rounded-2xl border border-border bg-surface2 px-3.5 py-3">
                  <textarea
                    value={reply}
                    onChange={(e) => setReply(e.target.value)}
                    onKeyDown={(e) => {
                      if (e.key === "Enter" && !e.shiftKey) {
                        e.preventDefault();
                        sendReply();
                      }
                    }}
                    placeholder="Type a reply... (Enter to send)"
                    rows={1}
                    className="max-h-20 min-h-[20px] w-full resize-none bg-transparent text-sm text-foreground placeholder:text-muted focus:outline-none"
                  />
                  <Button onClick={sendReply} disabled={sending || !reply.trim()}>
                    Send
                  </Button>
                </div>
                <button
                  type="button"
                  onClick={optOut}
                  className="mt-1.5 text-[11px] text-muted underline-offset-2 hover:text-foreground hover:underline"
                >
                  Opt them out
                </button>
              </div>
            </>
          )}
        </div>
      </div>
  );
}
