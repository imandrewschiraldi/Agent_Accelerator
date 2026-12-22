"use client";

import { useEffect, useState } from "react";
import Link from "next/link";
import { Users, Calendar, Heart, Scissors, Quote, Send, Loader2, Sparkles } from "lucide-react";
import { SOCIALS_PLATFORM_META, type SocialsPlatformKey } from "@/components/portal/Sidebar";
import { ProfileMenu } from "@/components/portal/ProfileMenu";

type Role = "ADMIN" | "MANAGER" | "AGENT";
type Profile = { name: string; profileImageUrl: string | null };

type QueueItem = {
  id: string;
  content: string;
  status: string;
  scheduledAt: string | null;
  platforms: string[];
};

type RecentClip = {
  id: string;
  caption: string;
  hookScore: number | null;
  durationSeconds: number;
  platforms: string[];
};

type DashboardData = {
  userName: string | null;
  platformsConnected: number;
  postsThisWeek: number;
  clipSegments: number;
  sourceVideos: number;
  quoteQueueRemaining: number;
  queue: QueueItem[];
  recentClips: RecentClip[];
};

const PLATFORM_ENUM_TO_KEY: Record<string, SocialsPlatformKey> = {
  INSTAGRAM: "instagram",
  LINKEDIN: "linkedin",
  X: "x",
  THREADS: "threads",
  TIKTOK: "tiktok",
};

function formatDuration(totalSeconds: number): string {
  const minutes = Math.floor(totalSeconds / 60);
  const seconds = totalSeconds % 60;
  return `${minutes}:${String(seconds).padStart(2, "0")}`;
}

// Noon-cutoff "Good morning"/"Good afternoon", same spec as
// AtlasAssistant's buildWakeGreeting, but read in the viewer's browser
// (this page has no profile time zone fetched) rather than a server clock.
function partOfDay(): string {
  return new Date().getHours() < 12 ? "Good morning" : "Good afternoon";
}

