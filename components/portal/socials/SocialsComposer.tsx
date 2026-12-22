"use client";

import { useEffect, useState } from "react";
import { useSearchParams } from "next/navigation";
import { Loader2, Sparkles, Trash2, Bot, Send, Clapperboard } from "lucide-react";
import { SOCIALS_PLATFORM_META, type SocialsPlatformKey } from "@/components/portal/Sidebar";

type AccountRow = {
  id: string;
  platform: string;
  displayName: string;
  status: "ACTIVE" | "NEEDS_REAUTH" | "REVOKED";
};

type PostRow = {
  id: string;
  content: string;
  status: string;
  scheduledAt: string | null;
  requiresManagerApproval: boolean;
  targets: { account: { platform: string; displayName: string } }[];
};

const PLATFORM_ENUM: Record<SocialsPlatformKey, string> = {
  instagram: "INSTAGRAM",
  linkedin: "LINKEDIN",
  x: "X",
  threads: "THREADS",
  tiktok: "TIKTOK",
};

function platformKeyFromEnum(value: string): SocialsPlatformKey | undefined {
  return (Object.entries(PLATFORM_ENUM).find(([, v]) => v === value)?.[0] as SocialsPlatformKey) ?? undefined;
}

const STATUS_LABEL: Record<string, string> = {
  DRAFT: "Draft",
  PENDING_APPROVAL: "Needs approval",
  SCHEDULED: "Scheduled",
  PUBLISHING: "Publishing…",
  PUBLISHED: "Published",
  FAILED: "Failed",
};

/** The next time today/tomorrow hits this hour:minute — "9:15 AM" always
 * means the next upcoming 9:15, not today's if it already passed. */
function nextOccurrence(hour: number, minute: number): Date {
  const now = new Date();
  const candidate = new Date(now.getFullYear(), now.getMonth(), now.getDate(), hour, minute, 0, 0);
  if (candidate.getTime() <= now.getTime()) candidate.setDate(candidate.getDate() + 1);
  return candidate;
}

function toDatetimeLocalValue(date: Date): string {
  const pad = (n: number) => String(n).padStart(2, "0");
  return `${date.getFullYear()}-${pad(date.getMonth() + 1)}-${pad(date.getDate())}T${pad(date.getHours())}:${pad(date.getMinutes())}`;
}

function formatSuggestedTime(date: Date): string {
  const isToday = date.toDateString() === new Date().toDateString();
  const time = date.toLocaleTimeString("en-US", { hour: "numeric", minute: "2-digit" });
  return isToday ? time : `Tomorrow, ${time}`;
}

// Static suggestion set, same three slots the reference mockup shows (an
// evening "best time" plus a morning and midday option) — there's no real
// engagement-time model behind "best time" yet, just reasonable defaults a
// final-expense audience tends to be active, same honest spirit as the
// rest of this suite's not-yet-real features.
const SUGGESTED_TIMES = [
  { hour: 19, minute: 40, hot: true },
  { hour: 9, minute: 15, hot: false },
  { hour: 12, minute: 30, hot: false },
];

type ChatMessage = { role: "user" | "ai"; text: string };

