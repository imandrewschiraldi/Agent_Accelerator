"use client";

import { useEffect, useRef, useState } from "react";
import Link from "next/link";
import { ArrowRight, Loader2, Lock, Play, Trash2, Upload } from "lucide-react";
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

function statusPillStyle(status: string): React.CSSProperties | undefined {
  if (status === "COMPLETED") return { color: "#8ef0c8", borderColor: "rgba(52,211,153,0.4)" };
  if (status === "FAILED") return { color: "#f5a3a3", borderColor: "rgba(248,113,113,0.4)" };
  return undefined;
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
  { id: "minimal", label: "Minimal", sub: "Clean, single line", display: false, color: "var(--sm-text-dim)" },
  { id: "neon", label: "NEON", sub: "Glow outline", display: true, color: "var(--sm-cyan)" },
  { id: "handwritten", label: "Handwritten", sub: "Casual marker", display: false, color: "var(--sm-text-dim)" },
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
    <div>
      <div className="card" style={{ marginBottom: 18, borderColor: "rgba(251,146,60,0.3)" }}>
        <div className="card-head">
          <h2 className="h2">Connect your AI video engine</h2>
          <span className="pill" style={{ color: "var(--sm-orange)", borderColor: "rgba(251,146,60,0.4)" }}>
            <Lock width={11} height={11} style={{ marginRight: 4, verticalAlign: -1.5 }} />
            Setup required
          </span>
        </div>
        <p style={{ margin: "0 0 16px", fontSize: 12.5, color: "var(--sm-text-dim)", lineHeight: 1.6, maxWidth: 760 }}>
          Social Studio doesn&apos;t run the clipping/captioning AI itself — it would connect to a provider using{" "}
          <strong style={{ color: "var(--sm-text)" }}>your own API key</strong>, billed directly to your account
          there. Picking a provider and saving a key below is a preview of that flow — it isn&apos;t wired up to a
          real integration yet, so nothing is sent or stored until the actual pipeline is built.
        </p>
        <div className="grid-2" style={{ marginBottom: 18 }}>
          <div style={{ background: "var(--sm-surface-hi)", border: "1px solid var(--sm-border)", borderRadius: 14, padding: 16 }}>
            <div style={{ display: "flex", alignItems: "center", justifyContent: "space-between", gap: 8, marginBottom: 11 }}>
              <span style={{ fontWeight: 700, fontSize: 13 }}>OpusClip</span>
              <span className="pill active" style={{ fontSize: 10 }}>
                Recommended — no sales call
              </span>
            </div>
            <ol style={{ margin: "0 0 10px", paddingLeft: 18, fontSize: 12, color: "var(--sm-text-dim)", lineHeight: 1.85 }}>
              <li>
                Go to <strong style={{ color: "var(--sm-text)" }}>opus.pro/api</strong> and create an account (or
                sign in if you already use OpusClip).
              </li>
              <li>Subscribe to any plan — API access is included on the free trial and every paid tier.</li>
              <li>
                In your OpusClip dashboard, open <strong style={{ color: "var(--sm-text)" }}>Settings → API</strong>{" "}
                and generate a key.
              </li>
              <li>Copy the key, paste it below, choose &quot;OpusClip,&quot; and click Connect.</li>
            </ol>
            <span style={{ fontSize: 11, color: "var(--sm-text-faint)" }}>Billed per minute of source video, credit-based.</span>
          </div>
          <div style={{ background: "var(--sm-surface-hi)", border: "1px solid var(--sm-border)", borderRadius: 14, padding: 16 }}>
            <div style={{ fontWeight: 700, fontSize: 13, marginBottom: 11 }}>Submagic</div>
            <ol style={{ margin: "0 0 10px", paddingLeft: 18, fontSize: 12, color: "var(--sm-text-dim)", lineHeight: 1.85 }}>
              <li>
                Go to <strong style={{ color: "var(--sm-text)" }}>submagic.co/api</strong> and create an account.
              </li>
              <li>Choose a plan that includes API access.</li>
              <li>
                From your dashboard, open the <strong style={{ color: "var(--sm-text)" }}>API</strong> section and
                generate a key.
              </li>
              <li>Copy the key, paste it below, choose &quot;Submagic,&quot; and click Connect.</li>
            </ol>
            <span style={{ fontSize: 11, color: "var(--sm-text-faint)" }}>
              Long-form → clips runs through its &quot;Magic Clips&quot; endpoint.
            </span>
          </div>
        </div>
        <form
          style={{ display: "flex", gap: 8, flexWrap: "wrap", alignItems: "center" }}
          onSubmit={(e) => {
            e.preventDefault();
            if (!provider || !apiKey.trim()) return;
            setConnectedPreview(provider);
          }}
        >
          <select value={provider} onChange={(e) => setProvider(e.target.value)} className="field-sm">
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
            className="field-sm"
            style={{ width: 220 }}
          />
          <button type="submit" className="btn btn-primary btn-sm" disabled={!provider || !apiKey.trim()}>
            Connect
          </button>
        </form>
        {connectedPreview && (
          <p style={{ marginTop: 10, fontSize: 12, color: "#8ef0c8" }}>
            Looks good — once the real pipeline is built, clip generation will run through {connectedPreview}.
          </p>
        )}
      </div>

      <div className="card" style={{ marginBottom: 18 }}>
        <div className="card-head">
          <h2 className="h2">Connect your social accounts</h2>
        </div>
        <p style={{ margin: "0 0 14px", fontSize: 12.5, color: "var(--sm-text-dim)", lineHeight: 1.6, maxWidth: 760 }}>
          Clips post out through your own connected accounts — never a shared or platform-owned one. No API key
          needed here: in Accounts, click Connect next to a platform, log in when prompted, and approve access once.
        </p>
        <div style={{ display: "flex", alignItems: "center", justifyContent: "space-between", flexWrap: "wrap", gap: 12 }}>
          <div style={{ display: "flex", gap: 6 }}>
            {SOCIALS_PLATFORM_KEYS.map((key) => {
              const meta = SOCIALS_PLATFORM_META[key];
              const Icon = meta.icon;
              return (
                <span key={key} title={meta.label} className="plat-icon" style={{ background: meta.brandColor }}>
                  <Icon width={11} height={11} />
                </span>
              );
            })}
          </div>
          <Link href="/socials/connections" className="btn btn-ghost btn-sm">
            Open Accounts
            <ArrowRight width={12} height={12} />
          </Link>
        </div>
      </div>

      <div className="card" style={{ marginBottom: 18 }}>
        <div style={{ display: "flex", alignItems: "center", justifyContent: "space-between", gap: 12, flexWrap: "wrap" }}>
          <h2 className="h2">Upload a video</h2>
          <button type="button" className="btn btn-primary btn-sm" onClick={() => fileInputRef.current?.click()} disabled={uploading}>
            {uploading ? <Loader2 width={14} height={14} className="animate-spin" /> : <Upload width={14} height={14} />}
            {uploading ? `${Math.round(progress)}%` : "Choose video"}
          </button>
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
        {error && <p style={{ fontSize: 13, color: "var(--sm-red)", marginTop: 8 }}>{error}</p>}
        {clips === null ? (
          <p style={{ display: "flex", alignItems: "center", gap: 6, fontSize: 13, color: "var(--sm-text-dim)", marginTop: 12 }}>
            <Loader2 width={14} height={14} className="animate-spin" /> Loading…
          </p>
        ) : clips.length === 0 ? (
          <p style={{ fontSize: 13, color: "var(--sm-text-dim)", marginTop: 12 }}>Nothing uploaded yet.</p>
        ) : null}
      </div>

      {clips && clips.length > 0 && (
        <div style={{ display: "flex", flexDirection: "column", gap: 14, marginBottom: 18 }}>
          {clips.map((clip) => (
            <div key={clip.id} className="card">
              <div style={{ display: "flex", gap: 20, alignItems: "center", flexWrap: "wrap" }}>
                <div
                  style={{
                    width: 170,
                    aspectRatio: "16/9",
                    borderRadius: 14,
                    background: "linear-gradient(160deg,#282828,#151515)",
                    flex: "none",
                    display: "flex",
                    alignItems: "center",
                    justifyContent: "center",
                    border: "1px solid var(--sm-border)",
                  }}
                >
                  <Play width={26} height={26} color="var(--sm-text-dim)" />
                </div>
                <div style={{ flex: 1, minWidth: 220 }}>
                  <div style={{ fontWeight: 700, fontSize: 14.5, marginBottom: 3 }}>{clip.title}</div>
                  <div style={{ fontSize: 12, color: "var(--sm-text-faint)", marginBottom: 12 }}>
                    Uploaded {uploadedAgo(clip.createdAt)} ·{" "}
                    <span className="pill" style={statusPillStyle(clip.status)}>
                      {STATUS_LABEL[clip.status] ?? clip.status}
                    </span>
                  </div>
                  <div style={{ display: "flex", gap: 8, flexWrap: "wrap" }}>
                    <span className="pill active">Clip length: 15–60s</span>
                    <span className="pill">Captions: Auto</span>
                    <span className="pill">B-roll: On</span>
                    <span className="pill">Unlimited clips</span>
                  </div>
                </div>
                <button type="button" className="btn btn-primary" style={{ flex: "none" }} onClick={() => setGenerateNote(clip.id)}>
                  Generate clips
                </button>
              </div>
              {generateNote === clip.id && (
                <>
                  <div className="hr" />
                  <p style={{ fontSize: 12, color: "var(--sm-text-dim)" }}>
                    Clip generation isn&apos;t wired up to a real provider yet — see &quot;Connect your AI video
                    engine&quot; above.
                  </p>
                </>
              )}
              <button
                type="button"
                className="btn btn-ghost btn-sm"
                onClick={() => removeClip(clip.id)}
                style={{ marginTop: 10 }}
              >
                <Trash2 width={12} height={12} />
                Remove upload
              </button>
            </div>
          ))}
        </div>
      )}

      <div className="card" style={{ marginBottom: 18 }}>
        <div className="card-head">
          <h2 className="h2">Caption style</h2>
        </div>
        <div className="grid-4">
          {CAPTION_STYLES.map((style) => (
            <button
              key={style.id}
              type="button"
              onClick={() => setCaptionStyle(style.id)}
              style={{
                borderRadius: 12,
                padding: 14,
                background: "var(--sm-surface-hi)",
                border: captionStyle === style.id ? "1.5px solid var(--sm-copper)" : "1px solid var(--sm-border)",
                textAlign: "center",
                cursor: "pointer",
              }}
            >
              <div
                style={{
                  fontFamily: style.display ? "var(--sm-font-display)" : "var(--sm-font-body)",
                  fontWeight: style.display ? 700 : 500,
                  fontSize: style.display ? 14 : 13,
                  color: style.color,
                  marginBottom: 6,
                }}
              >
                {style.label}
              </div>
              <div style={{ fontSize: 10.5, color: "var(--sm-text-faint)" }}>{style.sub}</div>
            </button>
          ))}
        </div>
      </div>

      <div className="card-head">
        <h2 className="h2">
          {EXAMPLE_CLIPS.length} clips generated{" "}
          <span style={{ fontSize: 12, fontWeight: 400, color: "var(--sm-text-faint)" }}>— preview of the finished look</span>
        </h2>
      </div>
      <div className="grid-4" style={{ marginTop: 14 }}>
        {EXAMPLE_CLIPS.map((clip) => (
          <div key={clip.id} className="clip-card">
            <div className="clip-thumb">
              <span className="score-badge">{clip.score} hook</span>
              <span className="dur-badge">{clip.duration}</span>
              <div className="clip-caption">{clip.caption}</div>
            </div>
            <div style={{ padding: "10px 12px" }}>
              <div style={{ display: "flex", gap: 4, marginBottom: 8 }}>
                {clip.platforms.map((key) => {
                  const meta = SOCIALS_PLATFORM_META[key as keyof typeof SOCIALS_PLATFORM_META];
                  const Icon = meta.icon;
                  return (
                    <span key={key} className="plat-icon" style={{ background: meta.brandColor }}>
                      <Icon width={11} height={11} />
                    </span>
                  );
                })}
              </div>
              <div style={{ display: "flex", gap: 6 }}>
                <button type="button" className="btn btn-ghost btn-sm" style={{ flex: 1 }} disabled>
                  Edit
                </button>
                <button type="button" className="btn btn-primary btn-sm" style={{ flex: 1 }} disabled>
                  Schedule
                </button>
              </div>
            </div>
          </div>
        ))}
      </div>
    </div>
  );
}
