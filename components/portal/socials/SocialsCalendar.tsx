"use client";

import { useEffect, useMemo, useState } from "react";
import { ChevronLeft, ChevronRight, Loader2, Plus } from "lucide-react";
import { SOCIALS_PLATFORM_META, type SocialsPlatformKey } from "@/components/portal/Sidebar";
import { SuiteModal } from "@/components/portal/SuiteModal";

type PostRow = {
  id: string;
  content: string;
  status: string;
  scheduledAt: string | null;
  targets: { account: { platform: string } }[];
};

type AccountRow = {
  id: string;
  platform: string;
  displayName: string;
  status: "ACTIVE" | "NEEDS_REAUTH" | "REVOKED";
};

// A post that's already gone out (or is actively going out) can't be
// edited any more — see lib/socials/posts.ts's own assertEditable — so
// dragging one of those onto a new day would just fail the PATCH. Those
// pills simply aren't draggable.
const EDITABLE_STATUSES = new Set(["DRAFT", "SCHEDULED", "PENDING_APPROVAL", "FAILED"]);

// The MIME type the drag payload is carried under — a plain string, not
// real file data, so any value works; this just needs to be consistent
// between dragstart and drop below.
const DRAG_MIME = "application/x-social-post";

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

const STATUS_DOT_COLOR: Record<string, string> = {
  DRAFT: "var(--sm-text-faint)",
  PENDING_APPROVAL: "var(--sm-orange)",
  SCHEDULED: "var(--sm-copper)",
  PUBLISHING: "var(--sm-copper)",
  PUBLISHED: "var(--sm-green)",
  FAILED: "var(--sm-red)",
};

function dateKey(d: Date): string {
  return d.toISOString().slice(0, 10);
}

