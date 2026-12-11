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

const TABS: { key: TabKey; label: string }[] = [
  { key: "INTERESTED", label: "Interested" },
  { key: "ALL", label: "All" },
  { key: "BOOKED", label: "Booked" },
  { key: "NEUTRAL", label: "Neutral" },
  { key: "LEADS", label: "Leads" },
  { key: "NEEDS_YOU", label: "Needs You" },
];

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

  return (
    <div className="flex h-[calc(100vh-220px)] flex-col gap-3">
      <div className="flex flex-wrap items-center gap-1.5">
        {TABS.map((t) => (
          <button
            key={t.key}
            type="button"
            onClick={() => setTab(t.key)}
            className={cn(
              "rounded-lg px-3 py-1.5 text-[12px] font-semibold transition-colors",
              tab === t.key
                ? "bg-copper-gradient-12 text-white"
                : "text-muted hover:bg-copper-gradient-08 hover:text-foreground",
            )}
          >
            {t.label}
          </button>
        ))}
      </div>

      <div className="flex min-h-0 flex-1 gap-4">
        <div className="flex w-72 shrink-0 flex-col overflow-hidden rounded-[10px] border-[1.5px] border-border bg-surface">
          <div className="relative border-b border-border p-2">
            <Search className="pointer-events-none absolute top-1/2 left-4.5 h-3.5 w-3.5 -translate-y-1/2 text-muted" />
            <input
              value={query}
              onChange={(e) => setQuery(e.target.value)}
              placeholder="Search name or number"
              className="w-full rounded-lg border border-border bg-input-bg py-1.5 pr-3 pl-8 text-[13px] text-foreground placeholder:text-muted focus:border-copper-dim-gradient focus:outline-none"
            />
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
                  "flex w-full flex-col gap-0.5 border-b border-border px-4 py-3 text-left transition-colors",
                  selectedId === t.contactId ? "bg-copper-gradient-08" : "hover:bg-surface2",
                )}
              >
                <span className="flex items-center justify-between gap-2">
                  <span className="flex min-w-0 items-center gap-1.5">
                    <span className="truncate text-sm font-semibold text-white">
                      {t.firstName} {t.lastName}
                    </span>
                    {t.hasLead && (
                      <span className="shrink-0 rounded-full bg-emerald-600/20 px-1.5 py-0.5 text-[10px] font-bold text-emerald-400">
                        Lead
                      </span>
                    )}
                  </span>
                  <span className="flex shrink-0 items-center gap-1.5">
                    {t.lastMessage && (
                      <span className="text-[10px] text-muted">{formatDay(t.lastMessage.createdAt)}</span>
                    )}
                    {t.awaitingReply && <span className="h-2 w-2 shrink-0 rounded-full metal-copper-surface" />}
                  </span>
                </span>
                <span className="truncate text-xs text-muted">{t.lastMessage?.body ?? ""}</span>
              </button>
            ))}
          </div>
        </div>

        <div className="flex min-w-0 flex-1 flex-col rounded-[10px] border-[1.5px] border-border bg-surface">
          {!detail ? (
            <p className="p-6 text-sm text-muted">Select a conversation.</p>
          ) : (
            <>
              <div className="flex flex-wrap items-center justify-between gap-3 border-b border-border px-5 py-3">
                <div className="flex min-w-0 items-center gap-3">
                  <span className="flex h-9 w-9 shrink-0 items-center justify-center rounded-full metal-copper-surface text-sm font-bold text-black">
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
                <div className="mx-5 mt-3 flex items-start gap-2 rounded-lg border border-border bg-surface2 px-3 py-2 text-xs text-muted">
                  <Sparkles className="mt-0.5 h-3.5 w-3.5 shrink-0 text-[var(--copper-metal)]" />
                  <span>
                    <span className="font-semibold text-foreground">AI summary: </span>
                    {detail.aiSummary}
                  </span>
                </div>
              )}

              <div className="flex-1 space-y-1 overflow-y-auto p-5">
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
                        <div className="flex max-w-md flex-col gap-1 py-1.5">
                          <div
                            className={cn(
                              "rounded-2xl px-4 py-2 text-sm",
                              c.direction === "OUTBOUND"
                                ? "bg-copper-gradient-12 text-white"
                                : "bg-surface2 text-foreground",
                            )}
                          >
                            <p>{c.body}</p>
                          </div>
                          <p
                            className={cn(
                              "text-[10px] text-muted",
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

              <div className="border-t border-border p-4">
                <div className="flex items-end gap-2">
                  <textarea
                    value={reply}
                    onChange={(e) => setReply(e.target.value)}
                    onKeyDown={(e) => {
                      if (e.key === "Enter" && !e.shiftKey) {
                        e.preventDefault();
                        sendReply();
                      }
                    }}
                    placeholder="Write a text. Enter sends, Shift+Enter for a new line."
                    rows={1}
                    className="w-full resize-none rounded-lg border border-border bg-input-bg px-3 py-2 text-sm text-foreground placeholder:text-muted focus:border-copper-dim-gradient focus:outline-none"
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
    </div>
  );
}
