"use client";

import { useEffect, useState } from "react";
import { useSearchParams } from "next/navigation";
import { cn } from "@/lib/cn";
import { Button } from "@/components/ui/Button";
import { Select } from "@/components/ui/Input";

type ThreadRow = {
  contactId: string;
  firstName: string;
  lastName: string;
  sentimentTag: string;
  aiPaused: boolean;
  lastMessage: { body: string; direction: "INBOUND" | "OUTBOUND"; createdAt: string } | null;
  awaitingReply: boolean;
};

type Communication = {
  id: string;
  direction: "INBOUND" | "OUTBOUND";
  body: string;
  aiGenerated: boolean;
  createdAt: string;
};

type ThreadDetail = {
  id: string;
  firstName: string;
  lastName: string;
  sentimentTag: string;
  aiPaused: boolean;
  communications: Communication[];
};

const SENTIMENT_OPTIONS = ["NEW", "POSITIVE", "INTERESTED", "NEUTRAL", "NEGATIVE", "BOOKED"];

export function OutboundInbox() {
  const searchParams = useSearchParams();
  const needsHumanOnly = searchParams.get("filter") === "needs_human";

  const [threads, setThreads] = useState<ThreadRow[]>([]);
  const [selectedId, setSelectedId] = useState<string | null>(null);
  const [detail, setDetail] = useState<ThreadDetail | null>(null);
  const [reply, setReply] = useState("");
  const [sending, setSending] = useState(false);

  function loadThreads() {
    const qs = needsHumanOnly ? "?filter=needs_human" : "";
    fetch(`/api/agent/outbound/threads${qs}`)
      .then((res) => (res.ok ? res.json() : null))
      .then((json) => {
        if (!json) return;
        setThreads(json.threads);
        if (!selectedId && json.threads[0]) setSelectedId(json.threads[0].contactId);
      });
  }

  useEffect(() => {
    loadThreads();
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [needsHumanOnly]);

  useEffect(() => {
    if (!selectedId) return;
    fetch(`/api/agent/outbound/threads/${selectedId}`)
      .then((res) => (res.ok ? res.json() : null))
      .then((json) => json && setDetail(json.contact));
  }, [selectedId]);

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
  }

  async function optOut() {
    if (!selectedId) return;
    if (!confirm("Opt this contact out? They will never be texted again.")) return;
    await fetch(`/api/agent/outbound/threads/${selectedId}/opt-out`, { method: "POST" });
    loadThreads();
  }

  return (
    <div className="flex h-[calc(100vh-220px)] gap-4">
      <div className="w-72 shrink-0 overflow-y-auto rounded-[10px] border-[1.5px] border-border bg-surface">
        {threads.length === 0 && <p className="p-4 text-sm text-muted">No conversations yet.</p>}
        {threads.map((t) => (
          <button
            key={t.contactId}
            type="button"
            onClick={() => setSelectedId(t.contactId)}
            className={cn(
              "flex w-full flex-col gap-0.5 border-b border-border px-4 py-3 text-left transition-colors",
              selectedId === t.contactId ? "bg-copper-gradient-08" : "hover:bg-surface2",
            )}
          >
            <span className="flex items-center justify-between">
              <span className="text-sm font-semibold text-white">
                {t.firstName} {t.lastName}
              </span>
              {t.awaitingReply && <span className="h-2 w-2 shrink-0 rounded-full metal-copper-surface" />}
            </span>
            <span className="truncate text-xs text-muted">{t.lastMessage?.body ?? ""}</span>
          </button>
        ))}
      </div>

      <div className="flex min-w-0 flex-1 flex-col rounded-[10px] border-[1.5px] border-border bg-surface">
        {!detail ? (
          <p className="p-6 text-sm text-muted">Select a conversation.</p>
        ) : (
          <>
            <div className="flex items-center justify-between border-b border-border px-5 py-3">
              <span className="text-sm font-bold text-white">
                {detail.firstName} {detail.lastName}
              </span>
              <div className="flex items-center gap-2">
                <Select
                  value={detail.sentimentTag}
                  onChange={(e) => markSentiment(e.target.value)}
                  className="w-36 py-1 text-xs"
                >
                  {SENTIMENT_OPTIONS.map((s) => (
                    <option key={s} value={s}>
                      {s}
                    </option>
                  ))}
                </Select>
                <Button variant="danger" onClick={optOut} className="px-3 py-1.5 text-[11px]">
                  Opt Out
                </Button>
              </div>
            </div>

            <div className="flex-1 space-y-3 overflow-y-auto p-5">
              {detail.communications.map((c) => (
                <div key={c.id} className={cn("flex", c.direction === "OUTBOUND" ? "justify-end" : "justify-start")}>
                  <div
                    className={cn(
                      "max-w-md rounded-2xl px-4 py-2 text-sm",
                      c.direction === "OUTBOUND" ? "bg-copper-gradient-12 text-white" : "bg-surface2 text-foreground",
                    )}
                  >
                    {c.aiGenerated && (
                      <p className="mb-1 text-[10px] font-bold tracking-[0.08em] text-muted uppercase">AI reply</p>
                    )}
                    <p>{c.body}</p>
                  </div>
                </div>
              ))}
            </div>

            <div className="flex items-center gap-2 border-t border-border p-4">
              <input
                value={reply}
                onChange={(e) => setReply(e.target.value)}
                onKeyDown={(e) => e.key === "Enter" && sendReply()}
                placeholder="Type a reply…"
                className="w-full rounded-lg border border-border bg-input-bg px-3 py-2 text-sm text-foreground placeholder:text-muted focus:border-copper-dim-gradient focus:outline-none"
              />
              <Button onClick={sendReply} disabled={sending || !reply.trim()}>
                Send
              </Button>
            </div>
          </>
        )}
      </div>
    </div>
  );
}
