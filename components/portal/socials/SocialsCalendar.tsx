"use client";

import { useEffect, useMemo, useState } from "react";
import { ChevronLeft, ChevronRight, Loader2 } from "lucide-react";
import { SOCIALS_PLATFORM_META, type SocialsPlatformKey } from "@/components/portal/Sidebar";

type PostRow = {
  id: string;
  content: string;
  status: string;
  scheduledAt: string | null;
  targets: { account: { platform: string } }[];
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
  const [cursor, setCursor] = useState(() => new Date());

  useEffect(() => {
    fetch("/api/socials/posts")
      .then((res) => (res.ok ? res.json() : null))
      .then((data: { posts: PostRow[] } | null) => setPosts(data?.posts ?? []));
  }, []);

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
            return (
              <div
                key={key}
                style={{
                  minHeight: 92,
                  background: date ? "var(--sm-surface)" : "rgba(24,24,24,0.4)",
                  padding: 6,
                }}
              >
                {date && (
                  <>
                    <p style={{ marginBottom: 4, fontSize: 12, fontWeight: 600, color: isToday ? "var(--sm-copper)" : "var(--sm-text-dim)" }}>
                      {date.getDate()}
                    </p>
                    <div style={{ display: "flex", flexDirection: "column", gap: 4 }}>
                      {dayPosts.slice(0, 3).map((post) => {
                        const platforms = Array.from(new Set(post.targets.map((t) => t.account.platform)));
                        return (
                          <div
                            key={post.id}
                            title={post.content}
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
    </div>
  );
}