export function SocialsComposer() {
  const searchParams = useSearchParams();
  const [accounts, setAccounts] = useState<AccountRow[] | null>(null);
  const [posts, setPosts] = useState<PostRow[] | null>(null);
  // Lets the Quote Bank's "Use in Composer" action hand off a quote's text
  // via ?prefill=... — read once on mount, same as a normal typed draft
  // from then on.
  const [content, setContent] = useState(() => searchParams.get("prefill") ?? "");
  // AI Clips Studio's own "Schedule" button hands off a real generated
  // clip this same way (?clipSegmentId=&clipVideoUrl=&prefill=) — read
  // once on mount, same as the plain-text prefill above.
  const [attachedClip] = useState(() => {
    const clipSegmentId = searchParams.get("clipSegmentId");
    const videoUrl = searchParams.get("clipVideoUrl");
    return clipSegmentId && videoUrl ? { clipSegmentId, videoUrl } : null;
  });
  const [selectedAccountIds, setSelectedAccountIds] = useState<string[]>([]);
  // "now" always posts with scheduledAt cleared (createSocialPost's own
  // "no scheduledAt means ASAP" rule — see lib/socials/posts.ts), "schedule"
  // requires picking a time, either a suggested pill below or the manual
  // field.
  const [mode, setMode] = useState<"now" | "schedule">("now");
  const [scheduledAt, setScheduledAt] = useState("");
  const [requiresApproval, setRequiresApproval] = useState(false);
  const [captionTopic, setCaptionTopic] = useState("");
  const [generating, setGenerating] = useState(false);
  const [submitting, setSubmitting] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [chatMessages, setChatMessages] = useState<ChatMessage[]>([
    {
      role: "ai",
      text: "Tell me what you'd like to post about and I'll draft a caption for you to review above — pick your platforms and timing, then schedule whenever you're ready.",
    },
  ]);
  const [chatInput, setChatInput] = useState("");
  const [chatSending, setChatSending] = useState(false);

  function loadAccounts() {
    fetch("/api/socials/connections")
      .then((res) => (res.ok ? res.json() : null))
      .then((data: { accounts: AccountRow[] } | null) => setAccounts(data?.accounts ?? []));
  }
  function loadPosts() {
    fetch("/api/socials/posts")
      .then((res) => (res.ok ? res.json() : null))
      .then((data: { posts: PostRow[] } | null) => setPosts(data?.posts ?? []));
  }

  useEffect(() => {
    loadAccounts();
    loadPosts();
  }, []);

  const activeAccounts = (accounts ?? []).filter((a) => a.status === "ACTIVE");

  function toggleAccount(id: string) {
    setSelectedAccountIds((prev) => (prev.includes(id) ? prev.filter((x) => x !== id) : [...prev, id]));
  }

  async function generate() {
    if (!captionTopic.trim() || selectedAccountIds.length === 0) return;
    setGenerating(true);
    setError(null);
    const firstPlatform = activeAccounts.find((a) => selectedAccountIds.includes(a.id))?.platform ?? "INSTAGRAM";
    const res = await fetch("/api/socials/captions/generate", {
      method: "POST",
      headers: { "content-type": "application/json" },
      body: JSON.stringify({ platform: firstPlatform, topic: captionTopic }),
    });
    const data = (await res.json()) as { caption?: string; error?: string };
    setGenerating(false);
    if (!res.ok) {
      setError(data.error ?? "Couldn't generate a caption.");
      return;
    }
    setContent(data.caption ?? "");
  }

  async function submit() {
    if (!content.trim() || selectedAccountIds.length === 0) {
      setError("Write something and pick at least one connected account.");
      return;
    }
    if (mode === "schedule" && !scheduledAt) {
      setError("Pick a time above, or switch to \"Post now\".");
      return;
    }
    setSubmitting(true);
    setError(null);
    const res = await fetch("/api/socials/posts", {
      method: "POST",
      headers: { "content-type": "application/json" },
      body: JSON.stringify({
        content,
        accountIds: selectedAccountIds,
        scheduledAt: mode === "schedule" ? scheduledAt : null,
        requiresManagerApproval: requiresApproval,
        clipSegmentId: attachedClip?.clipSegmentId,
        mediaUrls: attachedClip ? [attachedClip.videoUrl] : [],
      }),
    });
    const data = (await res.json()) as { error?: string };
    setSubmitting(false);
    if (!res.ok) {
      setError(data.error ?? "Couldn't create this post.");
      return;
    }
    setContent("");
    setSelectedAccountIds([]);
    setScheduledAt("");
    setCaptionTopic("");
    setMode("now");
    loadPosts();
  }

  async function removePost(id: string) {
    await fetch(`/api/socials/posts/${id}`, { method: "DELETE" });
    loadPosts();
  }

  async function sendChatMessage() {
    const text = chatInput.trim();
    if (!text || chatSending) return;
    setChatMessages((prev) => [...prev, { role: "user", text }]);
    setChatInput("");
    setChatSending(true);
    const firstPlatform =
      activeAccounts.find((a) => selectedAccountIds.includes(a.id))?.platform ?? activeAccounts[0]?.platform ?? "INSTAGRAM";
    const res = await fetch("/api/socials/captions/generate", {
      method: "POST",
      headers: { "content-type": "application/json" },
      body: JSON.stringify({ platform: firstPlatform, topic: text }),
    });
    const data = (await res.json()) as { caption?: string; error?: string };
    setChatSending(false);
    if (!res.ok || !data.caption) {
      setChatMessages((prev) => [...prev, { role: "ai", text: data.error ?? "Couldn't draft that — try rephrasing." }]);
      return;
    }
    setContent(data.caption);
    setChatMessages((prev) => [
      ...prev,
      { role: "ai", text: "Drafted it above — review, pick your platforms, and schedule whenever you're ready." },
    ]);
  }

  const queuedCount = (posts ?? []).filter(
    (p) => p.status === "SCHEDULED" || p.status === "PENDING_APPROVAL",
  ).length;

  return (
    <div className="composer-layout">
      <div style={{ flex: "1 1 560px", minWidth: 0 }}>
      <div style={{ display: "flex", justifyContent: "flex-end", gap: 8, marginBottom: 14 }}>
        <span
          className={mode === "now" ? "pill active" : "pill"}
          style={{ cursor: "pointer" }}
          onClick={() => setMode("now")}
        >
          Post now
        </span>
        <span
          className={mode === "schedule" ? "pill active" : "pill"}
          style={{ cursor: "pointer" }}
          onClick={() => setMode("schedule")}
        >
          Schedule
        </span>
      </div>

      <div className="card" style={{ marginBottom: 18 }}>
        {activeAccounts.length === 0 && accounts !== null ? (
          <p style={{ fontSize: 13, color: "var(--sm-text-dim)" }}>
            Connect at least one platform first — see{" "}
            <a href="/socials/connections" style={{ color: "var(--sm-copper)", textDecoration: "underline" }}>
              Connections
            </a>
            .
          </p>
        ) : (
          <>
            {attachedClip && (
              <div
                style={{
                  display: "flex",
                  alignItems: "center",
                  gap: 8,
                  marginBottom: 14,
                  padding: "8px 12px",
                  borderRadius: 10,
                  background: "var(--sm-grad-brand-soft)",
                  border: "1px solid rgba(255,255,255,0.1)",
                  fontSize: 12.5,
                  fontWeight: 600,
                }}
              >
                <Clapperboard width={14} height={14} />
                Clip attached from AI Clips Studio — it posts along with this caption.
              </div>
            )}
            <div style={{ display: "flex", gap: 6, flexWrap: "wrap", marginBottom: 14 }}>
              {activeAccounts.map((account) => {
                const key = platformKeyFromEnum(account.platform);
                const meta = key ? SOCIALS_PLATFORM_META[key] : undefined;
                const Icon = meta?.icon;
                const selected = selectedAccountIds.includes(account.id);
                return (
                  <span
                    key={account.id}
                    className={selected ? "pill active" : "pill"}
                    style={{ cursor: "pointer" }}
                    onClick={() => toggleAccount(account.id)}
                  >
                    {Icon && (
                      <span className="plat-icon" style={{ background: meta?.brandColor }}>
                        <Icon width={12} height={12} />
                      </span>
                    )}
                    {account.displayName}
                  </span>
                );
              })}
            </div>

            <div style={{ display: "flex", flexWrap: "wrap", alignItems: "center", gap: 8, marginBottom: 14 }}>
              <input
                value={captionTopic}
                onChange={(e) => setCaptionTopic(e.target.value)}
                placeholder="Topic or notes for an AI-drafted caption…"
                className="field-sm"
                style={{ flex: 1, minWidth: 220 }}
              />
              <button
                type="button"
                className="btn btn-ghost btn-sm"
                onClick={generate}
                disabled={generating || !captionTopic.trim() || selectedAccountIds.length === 0}
              >
                {generating ? <Loader2 width={14} height={14} className="animate-spin" /> : <Sparkles width={14} height={14} />}
                Generate caption
              </button>
            </div>

            <textarea
              value={content}
              onChange={(e) => setContent(e.target.value)}
              placeholder="What's on your mind? Try '/ai' for a caption, hashtags, or a hook rewrite."
              rows={5}
              style={{
                width: "100%",
                minHeight: 110,
                background: "var(--sm-surface-hi)",
                border: "1px solid var(--sm-border)",
                borderRadius: 14,
                padding: 14,
                color: "var(--sm-text)",
                fontFamily: "var(--sm-font-body)",
                fontSize: 14,
                resize: "vertical",
              }}
            />

            <div className="hr" />

            {mode === "schedule" && (
              <div style={{ display: "flex", gap: 8, flexWrap: "wrap", marginBottom: 14 }}>
                {SUGGESTED_TIMES.map(({ hour, minute, hot }) => {
                  const when = nextOccurrence(hour, minute);
                  const value = toDatetimeLocalValue(when);
                  return (
                    <span
                      key={`${hour}:${minute}`}
                      className={scheduledAt === value ? "pill active" : "pill"}
                      style={{ cursor: "pointer" }}
                      onClick={() => setScheduledAt(value)}
                    >
                      {hot ? `🔥 ${formatSuggestedTime(when)} · best time` : formatSuggestedTime(when)}
                    </span>
                  );
                })}
              </div>
            )}

            <div style={{ display: "flex", alignItems: "center", justifyContent: "space-between", flexWrap: "wrap", gap: 12 }}>
              <div style={{ display: "flex", flexWrap: "wrap", alignItems: "center", gap: 12 }}>
                {mode === "schedule" && (
                  <label style={{ display: "flex", alignItems: "center", gap: 8, fontSize: 12, color: "var(--sm-text-dim)" }}>
                    Schedule for
                    <input
                      type="datetime-local"
                      value={scheduledAt}
                      onChange={(e) => setScheduledAt(e.target.value)}
                      className="field-sm"
                    />
                  </label>
                )}
                <label style={{ display: "flex", alignItems: "center", gap: 6, fontSize: 12, color: "var(--sm-text-dim)" }}>
                  <input
                    type="checkbox"
                    checked={requiresApproval}
                    onChange={(e) => setRequiresApproval(e.target.checked)}
                  />
                  Needs manager approval before posting
                </label>
              </div>
              <div style={{ display: "flex", gap: 8 }}>
                <button type="button" className="btn btn-ghost" onClick={() => setContent("")} disabled={!content.trim()}>
                  Clear draft
                </button>
                <button type="button" className="btn btn-primary" onClick={submit} disabled={submitting}>
                  {submitting && <Loader2 width={14} height={14} className="animate-spin" />}
                  {mode === "schedule" ? "Schedule post" : `Post now to ${selectedAccountIds.length || ""} platform${selectedAccountIds.length === 1 ? "" : "s"}`}
                </button>
              </div>
            </div>

            {error && <p style={{ fontSize: 13, color: "var(--sm-red)" }}>{error}</p>}
          </>
        )}
      </div>

      <div className="card-head">
        <h2 className="h2">Upcoming queue</h2>
        <span style={{ fontSize: 12, color: "var(--sm-text-faint)" }}>{queuedCount} posts scheduled</span>
      </div>
      <div className="card" style={{ padding: 0, marginTop: 14 }}>
        {posts === null ? (
          <p style={{ display: "flex", alignItems: "center", gap: 6, padding: 16, fontSize: 13, color: "var(--sm-text-dim)" }}>
            <Loader2 width={14} height={14} className="animate-spin" /> Loading…
          </p>
        ) : posts.length === 0 ? (
          <p style={{ padding: 16, fontSize: 13, color: "var(--sm-text-dim)" }}>Nothing queued yet.</p>
        ) : (
          posts.map((post) => (
            <div key={post.id} className="list-row">
              <div style={{ display: "flex", gap: 4 }}>
                {post.targets.slice(0, 3).map((t, i) => {
                  const key = platformKeyFromEnum(t.account.platform);
                  const meta = key ? SOCIALS_PLATFORM_META[key] : undefined;
                  const Icon = meta?.icon;
                  return (
                    <span key={i} className="plat-icon" style={{ background: meta?.brandColor ?? "var(--sm-surface-hi)" }}>
                      {Icon && <Icon width={11} height={11} />}
                    </span>
                  );
                })}
              </div>
              <div style={{ flex: 1, minWidth: 0, fontSize: 13 }}>
                <span
                  style={{
                    display: "block",
                    overflow: "hidden",
                    textOverflow: "ellipsis",
                    whiteSpace: "nowrap",
                  }}
                >
                  {post.content}
                </span>
              </div>
              <div style={{ fontSize: 11.5, color: "var(--sm-text-faint)", width: 150 }}>
                {post.scheduledAt ? new Date(post.scheduledAt).toLocaleString() : "Not scheduled"}
              </div>
              <span className="pill">{STATUS_LABEL[post.status] ?? post.status}</span>
              {(post.status === "DRAFT" || post.status === "SCHEDULED" || post.status === "PENDING_APPROVAL") && (
                <button
                  type="button"
                  className="btn btn-ghost btn-sm"
                  onClick={() => removePost(post.id)}
                  style={{ padding: "4px 6px" }}
                >
                  <Trash2 width={14} height={14} />
                </button>
              )}
            </div>
          ))
        )}
      </div>
      </div>

      <aside className="composer-chat">
        <div style={{ display: "flex", alignItems: "center", gap: 8 }}>
          <div className="stat-icon" style={{ background: "var(--sm-grad-brand-soft)", color: "var(--sm-copper-hi)" }}>
            <Bot width={15} height={15} />
          </div>
          <div style={{ fontWeight: 700, fontSize: 13.5 }}>AI Scheduling Assistant</div>
        </div>

        <div className="composer-chat-messages">
          {chatMessages.map((m, i) => (
            <div key={i} className={`chat-bubble ${m.role === "user" ? "user" : "ai"}`}>
              {m.text}
            </div>
          ))}
          {chatSending && (
            <div className="chat-bubble ai" style={{ display: "flex", alignItems: "center", gap: 6 }}>
              <Loader2 width={13} height={13} className="animate-spin" /> Drafting…
            </div>
          )}
        </div>

        <div className="ask-bar">
          <input
            type="text"
            value={chatInput}
            onChange={(e) => setChatInput(e.target.value)}
            onKeyDown={(e) => {
              if (e.key === "Enter" && !e.shiftKey) {
                e.preventDefault();
                sendChatMessage();
              }
            }}
            placeholder="Tell the AI what to draft..."
            disabled={chatSending}
          />
          <button className="send" type="button" onClick={sendChatMessage} disabled={chatSending || !chatInput.trim()}>
            <Send width={13} height={13} />
          </button>
        </div>
      </aside>
    </div>
  );
}
