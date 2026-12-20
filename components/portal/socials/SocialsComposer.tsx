"use client";

import { useEffect, useState } from "react";
import { useSearchParams } from "next/navigation";
import { Loader2, Sparkles, Trash2 } from "lucide-react";
import { Card } from "@/components/ui/Card";
import { Button } from "@/components/ui/Button";
import { cn } from "@/lib/cn";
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

  return (
    <div className="space-y-5">
      <Card>
        <h3 className="font-condensed mb-3 text-sm font-extrabold uppercase tracking-wide text-white">Write a post</h3>

        {activeAccounts.length === 0 && accounts !== null ? (
          <p className="text-sm text-muted">
            Connect at least one platform first — see{" "}
            <a href="/socials/connections" className="text-copper underline">
              Connections
            </a>
            .
          </p>
        ) : (
          <div className="space-y-4">
            <div className="flex flex-wrap gap-2">
              {activeAccounts.map((account) => {
                const key = platformKeyFromEnum(account.platform);
                const meta = key ? SOCIALS_PLATFORM_META[key] : undefined;
                const Icon = meta?.icon;
                const selected = selectedAccountIds.includes(account.id);
                return (
                  <button
                    key={account.id}
                    type="button"
                    onClick={() => toggleAccount(account.id)}
                    className={cn(
                      "flex items-center gap-1.5 rounded-lg border px-2.5 py-1.5 text-xs font-semibold transition-colors",
                      selected ? "border-copper bg-copper-gradient-12 text-white" : "border-border text-muted hover:text-foreground",
                    )}
                  >
                    {Icon && <Icon className="h-3.5 w-3.5" />}
                    {account.displayName}
                  </button>
                );
              })}
            </div>

            <div className="flex flex-wrap items-center gap-2">
              <input
                value={captionTopic}
                onChange={(e) => setCaptionTopic(e.target.value)}
                placeholder="Topic or notes for an AI-drafted caption…"
                className="min-w-[220px] flex-1 rounded-lg border border-border bg-input-bg px-3 py-1.5 text-sm text-white outline-none placeholder:text-muted"
              />
              <Button
                type="button"
                variant="ghost"
                onClick={generate}
                disabled={generating || !captionTopic.trim() || selectedAccountIds.length === 0}
              >
                {generating ? <Loader2 className="h-3.5 w-3.5 animate-spin" /> : <Sparkles className="h-3.5 w-3.5" />}
                Generate caption
              </Button>
            </div>

            <textarea
              value={content}
              onChange={(e) => setContent(e.target.value)}
              placeholder="Write your post…"
              rows={5}
              className="w-full rounded-lg border border-border bg-input-bg px-3 py-2 text-sm text-white outline-none placeholder:text-muted"
            />

            <div className="flex flex-wrap items-center gap-4">
              <label className="flex items-center gap-2 text-xs font-semibold text-muted">
                Schedule for
                <input
                  type="datetime-local"
                  value={scheduledAt}
                  onChange={(e) => setScheduledAt(e.target.value)}
                  className="rounded-lg border border-border bg-input-bg px-2 py-1 text-xs text-white outline-none"
                />
              </label>
              <label className="flex items-center gap-1.5 text-xs font-semibold text-muted">
                <input
                  type="checkbox"
                  checked={requiresApproval}
                  onChange={(e) => setRequiresApproval(e.target.checked)}
                  className="accent-copper"
                />
                Needs manager approval before posting
              </label>
              <Button type="button" onClick={submit} disabled={submitting} className="ml-auto">
                {submitting && <Loader2 className="h-3.5 w-3.5 animate-spin" />}
                {scheduledAt ? "Schedule post" : "Queue post"}
              </Button>
            </div>

            {error && <p className="text-sm text-red-400">{error}</p>}
          </div>
        )}
      </Card>

      <Card>
        <h3 className="font-condensed mb-3 text-sm font-extrabold uppercase tracking-wide text-white">Your posts</h3>
        {posts === null ? (
          <p className="flex items-center gap-1.5 text-sm text-muted">
            <Loader2 className="h-3.5 w-3.5 animate-spin" /> Loading…
          </p>
        ) : posts.length === 0 ? (
          <p className="text-sm text-muted">Nothing queued yet.</p>
        ) : (
          <ul className="space-y-3">
            {posts.map((post) => (
              <li key={post.id} className="flex items-start gap-3 border-t border-border pt-3 first:border-t-0 first:pt-0">
                <div className="min-w-0 flex-1">
                  <div className="flex flex-wrap items-center gap-1.5 text-xs text-muted">
                    <span className="rounded bg-surface2 px-1.5 py-0.5 font-semibold">{STATUS_LABEL[post.status] ?? post.status}</span>
                    {post.scheduledAt && <span>{new Date(post.scheduledAt).toLocaleString()}</span>}
                    <span>
                      {post.targets.map((t) => t.account.displayName).join(", ")}
                    </span>
                  </div>
                  <p className="truncate text-sm text-white">{post.content}</p>
                </div>
                {(post.status === "DRAFT" || post.status === "SCHEDULED" || post.status === "PENDING_APPROVAL") && (
                  <Button variant="ghost" onClick={() => removePost(post.id)} className="shrink-0">
                    <Trash2 className="h-3.5 w-3.5" />
                  </Button>
                )}
              </li>
            ))}
          </ul>
        )}
      </Card>
    </div>
  );
}
