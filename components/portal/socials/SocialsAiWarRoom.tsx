"use client";

import { useState } from "react";
import { Bot, Send, Loader2 } from "lucide-react";
import { SOCIALS_PLATFORM_META, SOCIALS_PLATFORM_KEYS, type SocialsPlatformKey } from "@/components/portal/Sidebar";

const PLATFORM_ENUM: Record<SocialsPlatformKey, string> = {
  instagram: "INSTAGRAM",
  linkedin: "LINKEDIN",
  x: "X",
  threads: "THREADS",
  tiktok: "TIKTOK",
};

type ChatMessage = { role: "user" | "ai"; text: string; draft?: string };

/** A real, working brainstorming chat — not a static preview like most of
 * this nav group's other new pages, since this one maps cleanly onto the
 * caption generator Composer already uses (lib/socials/captions.ts). Each
 * AI turn's draft gets a genuine "Send to Composer" link via the same
 * ?prefill= handoff Quote Bank and Script Library use, instead of a fake
 * multi-step planning assistant this app can't actually run. */
export function SocialsAiWarRoom() {
  const [platform, setPlatform] = useState<SocialsPlatformKey>("instagram");
  const [messages, setMessages] = useState<ChatMessage[]>([
    {
      role: "ai",
      text: "What do you want to work through? Give me a topic, an angle, or an idea and I'll draft something — keep going back and forth until it's right.",
    },
  ]);
  const [input, setInput] = useState("");
  const [sending, setSending] = useState(false);

  async function send() {
    const text = input.trim();
    if (!text || sending) return;
    setMessages((prev) => [...prev, { role: "user", text }]);
    setInput("");
    setSending(true);
    const res = await fetch("/api/socials/captions/generate", {
      method: "POST",
      headers: { "content-type": "application/json" },
      body: JSON.stringify({ platform: PLATFORM_ENUM[platform], topic: text }),
    });
    const data = (await res.json()) as { caption?: string; error?: string };
    setSending(false);
    if (!res.ok || !data.caption) {
      setMessages((prev) => [...prev, { role: "ai", text: data.error ?? "Couldn't draft that — try rephrasing." }]);
      return;
    }
    setMessages((prev) => [...prev, { role: "ai", text: data.caption as string, draft: data.caption }]);
  }

  return (
    <div>
      <div style={{ display: "flex", gap: 6, flexWrap: "wrap", marginBottom: 14 }}>
        <span style={{ fontSize: 12, color: "var(--sm-text-faint)", alignSelf: "center", marginRight: 4 }}>Writing for</span>
        {SOCIALS_PLATFORM_KEYS.map((key) => {
          const meta = SOCIALS_PLATFORM_META[key];
          const Icon = meta.icon;
          const selected = platform === key;
          return (
            <span
              key={key}
              className={selected ? "pill active" : "pill"}
              style={{ cursor: "pointer" }}
              onClick={() => setPlatform(key)}
            >
              <span className="plat-icon" style={{ background: meta.brandColor }}>
                <Icon width={12} height={12} />
              </span>
              {meta.label}
            </span>
          );
        })}
      </div>

      <div className="card" style={{ display: "flex", flexDirection: "column", gap: 14, minHeight: 420 }}>
        <div style={{ display: "flex", alignItems: "center", gap: 8 }}>
          <div className="stat-icon" style={{ background: "var(--sm-grad-brand-soft)", color: "var(--sm-copper-hi)" }}>
            <Bot width={15} height={15} />
          </div>
          <div style={{ fontWeight: 700, fontSize: 14 }}>AI War Room</div>
        </div>

        <div style={{ flex: 1, display: "flex", flexDirection: "column", gap: 10 }}>
          {messages.map((m, i) => (
            <div key={i} style={{ display: "flex", flexDirection: "column", gap: 6, alignItems: m.role === "user" ? "flex-end" : "flex-start" }}>
              <div className={`chat-bubble ${m.role === "user" ? "user" : "ai"}`} style={{ maxWidth: "80%" }}>
                {m.text}
              </div>
              {m.draft && (
                <a
                  className="btn btn-primary btn-sm"
                  href={`/socials/composer?prefill=${encodeURIComponent(m.draft)}`}
                >
                  Send to Composer
                </a>
              )}
            </div>
          ))}
          {sending && (
            <div className="chat-bubble ai" style={{ display: "flex", alignItems: "center", gap: 6 }}>
              <Loader2 width={13} height={13} className="animate-spin" /> Thinking…
            </div>
          )}
        </div>

        <div className="ask-bar" style={{ marginBottom: 0 }}>
          <input
            type="text"
            value={input}
            onChange={(e) => setInput(e.target.value)}
            onKeyDown={(e) => {
              if (e.key === "Enter" && !e.shiftKey) {
                e.preventDefault();
                send();
              }
            }}
            placeholder="Pitch me an idea, an angle, or a hook..."
            disabled={sending}
          />
          <button className="send" type="button" onClick={send} disabled={sending || !input.trim()}>
            <Send width={13} height={13} />
          </button>
        </div>
      </div>
    </div>
  );
}
