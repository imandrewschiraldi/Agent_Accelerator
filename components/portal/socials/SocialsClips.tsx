"use client";

import { useEffect, useRef, useState } from "react";
import Link from "next/link";
import { ArrowRight, Loader2, Lock, Play, Trash2, Upload } from "lucide-react";
import { Card } from "@/components/ui/Card";
import { Button } from "@/components/ui/Button";
import { cn } from "@/lib/cn";
import { uploadTrainingVideo } from "@/lib/clientVideoUpload";
import { SOCIALS_PLATFORM_KEYS, SOCIALS_PLATFORM_META } from "@/components/portal/Sidebar";

type ClipRow = {
  id: string;
  title: string;
  sourceVideoUrl: string;
  status: string;
  createdAt: string;
  segments: unknown[];
};

const STATUS_LABEL: Record<string, string> = {
  UPLOADING: "Uploading…",
  QUEUED: "Queued — waiting on transcription",
  TRANSCRIBING: "Transcribing…",
  CLIPPING: "Cutting clips…",
  COMPLETED: "Ready",
  FAILED: "Failed",
};

function statusBadgeClass(status: string) {
  if (status === "COMPLETED") return "border-emerald-500/40 text-emerald-300";
  if (status === "FAILED") return "border-red-500/40 text-red-300";
  return "border-border text-muted";
}

function uploadedAgo(iso: string) {
  const minutes = Math.round((Date.now() - new Date(iso).getTime()) / 60000);
  if (minutes < 1) return "just now";
  if (minutes < 60) return `${minutes}m ago`;
  const hours = Math.round(minutes / 60);
  if (hours < 24) return `${hours}h ago`;
  return `${Math.round(hours / 24)}d ago`;
}

const PROVIDERS = ["OpusClip", "Submagic", "Other (custom endpoint)"] as const;

const CAPTION_STYLES = [
  { id: "bold", label: "BOLD POP", sub: "Punchy, word-by-word", display: true, color: "#fff" },
  { id: "minimal", label: "Minimal", sub: "Clean, single line", display: false, color: "var(--text-dim)" },
  { id: "neon", label: "NEON", sub: "Glow outline", display: true, color: "var(--cyan, #4dd0e1)" },
  { id: "handwritten", label: "Handwritten", sub: "Casual marker", display: false, color: "var(--text-dim)" },
] as const;

// Illustrative example clips — NOT generated from a real upload (none of
// this app's own uploaded videos have ever actually been processed; see
// the "Setup required" card above). Shown as a clearly-labeled preview of
// the finished look so the page isn't just an empty placeholder, without
// implying any of this user's own real uploads produced these.
const EXAMPLE_CLIPS = [
  { id: "ex-1", score: 94, duration: "0:24", caption: "YOU WON'T FIND THIS IN COLLEGE", platforms: ["instagram", "tiktok"] },
  { id: "ex-2", score: 88, duration: "0:31", caption: "THE $400K MISTAKE I ALMOST MADE", platforms: ["threads", "x"] },
  { id: "ex-3", score: 91, duration: "0:46", caption: "DISCIPLINE > MOTIVATION EVERY TIME", platforms: ["instagram", "tiktok"] },
  { id: "ex-4", score: 79, duration: "0:19", caption: "RECRUITING IS A NUMBERS GAME", platforms: ["linkedin"] },
  { id: "ex-5", score: 85, duration: "0:28", caption: "MY FIRST YEAR WAS BRUTAL", platforms: ["instagram", "threads"] },
  { id: "ex-6", score: 96, duration: "0:17", caption: "THIS CHANGED EVERYTHING FOR ME", platforms: ["instagram", "tiktok", "threads"] },
] as const;

