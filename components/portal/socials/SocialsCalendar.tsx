"use client";

import { useEffect, useMemo, useState } from "react";
import { ChevronLeft, ChevronRight, Loader2 } from "lucide-react";
import { Card } from "@/components/ui/Card";
import { Button } from "@/components/ui/Button";
import { cn } from "@/lib/cn";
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
  facebook: "FACEBOOK",
  linkedin: "LINKEDIN",
  x: "X",
  threads: "THREADS",
  tiktok: "TIKTOK",
};
function platformKeyFromEnum(value: string): SocialsPlatformKey | undefined {
  return (Object.entries(PLATFORM_ENUM).find(([, v]) => v === value)?.[0] as SocialsPlatformKey) ?? undefined;
}

const STATUS_DOT: Record<string, string> = {
  DRAFT: "bg-muted",
  PENDING_APPROVAL: "bg-yellow-500",
  SCHEDULED: "bg-[var(--copper-metal)]",
  PUBLISHING: "bg-[var(--copper-metal)]",
  PUBLISHED: "bg-[var(--green)]",
  FAILED: "bg-red-500",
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
    <Card>
      <div className="mb-4 flex items-center justify-between">
        <h3 className="font-condensed text-base font-extrabold uppercase tracking-wide text-white">
          {firstOfMonth.toLocaleDateString("en-US", { month: "long", year: "numeric" })}
        </h3>
        <div className="flex items-center gap-2">
          <Button variant="ghost" onClick={() => setCursor(new Date(year, month - 1, 1))}>
            <ChevronLeft className="h-4 w-4" />
          </Button>
          <Button variant="ghost" onClick={() => setCursor(new Date())}>
            Today
          </Button>
          <Button variant="ghost" onClick={() => setCursor(new Date(year, month + 1, 1))}>
            <ChevronRight className="h-4 w-4" />
          </Button>
        </div>
      </div>

      {posts === null ? (
        <p className="flex items-center gap-1.5 text-sm text-muted">
          <Loader2 className="h-3.5 w-3.5 animate-spin" /> Loading…
        </p>
      ) : (
        <div className="grid grid-cols-7 gap-px overflow-hidden rounded-lg border border-border bg-border">
          {["Sun", "Mon", "Tue", "Wed", "Thu", "Fri", "Sat"].map((d) => (
            <div key={d} className="bg-surface2 px-2 py-1.5 text-center text-[11px] font-bold tracking-wide text-muted uppercase">
              {d}
            </div>
          ))}
          {cells.map((date, i) => {
            const key = date ? dateKey(date) : `blank-${i}`;
            const dayPosts = date ? (postsByDay.get(dateKey(date)) ?? []) : [];
            const isToday = date && dateKey(date) === todayKey;
            return (
              <div key={key} className={cn("min-h-[92px] bg-surface p-1.5", !date && "bg-surface/40")}>
                {date && (
                  <>
                    <p className={cn("mb-1 text-xs font-semibold", isToday ? "text-copper" : "text-muted")}>{date.getDate()}</p>
                    <div className="space-y-1">
                      {dayPosts.slice(0, 3).map((post) => {
                        const platforms = Array.from(new Set(post.targets.map((t) => t.account.platform)));
                        return (
                          <div
                            key={post.id}
                            title={post.content}
                            className="flex items-center gap-1 truncate rounded bg-surface2 px-1.5 py-0.5 text-[10px] text-white"
                          >
                            <span className={cn("h-1.5 w-1.5 shrink-0 rounded-full", STATUS_DOT[post.status] ?? "bg-muted")} />
                            {platforms.slice(0, 3).map((p) => {
                              const key2 = platformKeyFromEnum(p);
                              const Icon = key2 ? SOCIALS_PLATFORM_META[key2].icon : null;
                              return Icon ? <Icon key={p} className="h-2.5 w-2.5 shrink-0" /> : null;
                            })}
                            <span className="truncate">{post.content}</span>
                          </div>
                        );
                      })}
                      {dayPosts.length > 3 && <p className="text-[10px] text-muted">+{dayPosts.length - 3} more</p>}
                    </div>
                  </>
                )}
              </div>
            );
          })}
        </div>
      )}
    </Card>
  );
}
