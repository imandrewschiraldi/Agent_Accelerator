"use client";

import { useEffect, useMemo, useState } from "react";
import { useSearchParams } from "next/navigation";
import { Phone, Sparkles, Search } from "lucide-react";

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
  { key: "NEEDS_YOU", label: "Needs You" },
  { key: "ALL", label: "All" },
  { key: "INTERESTED", label: "Interested" },
  { key: "BOOKED", label: "Booked" },
  { key: "NEUTRAL", label: "Neutral" },
  { key: "LEADS", label: "Leads" },
];

// The mockup varies each avatar's gradient per contact (its own thread rows
// mix the default copper gradient with a couple of one-off overrides) —
// picked by a stable hash of the contact's id so it stays consistent
// across reloads instead of every contact looking identical.
const AVATAR_GRADIENTS = [
  "linear-gradient(135deg,#8c2c0c,#c66d35)",
  "linear-gradient(135deg,#34d399,#22d3ee)",
  "linear-gradient(135deg,#c66d35,#8c2c0c)",
  "linear-gradient(135deg,#f18c41,#8c2c0c)",
  "linear-gradient(135deg,#6366f1,#22d3ee)",
  "linear-gradient(135deg,#f87171,#f18c41)",
];

function avatarGradient(id: string) {
  let hash = 0;
  for (let i = 0; i < id.length; i++) hash = (hash * 31 + id.charCodeAt(i)) >>> 0;
  return AVATAR_GRADIENTS[hash % AVATAR_GRADIENTS.length];
}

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
    <div className="inbox-card">
      <div className="thread-list">
        <div className="thread-search">
          <Search width={14} height={14} color="var(--sm-text-faint)" strokeWidth={2} />
          <input
            value={query}
            onChange={(e) => setQuery(e.target.value)}
            placeholder="Search conversations..."
          />
        </div>
        <div className="thread-tabs">
          {TABS.map((t) => {
            const isNeedsYou = t.key === "NEEDS_YOU";
            const active = tab === t.key;
            return (
              <span
                key={t.key}
                className={`pill${active ? " active" : ""}`}
                style={isNeedsYou ? { color: "var(--sm-orange)", borderColor: "rgba(251,146,60,0.4)" } : undefined}
                onClick={() => setTab(t.key)}
              >
                {t.label}
                {isNeedsYou && needsYouCount > 0 ? ` ${needsYouCount}` : ""}
              </span>
            );
          })}
        </div>

        <div style={{ flex: 1, overflowY: "auto" }}>
          {filteredThreads.length === 0 && (
            <p style={{ padding: 16, fontSize: 13, color: "var(--sm-text-dim)" }}>No conversations yet.</p>
          )}
          {filteredThreads.map((t) => (
            <div
              key={t.contactId}
              className={`thread-row${selectedId === t.contactId ? " active" : ""}`}
              onClick={() => setSelectedId(t.contactId)}
            >
              <div className="avatar" style={{ width: 36, height: 36, fontSize: 12, background: avatarGradient(t.contactId) }}>
                {initials(t.firstName, t.lastName)}
              </div>
              <div style={{ flex: 1, minWidth: 0 }}>
                <div style={{ display: "flex", alignItems: "center", gap: 6, marginBottom: 2 }}>
                  <span style={{ fontWeight: 700, fontSize: 13 }}>
                    {t.firstName} {t.lastName}
                  </span>
                  {t.hasLead && <span className="lead-badge">Lead</span>}
                </div>
                <div
                  style={{
                    fontSize: 12,
                    color: "var(--sm-text-dim)",
                    whiteSpace: "nowrap",
                    overflow: "hidden",
                    textOverflow: "ellipsis",
                  }}
                >
                  {t.lastMessage?.body ?? ""}
                </div>
              </div>
              <div style={{ display: "flex", flexDirection: "column", alignItems: "flex-end", gap: 6 }}>
                {t.lastMessage && (
                  <span style={{ fontSize: 10.5, color: "var(--sm-text-faint)" }}>
                    {formatRelative(t.lastMessage.createdAt)}
                  </span>
                )}
                {t.awaitingReply && <span className="unread-dot" />}
              </div>
            </div>
          ))}
        </div>
      </div>

      <div className="conv-pane">
        {!detail ? (
          <p style={{ padding: 24, fontSize: 13, color: "var(--sm-text-dim)" }}>Select a conversation.</p>
        ) : (
          <>
            <div className="conv-head">
              <div style={{ display: "flex", alignItems: "center", gap: 12 }}>
                <div className="avatar" style={{ width: 38, height: 38, fontSize: 13, background: avatarGradient(detail.id) }}>
                  {initials(detail.firstName, detail.lastName)}
                </div>
                <div>
                  <div style={{ fontWeight: 700, fontSize: 14.5 }}>
                    {detail.firstName} {detail.lastName}
                    {detail.leadId && (
                      <span className="lead-badge" style={{ marginLeft: 6 }}>
                        Lead
                      </span>
                    )}
                  </div>
                  <div style={{ fontSize: 11.5, color: "var(--sm-text-dim)" }}>
                    {detail.state ?? ""}
                    {detail.leadId && (
                      <>
                        {detail.state ? " · " : ""}
                        <a href={`/agent/leads/${detail.leadId}`} style={{ textDecoration: "underline" }}>
                          In Leads
                        </a>
                      </>
                    )}
                    {phone && (
                      <>
                        {" · "}
                        <a href={`tel:${phone}`} style={{ textDecoration: "underline" }}>
                          <Phone style={{ display: "inline", verticalAlign: -2 }} width={11} height={11} /> Call
                        </a>
                      </>
                    )}
                  </div>
                </div>
              </div>
              <div style={{ display: "flex", alignItems: "center", gap: 8 }}>
                <select
                  className="field-sm"
                  value={detail.sentimentTag}
                  onChange={(e) => markSentiment(e.target.value)}
                >
                  <option value="">Mark as...</option>
                  {SENTIMENT_OPTIONS.map((s) => (
                    <option key={s} value={s}>
                      {s}
                    </option>
                  ))}
                </select>
                <a
                  href="#"
                  onClick={(e) => {
                    e.preventDefault();
                    optOut();
                  }}
                  style={{ fontSize: 11.5, color: "var(--sm-text-faint)", textDecoration: "underline" }}
                >
                  Opt them out
                </a>
              </div>
            </div>

            {detail.aiSummary && (
              <div className="ai-summary">
                <strong style={{ display: "inline-flex", alignItems: "center", gap: 5 }}>
                  <Sparkles width={12} height={12} /> AI summary
                </strong>{" "}
                — {detail.aiSummary}
              </div>
            )}

            <div className="conv-body">
              {detail.communications.map((c, i) => {
                const prev = detail.communications[i - 1];
                const showDateSep = !prev || !sameDay(prev.createdAt, c.createdAt);
                return (
                  <div key={c.id}>
                    {showDateSep && (
                      <p style={{ margin: "12px 0", textAlign: "center", fontSize: 11, fontWeight: 600, color: "var(--sm-text-faint)" }}>
                        {formatDay(c.createdAt)}
                      </p>
                    )}
                    <div className={`msg-row ${c.direction === "OUTBOUND" ? "out" : "in"}`}>
                      <div className="msg-bubble">{c.body}</div>
                      <div className="msg-meta">
                        {c.aiGenerated && "AI reply · "}
                        {formatTime(c.createdAt)}
                        {c.direction === "OUTBOUND" && ` · ${STATUS_LABELS[c.status] ?? c.status}`}
                      </div>
                    </div>
                  </div>
                );
              })}
            </div>

            <div className="reply-bar">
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
              />
              <button type="button" className="btn btn-primary btn-sm" onClick={sendReply} disabled={sending || !reply.trim()}>
                Send
              </button>
            </div>
          </>
        )}
      </div>
    </div>
  );
}