export function SocialsClips() {
  const [clips, setClips] = useState<ClipRow[] | null>(null);
  const [uploading, setUploading] = useState(false);
  const [progress, setProgress] = useState(0);
  const [error, setError] = useState<string | null>(null);
  const fileInputRef = useRef<HTMLInputElement>(null);

  const [provider, setProvider] = useState("");
  const [apiKey, setApiKey] = useState("");
  const [connectedPreview, setConnectedPreview] = useState<string | null>(null);
  const [captionStyle, setCaptionStyle] = useState<(typeof CAPTION_STYLES)[number]["id"]>("bold");
  const [generateNote, setGenerateNote] = useState<string | null>(null);

  function load() {
    fetch("/api/socials/clips")
      .then((res) => (res.ok ? res.json() : null))
      .then((data: { clips: ClipRow[] } | null) => setClips(data?.clips ?? []));
  }

  useEffect(() => {
    load();
  }, []);

  async function onFileSelected(file: File) {
    setUploading(true);
    setProgress(0);
    setError(null);
    const controller = new AbortController();
    try {
      const blob = await uploadTrainingVideo(file, {
        handleUploadUrl: "/api/socials/clips/upload",
        abortSignal: controller.signal,
        onProgress: setProgress,
      });
      await fetch("/api/socials/clips", {
        method: "POST",
        headers: { "content-type": "application/json" },
        body: JSON.stringify({ title: file.name, sourceVideoUrl: blob.url }),
      });
      load();
    } catch (err) {
      setError(err instanceof Error ? err.message : "Upload failed.");
    } finally {
      setUploading(false);
    }
  }

  async function removeClip(id: string) {
    await fetch(`/api/socials/clips/${id}`, { method: "DELETE" });
    load();
  }

  return (
    <div className="space-y-5">
      <Card className="border-l-4 border-l-orange-400/70">
        <div className="mb-2 flex flex-wrap items-center justify-between gap-2">
          <h2 className="font-condensed text-base font-bold text-white">Connect your AI video engine</h2>
          <span className="inline-flex items-center gap-1 rounded-full border border-orange-400/40 px-2 py-0.5 text-[11px] font-semibold text-orange-300">
            <Lock className="h-2.5 w-2.5" />
            Setup required
          </span>
        </div>
        <p className="mb-4 max-w-[760px] text-xs leading-relaxed text-muted">
          Social Studio doesn&apos;t run the clipping/captioning AI itself — it would connect to a provider using{" "}
          <strong className="text-foreground">your own API key</strong>, billed directly to your account there.
          Picking a provider and saving a key below is a preview of that flow — it isn&apos;t wired up to a real
          integration yet, so nothing is sent or stored until the actual pipeline is built.
        </p>
        <div className="mb-4 grid gap-3 md:grid-cols-2">
          <div className="rounded-[14px] border border-border bg-surface2 p-4">
            <div className="mb-2.5 flex items-center justify-between gap-2">
              <span className="text-[13px] font-bold text-white">OpusClip</span>
              <span className="rounded-full border border-white/30 bg-white/10 px-2 py-0.5 text-[10px] font-semibold text-foreground">
                Recommended — no sales call
              </span>
            </div>
            <ol className="list-decimal space-y-1.5 pl-4 text-[12px] leading-relaxed text-muted">
              <li>
                Go to <strong className="text-foreground">opus.pro/api</strong> and create an account (or sign in if
                you already use OpusClip).
              </li>
              <li>Subscribe to any plan — API access is included on the free trial and every paid tier.</li>
              <li>
                In your OpusClip dashboard, open <strong className="text-foreground">Settings → API</strong> and
                generate a key.
              </li>
              <li>Copy the key, paste it below, choose &quot;OpusClip,&quot; and click Connect.</li>
            </ol>
            <p className="mt-2.5 text-[11px] text-muted">Billed per minute of source video, credit-based.</p>
          </div>
          <div className="rounded-[14px] border border-border bg-surface2 p-4">
            <p className="mb-2.5 text-[13px] font-bold text-white">Submagic</p>
            <ol className="list-decimal space-y-1.5 pl-4 text-[12px] leading-relaxed text-muted">
              <li>
                Go to <strong className="text-foreground">submagic.co/api</strong> and create an account.
              </li>
              <li>Choose a plan that includes API access.</li>
              <li>
                From your dashboard, open the <strong className="text-foreground">API</strong> section and generate a
                key.
              </li>
              <li>Copy the key, paste it below, choose &quot;Submagic,&quot; and click Connect.</li>
            </ol>
            <p className="mt-2.5 text-[11px] text-muted">
              Long-form → clips runs through its &quot;Magic Clips&quot; endpoint.
            </p>
          </div>
        </div>
        <form
          className="flex flex-wrap items-center gap-2"
          onSubmit={(e) => {
            e.preventDefault();
            if (!provider || !apiKey.trim()) return;
            setConnectedPreview(provider);
          }}
        >
          <select
            value={provider}
            onChange={(e) => setProvider(e.target.value)}
            className="rounded-lg border border-border bg-surface2 px-3 py-1.5 text-xs font-semibold text-foreground outline-none"
          >
            <option value="">Choose provider…</option>
            {PROVIDERS.map((p) => (
              <option key={p} value={p}>
                {p}
              </option>
            ))}
          </select>
          <input
            type="password"
            value={apiKey}
            onChange={(e) => setApiKey(e.target.value)}
            placeholder="Paste API key"
            className="w-56 rounded-lg border border-border bg-surface2 px-3 py-1.5 text-xs text-foreground outline-none placeholder:text-muted"
          />
          <Button type="submit" disabled={!provider || !apiKey.trim()}>
            Connect
          </Button>
        </form>
        {connectedPreview && (
          <p className="mt-2.5 text-xs text-emerald-300">
            Looks good — once the real pipeline is built, clip generation will run through {connectedPreview}.
          </p>
        )}
      </Card>

      <Card>
        <h2 className="font-condensed mb-2 text-base font-bold text-white">Connect your social accounts</h2>
        <p className="mb-3.5 max-w-[760px] text-xs leading-relaxed text-muted">
          Clips post out through your own connected accounts — never a shared or platform-owned one. No API key
          needed here: in Connections, click Connect next to a platform, log in when prompted, and approve access
          once.
        </p>
        <div className="flex flex-wrap items-center justify-between gap-3">
          <div className="flex gap-1.5">
            {SOCIALS_PLATFORM_KEYS.map((key) => {
              const meta = SOCIALS_PLATFORM_META[key];
              const Icon = meta.icon;
              return (
                <span
                  key={key}
                  title={meta.label}
                  className="flex h-5 w-5 items-center justify-center rounded-[6px] text-white"
                  style={{ background: meta.brandColor }}
                >
                  <Icon className="h-2.5 w-2.5" />
                </span>
              );
            })}
          </div>
          <Link
            href="/socials/connections"
            className="inline-flex items-center gap-1.5 rounded-lg border border-border px-3 py-1.5 text-xs font-semibold text-muted transition-colors hover:border-copper-dim-gradient hover:text-foreground"
          >
            Open Accounts
            <ArrowRight className="h-3 w-3" />
          </Link>
        </div>
      </Card>

      <Card>
        <div className="mb-3 flex items-center justify-between">
          <h3 className="font-condensed text-sm font-extrabold uppercase tracking-wide text-white">Upload a video</h3>
          <Button type="button" onClick={() => fileInputRef.current?.click()} disabled={uploading}>
            {uploading ? <Loader2 className="h-3.5 w-3.5 animate-spin" /> : <Upload className="h-3.5 w-3.5" />}
            {uploading ? `${Math.round(progress)}%` : "Choose video"}
          </Button>
          <input
            ref={fileInputRef}
            type="file"
            accept="video/mp4,video/webm,video/quicktime"
            className="hidden"
            onChange={(e) => {
              const file = e.target.files?.[0];
              if (file) onFileSelected(file);
              e.target.value = "";
            }}
          />
        </div>
        {error && <p className="text-sm text-red-400">{error}</p>}
      </Card>

      {clips === null ? (
        <Card>
          <p className="flex items-center gap-1.5 text-sm text-muted">
            <Loader2 className="h-3.5 w-3.5 animate-spin" /> Loading…
          </p>
        </Card>
      ) : clips.length === 0 ? (
        <Card>
          <p className="text-sm text-muted">Nothing uploaded yet.</p>
        </Card>
      ) : (
        <div className="space-y-3">
          {clips.map((clip) => (
            <Card key={clip.id}>
              <div className="flex flex-wrap items-center gap-5">
                <div
                  className="flex aspect-video w-[170px] shrink-0 items-center justify-center rounded-[14px] border border-border"
                  style={{ background: "linear-gradient(160deg, #282828, #151515)" }}
                >
                  <Play className="h-6 w-6 text-muted" />
                </div>
                <div className="min-w-[220px] flex-1">
                  <p className="mb-0.5 truncate text-[14.5px] font-bold text-white">{clip.title}</p>
                  <div className="mb-3 flex flex-wrap items-center gap-1.5 text-xs text-muted">
                    <span>Uploaded {uploadedAgo(clip.createdAt)}</span>
                    <span>·</span>
                    <span
                      className={cn(
                        "inline-flex items-center rounded-full border px-2 py-0.5 text-[10.5px] font-semibold",
                        statusBadgeClass(clip.status),
                      )}
                    >
                      {STATUS_LABEL[clip.status] ?? clip.status}
                    </span>
                  </div>
                  <div className="flex flex-wrap gap-1.5">
                    <span className="rounded-full border border-white/30 bg-white/10 px-2 py-0.5 text-[11px] font-semibold text-foreground">
                      Clip length: 15–60s
                    </span>
                    <span className="rounded-full border border-border px-2 py-0.5 text-[11px] font-semibold text-muted">
                      Captions: Auto
                    </span>
                    <span className="rounded-full border border-border px-2 py-0.5 text-[11px] font-semibold text-muted">
                      B-roll: On
                    </span>
                    <span className="rounded-full border border-border px-2 py-0.5 text-[11px] font-semibold text-muted">
                      Unlimited clips
                    </span>
                  </div>
                </div>
                <Button
                  type="button"
                  className="shrink-0"
                  onClick={() => setGenerateNote(clip.id)}
                >
                  Generate clips
                </Button>
              </div>
              {generateNote === clip.id && (
                <p className="mt-3 border-t border-border pt-3 text-xs text-muted">
                  Clip generation isn&apos;t wired up to a real provider yet — see &quot;Connect your AI video
                  engine&quot; above.
                </p>
              )}
              <Button variant="ghost" onClick={() => removeClip(clip.id)} className="mt-2 !px-2 text-xs">
                <Trash2 className="h-3 w-3" />
                Remove upload
              </Button>
            </Card>
          ))}
        </div>
      )}

      <Card>
        <h2 className="font-condensed mb-3 text-base font-bold text-white">Caption style</h2>
        <div className="grid grid-cols-2 gap-3 sm:grid-cols-4">
          {CAPTION_STYLES.map((style) => (
            <button
              key={style.id}
              type="button"
              onClick={() => setCaptionStyle(style.id)}
              className={cn(
                "rounded-xl border bg-surface2 p-3.5 text-center transition-colors",
                captionStyle === style.id ? "border-copper-dim-gradient" : "border-border",
              )}
            >
              <div
                className={cn("mb-1.5", style.display ? "font-condensed font-bold" : "font-sans")}
                style={{ fontSize: style.display ? 14 : 13, color: style.color }}
              >
                {style.label}
              </div>
              <div className="text-[10.5px] text-muted">{style.sub}</div>
            </button>
          ))}
        </div>
      </Card>

      <div className="flex items-center justify-between gap-3">
        <h2 className="font-condensed text-lg font-bold text-white">
          Example clips <span className="text-xs font-normal text-muted">— preview of the finished look</span>
        </h2>
      </div>
      <div className="grid grid-cols-2 gap-4 sm:grid-cols-3 lg:grid-cols-4">
        {EXAMPLE_CLIPS.map((clip) => (
          <div key={clip.id} className="flex flex-col overflow-hidden rounded-[10px] border border-border bg-surface">
            <div
              className="relative flex aspect-[9/16] items-end p-3"
              style={{ background: "linear-gradient(165deg, #242424, #151515 60%)" }}
            >
              <span className="absolute top-2.5 left-2.5 rounded-full bg-black/70 px-2 py-1 text-[10.5px] font-bold text-emerald-300 backdrop-blur-sm">
                {clip.score} hook
              </span>
              <span className="absolute top-2.5 right-2.5 rounded-[7px] bg-black/70 px-1.5 py-1 text-[10.5px] font-semibold text-muted">
                {clip.duration}
              </span>
              <p
                className="font-condensed text-[15px] leading-tight font-bold text-white"
                style={{ textShadow: "0 2px 10px rgba(0,0,0,0.5)" }}
              >
                {clip.caption}
              </p>
            </div>
            <div className="p-3">
              <div className="mb-2 flex gap-1">
                {clip.platforms.map((key) => {
                  const meta = SOCIALS_PLATFORM_META[key];
                  const Icon = meta.icon;
                  return (
                    <span
                      key={key}
                      className="flex h-5 w-5 items-center justify-center rounded-[6px] text-white"
                      style={{ background: meta.brandColor }}
                    >
                      <Icon className="h-2.5 w-2.5" />
                    </span>
                  );
                })}
              </div>
              <div className="flex gap-1.5">
                <Button variant="ghost" className="flex-1 !px-2 text-xs" disabled>
                  Edit
                </Button>
                <Button className="flex-1 !px-2 text-xs" disabled>
                  Schedule
                </Button>
              </div>
            </div>
          </div>
        ))}
      </div>
    </div>
  );
}
