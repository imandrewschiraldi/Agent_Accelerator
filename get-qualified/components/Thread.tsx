"use client";

import { useCallback, useEffect, useRef, useState, type ReactNode } from "react";
import clsx from "clsx";
import { Button, Pill, Select, Textarea } from "@/components/ui";
import { Dialer } from "@/components/Dialer";
import { formatPhone } from "@/lib/phone";
import type { Communication, Contact, ContactPhone } from "@/lib/types";

interface ThreadData {
  contact: Contact;
  phones: ContactPhone[];
  communications: Communication[];
}

function duration(sec: number | null) {
  if (!sec) return "";
  return `${Math.floor(sec / 60)}:${String(sec % 60).padStart(2, "0")}`;
}

/** Unified text + call timeline for one contact, with the dialer and a send box. */
export function Thread({ contactId, toolbar, canCall = false }: { contactId: string; toolbar?: ReactNode; canCall?: boolean }) {
  const [data, setData] = useState<ThreadData | null>(null);
  const [body, setBody] = useState("");
  const [phoneId, setPhoneId] = useState("");
  const [sending, setSending] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const bottom = useRef<HTMLDivElement>(null);

  const load = useCallback(async () => {
    const res = await fetch(`/api/inbox/${contactId}`, { cache: "no-store" });
    if (!res.ok) return;
    const json = (await res.json()) as ThreadData;
    setData(json);
    setPhoneId((cur) => {
      if (cur) return cur;
      // Default to the number they last texted from, else Phone 1.
      const lastIn = [...json.communications].reverse().find((c) => c.direction === "inbound" && c.phone_id);
      return lastIn?.phone_id ?? json.phones.find((p) => p.status !== "opted_out")?.id ?? "";
    });
  }, [contactId]);

  // The inbox keys this component by contact, so switching leads remounts it.
  useEffect(() => {
    const first = setTimeout(load, 0);
    const id = setInterval(load, 5000);
    return () => {
      clearTimeout(first);
      clearInterval(id);
    };
  }, [load]);

  useEffect(() => {
    bottom.current?.scrollIntoView({ block: "end" });
  }, [data?.communications.length]);

  async function send() {
    if (!body.trim()) return;
    setSending(true);
    setError(null);
    const res = await fetch(`/api/inbox/${contactId}`, {
      method: "POST",
      headers: { "content-type": "application/json" },
      body: JSON.stringify({ phoneId, body }),
    });
    const json = await res.json().catch(() => ({}));
    setSending(false);
    if (!res.ok) return setError(json.error ?? "Send failed");
    setBody("");
    load();
  }

  if (!data) return <div className="p-6 text-sm text-muted">Loading conversation…</div>;
  const { contact, phones, communications } = data;
  const phoneLabel = (id: string | null) => {
    const p = phones.find((x) => x.id === id);
    return p ? `P${p.priority}` : "";
  };

  return (
    <div className="flex h-full flex-col">
      <header className="flex flex-wrap items-center gap-3 border-b border-line px-5 py-3">
        <div className="min-w-0">
          <div className="truncate font-semibold text-brand">{contact.business_name || "(no business name)"}</div>
          <div className="text-xs text-muted">
            {contact.owner_name} {contact.state ? `· ${contact.state}` : ""}
          </div>
        </div>
        <Pill value={contact.sentiment_tag} />
        {contact.ai_paused ? <span className="rounded bg-amber-50 px-2 py-0.5 text-xs text-amber-800">AI paused</span> : null}
        {canCall ? (
          <div className="ml-auto">
            <Dialer contactId={contact.id} phones={phones} onCallEnded={load} />
          </div>
        ) : null}
      </header>
      {toolbar}

      <div className="flex-1 space-y-3 overflow-y-auto bg-canvas px-5 py-4">
        {communications.length === 0 ? <p className="text-center text-sm text-muted">No messages or calls yet.</p> : null}
        {communications.map((c) =>
          c.type === "call" ? (
            <div key={c.id} className="mx-auto max-w-md rounded-lg border border-line bg-white px-3 py-2 text-center text-xs text-muted">
              📞 {c.direction === "outbound" ? "Outbound" : "Inbound"} call {phoneLabel(c.phone_id)} · {c.status ?? ""}{" "}
              {duration(c.duration_sec)} · {new Date(c.created_at).toLocaleString()}
              {c.recording_url ? (
                <audio controls preload="none" src={`/api/recording/${c.id}`} className="mx-auto mt-2 h-8 w-full" />
              ) : null}
              {c.ai_summary ? (
                <p className="mt-1 whitespace-pre-line text-left text-ink">
                  <span className="mr-1 rounded bg-mint-50 px-1 text-[10px] font-semibold text-brand">AI summary</span>
                  {c.ai_summary}
                </p>
              ) : null}
              {c.body_or_transcript ? (
                c.ai_summary ? (
                  <details className="mt-1 text-left">
                    <summary className="cursor-pointer">Transcript</summary>
                    <p className="whitespace-pre-line text-ink">{c.body_or_transcript}</p>
                  </details>
                ) : (
                  <p className="mt-1 text-left text-ink">{c.body_or_transcript}</p>
                )
              ) : null}
            </div>
          ) : (
            <div key={c.id} className={clsx("flex", c.direction === "outbound" ? "justify-end" : "justify-start")}>
              <div
                className={clsx(
                  "max-w-[75%] rounded-2xl px-3.5 py-2 text-sm",
                  c.direction === "outbound" ? "rounded-br-sm bg-brand text-white" : "rounded-bl-sm border border-line bg-white",
                )}
              >
                <p className="whitespace-pre-wrap">{c.body_or_transcript}</p>
                {c.media_urls?.length ? (
                  <p className={clsx("text-xs", c.direction === "outbound" ? "text-white/70" : "text-muted")}>
                    📎 {c.media_urls.length} file{c.media_urls.length === 1 ? "" : "s"}, saved to the document vault
                  </p>
                ) : null}
                <div className={clsx("mt-1 text-[11px]", c.direction === "outbound" ? "text-white/60" : "text-muted")}>
                  {phoneLabel(c.phone_id)} · {new Date(c.created_at).toLocaleString()}
                  {c.ai_generated ? " · AI" : ""}
                  {c.direction === "outbound" && c.status ? ` · ${c.status.toLowerCase()}` : ""}
                </div>
              </div>
            </div>
          ),
        )}
        <div ref={bottom} />
      </div>

      <footer className="space-y-2 border-t border-line bg-white px-5 py-3">
        <div className="flex items-center gap-2">
          <Select value={phoneId} onChange={(e) => setPhoneId(e.target.value)} className="w-auto text-xs">
            {phones.map((p) => (
              <option key={p.id} value={p.id} disabled={p.status === "opted_out"}>
                P{p.priority} {formatPhone(p.phone_e164)} {p.status === "opted_out" ? "(opted out)" : ""}
              </option>
            ))}
          </Select>
          {error ? <span className="text-xs text-red-700">{error}</span> : null}
          <span className="ml-auto text-xs text-muted">Enter sends, Shift+Enter new line</span>
        </div>
        <div className="flex gap-2">
          <Textarea
            rows={2}
            value={body}
            onChange={(e) => setBody(e.target.value)}
            placeholder="Type a text…"
            onKeyDown={(e) => {
              if (e.key === "Enter" && !e.shiftKey && !e.nativeEvent.isComposing) {
                e.preventDefault();
                if (!sending && body.trim()) send();
              }
            }}
          />
          <Button onClick={send} disabled={sending || !body.trim()}>
            {sending ? "Sending…" : "Send"}
          </Button>
        </div>
      </footer>
    </div>
  );
}