export function SocialsDashboard() {
  const [data, setData] = useState<DashboardData | null>(null);
  const [askInput, setAskInput] = useState("");
  const [asking, setAsking] = useState(false);
  const [askReply, setAskReply] = useState<string | null>(null);
  // The dashboard header's own avatar/settings menu — not rendered by
  // TopBarActions here (it bails out for /socials, see its own comment),
  // so this fetches the same /api/profile every other ProfileMenu caller
  // uses rather than duplicating profile fields onto the dashboard route.
  const [profile, setProfile] = useState<Profile | null>(null);
  const [role, setRole] = useState<Role>("AGENT");

  function loadDashboard() {
    fetch("/api/socials/dashboard")
      .then((res) => (res.ok ? res.json() : null))
      .then((json) => json && setData(json));
  }

  useEffect(() => {
    loadDashboard();
    fetch("/api/profile")
      .then((res) => (res.ok ? res.json() : null))
      .then((json: { profile: (Profile & { role: Role }) | null } | null) => {
        if (!json?.profile) return;
        setProfile(json.profile);
        setRole(json.profile.role);
      });
  }, []);

  async function submitAsk() {
    const message = askInput.trim();
    if (!message || asking) return;
    setAsking(true);
    setAskReply(null);
    const res = await fetch("/api/socials/ask", {
      method: "POST",
      headers: { "content-type": "application/json" },
      body: JSON.stringify({ message }),
    });
    const result = (await res.json()) as { reply?: string; error?: string; scheduledCount?: number };
    setAsking(false);
    setAskReply(result.reply ?? result.error ?? "Something went wrong.");
    if (result.scheduledCount) {
      setAskInput("");
      loadDashboard();
    }
  }

  const firstName = data?.userName?.split(" ")[0] || data?.userName || "";
  const greeting = `${partOfDay()}${firstName ? `, ${firstName}` : ""} — let's grow your personal brand`;

  return (
    <div style={{ paddingTop: 6 }}>
      <div className="topbar">
        <div>
          <p className="eyebrow">
            {new Date().toLocaleDateString(undefined, { weekday: "long", month: "long", day: "numeric" })}
          </p>
          <h1 className="h1">{greeting}</h1>
        </div>
        {data && (
          <div style={{ display: "flex", alignItems: "center", gap: 14 }}>
            <span className="ai-chip">
              <Sparkles width={11} height={11} />
              {data.platformsConnected} platform{data.platformsConnected === 1 ? "" : "s"} connected
            </span>
            <ProfileMenu profile={profile} name={firstName || "Account"} role={role} collapsed showTour={false} menuAlign="down" />
          </div>
        )}
      </div>

      {!data ? (
        <p style={{ fontSize: 13, color: "var(--sm-text-dim)" }}>Loading…</p>
      ) : (
        <>
          <div className="ask-bar">
            <Quote width={16} height={16} style={{ color: "var(--sm-copper)", flex: "none" }} />
            <input
              type="text"
              value={askInput}
              onChange={(e) => setAskInput(e.target.value)}
              onKeyDown={(e) => {
                if (e.key === "Enter" && !e.shiftKey) {
                  e.preventDefault();
                  submitAsk();
                }
              }}
              placeholder='Try: "Schedule the next 100 quotes, 3x a day for the next month, to X and Threads"'
              disabled={asking}
            />
            <button className="send" type="button" onClick={submitAsk} disabled={asking || !askInput.trim()}>
              {asking ? <Loader2 width={13} height={13} className="animate-spin" /> : <Send width={13} height={13} />}
              {asking ? "" : "Ask"}
            </button>
          </div>
          {askReply && (
            <div className="card" style={{ marginBottom: 18, fontSize: 13, color: "var(--sm-text-dim)" }}>
              {askReply}
            </div>
          )}

          <div className="grid-4" style={{ marginBottom: 18 }}>
            <div className="stat-card">
              <div className="stat-top">
                <span className="stat-label">Posts this week</span>
                <div className="stat-icon" style={{ background: "rgba(251,146,60,0.16)", color: "var(--sm-orange)" }}>
                  <Calendar width={15} height={15} />
                </div>
              </div>
              <div className="stat-value">{data.postsThisWeek}</div>
            </div>
            <div className="stat-card">
              <div className="stat-top">
                <span className="stat-label">Platforms connected</span>
                <div className="stat-icon" style={{ background: "rgba(198,109,53,0.16)", color: "var(--sm-copper)" }}>
                  <Users width={15} height={15} />
                </div>
              </div>
              <div className="stat-value">{data.platformsConnected}</div>
            </div>
            <div className="stat-card">
              <div className="stat-top">
                <span className="stat-label">Clips generated</span>
                <div className="stat-icon" style={{ background: "rgba(52,211,153,0.16)", color: "var(--sm-green)" }}>
                  <Scissors width={15} height={15} />
                </div>
              </div>
              <div className="stat-value">{data.clipSegments}</div>
              <span className="delta up">From {data.sourceVideos} source videos</span>
            </div>
            <div className="stat-card">
              <div className="stat-top">
                <span className="stat-label">Quote queue</span>
                <div className="stat-icon" style={{ background: "rgba(34,211,238,0.16)", color: "var(--sm-cyan)" }}>
                  <Quote width={15} height={15} />
                </div>
              </div>
              <div className="stat-value">{data.quoteQueueRemaining}</div>
              <span style={{ fontSize: 11.5, color: "var(--sm-text-faint)" }}>quotes left to post</span>
            </div>
          </div>

          <div className="grid-2" style={{ alignItems: "start" }}>
            <div className="card">
              <div className="card-head">
                <h2 className="h2">Today&apos;s queue</h2>
                <Link href="/socials/composer" className="btn btn-outline btn-sm">
                  View all
                </Link>
              </div>
              {data.queue.length === 0 ? (
                <p style={{ fontSize: 13, color: "var(--sm-text-dim)" }}>Nothing queued yet.</p>
              ) : (
                data.queue.map((item) => (
                  <div key={item.id} className="list-row">
                    <div style={{ display: "flex", gap: 4 }}>
                      {item.platforms.map((p, i) => {
                        const key = PLATFORM_ENUM_TO_KEY[p];
                        const meta = key ? SOCIALS_PLATFORM_META[key] : undefined;
                        const Icon = meta?.icon;
                        return (
                          <span key={i} className="plat-icon" style={{ background: meta?.brandColor ?? "var(--sm-surface-hi)" }}>
                            {Icon && <Icon width={11} height={11} />}
                          </span>
                        );
                      })}
                    </div>
                    <div style={{ flex: 1, minWidth: 0 }}>
                      <div
                        style={{
                          fontSize: 13,
                          fontWeight: 600,
                          overflow: "hidden",
                          textOverflow: "ellipsis",
                          whiteSpace: "nowrap",
                        }}
                      >
                        {item.content}
                      </div>
                      <div style={{ fontSize: 11.5, color: "var(--sm-text-faint)" }}>
                        {item.scheduledAt ? new Date(item.scheduledAt).toLocaleString() : "Not scheduled"}
                      </div>
                    </div>
                    <span
                      className="pill"
                      style={item.status === "PENDING_APPROVAL" ? { color: "var(--sm-orange)", borderColor: "rgba(251,146,60,0.4)" } : undefined}
                    >
                      {item.status === "PENDING_APPROVAL" ? "Needs review" : "Scheduled"}
                    </span>
                  </div>
                ))
              )}
            </div>

            <div className="card">
              <div className="card-head">
                <h2 className="h2">Suggestions</h2>
              </div>
              <div style={{ display: "flex", flexDirection: "column", gap: 10 }}>
                {data.quoteQueueRemaining > 0 && (
                  <div className="list-row">
                    <div className="stat-icon" style={{ background: "rgba(34,211,238,0.16)", color: "var(--sm-cyan)" }}>
                      <Quote width={14} height={14} />
                    </div>
                    <div style={{ flex: 1, minWidth: 0 }}>
                      <div style={{ fontSize: 13, fontWeight: 600 }}>Quote queue has {data.quoteQueueRemaining} quotes left</div>
                      <div style={{ fontSize: 11.5, color: "var(--sm-text-faint)" }}>Posted automatically on the daily schedule — see Quote Bank.</div>
                    </div>
                    <Link href="/socials/quote-bank" className="btn btn-ghost btn-sm" style={{ flex: "none" }}>
                      Open
                    </Link>
                  </div>
                )}
                {data.platformsConnected < 5 && (
                  <div className="list-row">
                    <div className="stat-icon" style={{ background: "rgba(198,109,53,0.16)", color: "var(--sm-copper)" }}>
                      <Heart width={14} height={14} />
                    </div>
                    <div style={{ flex: 1, minWidth: 0 }}>
                      <div style={{ fontSize: 13, fontWeight: 600 }}>Connect more platforms</div>
                      <div style={{ fontSize: 11.5, color: "var(--sm-text-faint)" }}>
                        {data.platformsConnected} of 5 connected — reach more of your audience.
                      </div>
                    </div>
                    <Link href="/socials/connections" className="btn btn-ghost btn-sm" style={{ flex: "none" }}>
                      Connect
                    </Link>
                  </div>
                )}
                {data.quoteQueueRemaining === 0 && data.platformsConnected >= 5 && (
                  <p style={{ fontSize: 13, color: "var(--sm-text-dim)" }}>Nothing new to suggest right now.</p>
                )}
              </div>
            </div>
          </div>

          <div className="card" style={{ marginTop: 18 }}>
            <div className="card-head">
              <h2 className="h2">Recent clips</h2>
              <Link href="/socials/clips" className="btn btn-outline btn-sm">
                Open Clips Studio
              </Link>
            </div>
            {data.recentClips.length === 0 ? (
              <p style={{ fontSize: 13, color: "var(--sm-text-dim)" }}>No clips generated yet.</p>
            ) : (
              <div className="grid-4">
                {data.recentClips.map((clip) => (
                  <div key={clip.id} className="clip-card">
                    <div className="clip-thumb">
                      {clip.hookScore !== null && <span className="score-badge">{clip.hookScore} hook</span>}
                      <span className="dur-badge">{formatDuration(clip.durationSeconds)}</span>
                      <div className="clip-caption">{clip.caption}</div>
                    </div>
                    <div style={{ padding: "10px 12px", display: "flex", alignItems: "center", justifyContent: "space-between", gap: 8 }}>
                      <div style={{ display: "flex", gap: 4 }}>
                        {clip.platforms.map((p, i) => {
                          const key = PLATFORM_ENUM_TO_KEY[p];
                          const meta = key ? SOCIALS_PLATFORM_META[key] : undefined;
                          const Icon = meta?.icon;
                          return (
                            <span key={i} className="plat-icon" style={{ background: meta?.brandColor ?? "var(--sm-surface-hi)" }}>
                              {Icon && <Icon width={11} height={11} />}
                            </span>
                          );
                        })}
                      </div>
                      <Link href="/socials/clips" className="btn btn-ghost btn-sm">
                        Schedule
                      </Link>
                    </div>
                  </div>
                ))}
              </div>
            )}
          </div>
        </>
      )}
    </div>
  );
}
