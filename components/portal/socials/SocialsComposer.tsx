"use client";

import { useEffect, useState } from "react";
import { useSearchParams } from "next/navigation";
import { Loader2, Sparkles, Trash2 } from "lucide-react";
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

export function SocialsComposer() {
  const searchParams = useSearchParams();
  const [accounts, setAccounts] = useState<AccountRow[] | null>(null);
  const [posts, setPosts] = useState<PostRow[] | null>(null);
  // Lets the Quote Bank's "Use in Composer" action hand off a quote's text
  // via ?prefill=... — read once on mount, same as a normal typed draft
  // from then on.
  const [content, setContent] = useState(() => searchParams.get("prefill") ?? "");
  const [selectedAccountIds, setSelectedAccountIds] = useState<string[]>([]);
  const [scheduledAt, setScheduledAt] = useState("");
  const [requiresApproval, setRequiresApproval] = useState(false);
  const [captionTopic, setCaptionTopic] = useState("");
  const [generating, setGenerating] = useState(false);
  const [submitting, setSubmitting] = useState(false);
  const [error, setError] = useState<string | null>(null);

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
    setSubmitting(true);
    setError(null);
    const res = await fetch("/api/socials/posts", {
      method: "POST",
      headers: { "content-type": "application/json" },
      body: JSON.stringify({
        content,
        accountIds: selectedAccountIds,
        scheduledAt: scheduledAt || null,
        requiresManagerApproval: requiresApproval,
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
    loadPosts();
  }

  async function removePost(id: string) {
    await fetch(`/api/socials/posts/${id}`, { method: "DELETE" });
    loadPosts();
  }

  const queuedCount = (posts ?? []).filter(
    (p) => p.status === "SCHEDULED" || p.status === "PENDING_APPROVAL",
  ).length;

  return (
    <div>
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

            <div style={{ display: "flex", alignItems: "center", justifyContent: "space-between", flexWrap: "wrap", gap: 12 }}>
              <div style={{ display: "flex", flexWrap: "wrap", alignItems: "center", gap: 12 }}>
                <label style={{ display: "flex", alignItems: "center", gap: 8, fontSize: 12, color: "var(--sm-text-dim)" }}>
                  Schedule for
                  <input
                    type="datetime-local"
                    value={scheduledAt}
                    onChange={(e) => setScheduledAt(e.target.value)}
                    className="field-sm"
                  />
                </label>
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
                  {scheduledAt ? "Schedule post" : "Queue post"}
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
  );
}