export function SocialsCalendar() {
  const [posts, setPosts] = useState<PostRow[] | null>(null);
  const [accounts, setAccounts] = useState<AccountRow[] | null>(null);
  const [cursor, setCursor] = useState(() => new Date());
  const [dragOverKey, setDragOverKey] = useState<string | null>(null);
  const [moveError, setMoveError] = useState<string | null>(null);

  // The day clicked to quick-compose a post for — null means the modal's
  // closed. Kept as its own state (not folded into a generic "modal open"
  // flag) since the date is what the form needs to build scheduledAt from.
  const [composeDate, setComposeDate] = useState<Date | null>(null);
  const [composeContent, setComposeContent] = useState("");
  const [composeTime, setComposeTime] = useState("12:00");
  const [composeAccountIds, setComposeAccountIds] = useState<string[]>([]);
  const [composeSubmitting, setComposeSubmitting] = useState(false);
  const [composeError, setComposeError] = useState<string | null>(null);

  function loadPosts() {
    fetch("/api/socials/posts")
      .then((res) => (res.ok ? res.json() : null))
      .then((data: { posts: PostRow[] } | null) => setPosts(data?.posts ?? []));
  }

  useEffect(() => {
    loadPosts();
    fetch("/api/socials/connections")
      .then((res) => (res.ok ? res.json() : null))
      .then((data: { accounts: AccountRow[] } | null) => setAccounts(data?.accounts ?? []));
  }, []);

  const activeAccounts = (accounts ?? []).filter((a) => a.status === "ACTIVE");

  function openCompose(date: Date) {
    setComposeDate(date);
    setComposeContent("");
    setComposeTime("12:00");
    setComposeAccountIds([]);
    setComposeError(null);
  }

  function toggleComposeAccount(id: string) {
    setComposeAccountIds((prev) => (prev.includes(id) ? prev.filter((x) => x !== id) : [...prev, id]));
  }

  async function submitCompose() {
    if (!composeDate) return;
    if (!composeContent.trim() || composeAccountIds.length === 0) {
      setComposeError("Write something and pick at least one connected account.");
      return;
    }
    const [hours, minutes] = composeTime.split(":").map(Number);
    const scheduledAt = new Date(
      composeDate.getFullYear(),
      composeDate.getMonth(),
      composeDate.getDate(),
      hours || 0,
      minutes || 0,
    );
    setComposeSubmitting(true);
    setComposeError(null);
    const res = await fetch("/api/socials/posts", {
      method: "POST",
      headers: { "content-type": "application/json" },
      body: JSON.stringify({
        content: composeContent,
        accountIds: composeAccountIds,
        scheduledAt: scheduledAt.toISOString(),
      }),
    });
    const data = (await res.json()) as { error?: string };
    setComposeSubmitting(false);
    if (!res.ok) {
      setComposeError(data.error ?? "Couldn't create this post.");
      return;
    }
    setComposeDate(null);
    loadPosts();
  }

  function handleDragStart(e: React.DragEvent, post: PostRow) {
    e.dataTransfer.effectAllowed = "move";
    e.dataTransfer.setData(DRAG_MIME, JSON.stringify({ id: post.id, scheduledAt: post.scheduledAt }));
  }

  async function handleDrop(e: React.DragEvent, date: Date) {
    e.preventDefault();
    setDragOverKey(null);
    const raw = e.dataTransfer.getData(DRAG_MIME);
    if (!raw) return;
    const { id, scheduledAt } = JSON.parse(raw) as { id: string; scheduledAt: string | null };
    // Keep the post's original time of day — dragging only changes which
    // day it's on, not when during that day it goes out.
    const original = scheduledAt ? new Date(scheduledAt) : new Date();
    const next = new Date(date.getFullYear(), date.getMonth(), date.getDate(), original.getHours(), original.getMinutes());
    if (dateKey(next) === dateKey(original)) return;

    setMoveError(null);
    const res = await fetch(`/api/socials/posts/${id}`, {
      method: "PATCH",
      headers: { "content-type": "application/json" },
      body: JSON.stringify({ scheduledAt: next.toISOString() }),
    });
    if (!res.ok) {
      const data = (await res.json().catch(() => ({}))) as { error?: string };
      setMoveError(data.error ?? "Couldn't reschedule that post.");
      return;
    }
    loadPosts();
  }

  const postsByDay = useMemo(() => {
    const map = new Map<string, PostRow[]>();
    for (const post of posts ?? []) {
      if (!post.scheduledAt) continue;
      const key = dateKey(new Date(post.scheduledAt));
      map.set(key, [...(map.get(key) ?? []), post]);
    }
    return map;
  }, [posts]);

  const year = cursor.getFullYear();
  const month = cursor.getMonth();
  const firstOfMonth = new Date(year, month, 1);
  const startWeekday = firstOfMonth.getDay();
  const daysInMonth = new Date(year, month + 1, 0).getDate();
  const todayKey = dateKey(new Date());

  const cells: (Date | null)[] = [
    ...Array(startWeekday).fill(null),
    ...Array.from({ length: daysInMonth }, (_, i) => new Date(year, month, i + 1)),
  ];
  while (cells.length % 7 !== 0) cells.push(null);

  return (
    <div className="card">
      <div className="card-head">
        <h2 className="h2">{firstOfMonth.toLocaleDateString("en-US", { month: "long", year: "numeric" })}</h2>
        <div style={{ display: "flex", alignItems: "center", gap: 6 }}>
          <button type="button" className="btn btn-ghost btn-sm" onClick={() => setCursor(new Date(year, month - 1, 1))}>
            <ChevronLeft width={14} height={14} />
          </button>
          <button type="button" className="btn btn-ghost btn-sm" onClick={() => setCursor(new Date())}>
            Today
          </button>
          <button type="button" className="btn btn-ghost btn-sm" onClick={() => setCursor(new Date(year, month + 1, 1))}>
            <ChevronRight width={14} height={14} />
          </button>
        </div>
      </div>

      <p style={{ margin: "-8px 0 14px", fontSize: 12, color: "var(--sm-text-faint)" }}>
        Click a day to add a post · drag a post to a new day to reschedule it.
      </p>
      {moveError && <p style={{ fontSize: 13, color: "var(--sm-red)", marginBottom: 12 }}>{moveError}</p>}

      {posts === null ? (
        <p style={{ display: "flex", alignItems: "center", gap: 6, fontSize: 13, color: "var(--sm-text-dim)" }}>
          <Loader2 width={14} height={14} className="animate-spin" /> Loading…
        </p>
      ) : (
        <div
          style={{
            display: "grid",
            gridTemplateColumns: "repeat(7, minmax(0, 1fr))",
            gap: 1,
            overflow: "hidden",
            borderRadius: 10,
            border: "1px solid var(--sm-border)",
            background: "var(--sm-border)",
          }}
        >
          {["Sun", "Mon", "Tue", "Wed", "Thu", "Fri", "Sat"].map((d) => (
            <div
              key={d}
              style={{
                background: "var(--sm-surface-hi)",
                padding: "6px 8px",
                textAlign: "center",
                fontSize: 11,
                fontWeight: 700,
                letterSpacing: "0.04em",
                color: "var(--sm-text-faint)",
                textTransform: "uppercase",
              }}
            >
              {d}
            </div>
          ))}
          {cells.map((date, i) => {
            const key = date ? dateKey(date) : `blank-${i}`;
            const dayPosts = date ? (postsByDay.get(dateKey(date)) ?? []) : [];
            const isToday = date && dateKey(date) === todayKey;
            const isDragOver = date && dragOverKey === key;
            return (
              <div
                key={key}
                onClick={() => date && openCompose(date)}
                onDragOver={(e) => {
                  if (!date) return;
                  e.preventDefault();
                  if (dragOverKey !== key) setDragOverKey(key);
                }}
                onDragLeave={() => setDragOverKey((prev) => (prev === key ? null : prev))}
                onDrop={(e) => date && handleDrop(e, date)}
                style={{
                  minHeight: 92,
                  background: isDragOver ? "var(--sm-surface-hi)" : date ? "var(--sm-surface)" : "rgba(24,24,24,0.4)",
                  padding: 6,
                  cursor: date ? "pointer" : "default",
                  boxShadow: isDragOver ? "inset 0 0 0 1px var(--sm-copper-hi)" : "none",
                }}
              >
                {date && (
                  <>
                    <div style={{ display: "flex", alignItems: "center", justifyContent: "space-between", marginBottom: 4 }}>
                      <p style={{ margin: 0, fontSize: 12, fontWeight: 600, color: isToday ? "var(--sm-copper)" : "var(--sm-text-dim)" }}>
                        {date.getDate()}
                      </p>
                      <Plus width={11} height={11} style={{ color: "var(--sm-text-faint)" }} />
                    </div>
                    <div style={{ display: "flex", flexDirection: "column", gap: 4 }}>
                      {dayPosts.slice(0, 3).map((post) => {
                        const platforms = Array.from(new Set(post.targets.map((t) => t.account.platform)));
                        const editable = EDITABLE_STATUSES.has(post.status);
                        return (
                          <div
                            key={post.id}
                            title={post.content}
                            draggable={editable}
                            onDragStart={(e) => editable && handleDragStart(e, post)}
                            onClick={(e) => e.stopPropagation()}
                            style={{
                              display: "flex",
                              alignItems: "center",
                              gap: 4,
                              overflow: "hidden",
                              textOverflow: "ellipsis",
                              whiteSpace: "nowrap",
                              borderRadius: 6,
                              background: "var(--sm-surface-hi)",
                              padding: "2px 6px",
                              fontSize: 10,
                              cursor: editable ? "grab" : "default",
                            }}
                          >
                            <span
                              style={{
                                height: 6,
                                width: 6,
                                flex: "none",
                                borderRadius: 999,
                                background: STATUS_DOT_COLOR[post.status] ?? "var(--sm-text-faint)",
                              }}
                            />
                            {platforms.slice(0, 3).map((p) => {
                              const key2 = platformKeyFromEnum(p);
                              const Icon = key2 ? SOCIALS_PLATFORM_META[key2].icon : null;
                              return Icon ? <Icon key={p} width={10} height={10} style={{ flex: "none" }} /> : null;
                            })}
                            <span style={{ overflow: "hidden", textOverflow: "ellipsis", whiteSpace: "nowrap" }}>{post.content}</span>
                          </div>
                        );
                      })}
                      {dayPosts.length > 3 && (
                        <p style={{ fontSize: 10, color: "var(--sm-text-faint)" }}>+{dayPosts.length - 3} more</p>
                      )}
                    </div>
                  </>
                )}
              </div>
            );
          })}
        </div>
      )}

      <SuiteModal
        open={composeDate !== null}
        onClose={() => setComposeDate(null)}
        title={composeDate ? `New post · ${composeDate.toLocaleDateString("en-US", { weekday: "long", month: "long", day: "numeric" })}` : "New post"}
      >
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
                const platKey = platformKeyFromEnum(account.platform);
                const meta = platKey ? SOCIALS_PLATFORM_META[platKey] : undefined;
                const Icon = meta?.icon;
                const selected = composeAccountIds.includes(account.id);
                return (
                  <span
                    key={account.id}
                    className={selected ? "pill active" : "pill"}
                    style={{ cursor: "pointer" }}
                    onClick={() => toggleComposeAccount(account.id)}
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

            <textarea
              value={composeContent}
              onChange={(e) => setComposeContent(e.target.value)}
              placeholder="What's this post about?"
              rows={4}
              style={{
                width: "100%",
                minHeight: 90,
                background: "var(--sm-surface)",
                border: "1px solid var(--sm-border)",
                borderRadius: 14,
                padding: 14,
                color: "var(--sm-text)",
                fontFamily: "var(--sm-font-body)",
                fontSize: 14,
                resize: "vertical",
                marginBottom: 14,
              }}
            />

            <div style={{ display: "flex", alignItems: "center", justifyContent: "space-between", flexWrap: "wrap", gap: 12 }}>
              <label style={{ display: "flex", alignItems: "center", gap: 8, fontSize: 12, color: "var(--sm-text-dim)" }}>
                Time
                <input
                  type="time"
                  value={composeTime}
                  onChange={(e) => setComposeTime(e.target.value)}
                  className="field-sm"
                />
              </label>
              <button type="button" className="btn btn-primary" onClick={submitCompose} disabled={composeSubmitting}>
                {composeSubmitting && <Loader2 width={14} height={14} className="animate-spin" />}
                Schedule post
              </button>
            </div>

            {composeError && <p style={{ fontSize: 13, color: "var(--sm-red)", marginTop: 10 }}>{composeError}</p>}
          </>
        )}
      </SuiteModal>
    </div>
  );
}
