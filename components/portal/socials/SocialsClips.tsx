"use client";

import { useEffect, useRef, useState } from "react";
import Link from "next/link";
import { ArrowRight, Check, Loader2, Play, ShieldAlert, Trash2, Upload, X } from "lucide-react";
import { uploadTrainingVideo } from "@/lib/clientVideoUpload";
import { SOCIALS_PLATFORM_KEYS, SOCIALS_PLATFORM_META } from "@/components/portal/Sidebar";

type ClipSegmentRow = {
  id: string;
  title: string;
  videoUrl: string;
  startSeconds: number;
  endSeconds: number;
  hookScore: number | null;
  suggestedCaption: string | null;
  complianceStatus: "CLEAN" | "FLAGGED" | "APPROVED_OVERRIDE";
  complianceNotes: string | null;
};

type ClipRow = {
  id: string;
  title: string;
  sourceVideoUrl: string;
  status: string;
  errorMessage: string | null;
  createdAt: string;
  segments: ClipSegmentRow[];
};

const STATUS_LABEL: Record<string, string> = {
  UPLOADING: "Uploading…",
  QUEUED: "Queued",
  TRANSCRIBING: "Transcribing…",
  CLIPPING: "OpusClip is cutting clips…",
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

function formatDuration(totalSeconds: number): string {
  const minutes = Math.floor(totalSeconds / 60);
  const seconds = Math.round(totalSeconds % 60);
  return `${minutes}:${String(seconds).padStart(2, "0")}`;
}

export function SocialsClips() {
  const [clips, setClips] = useState<ClipRow[] | null>(null);
  const [uploading, setUploading] = useState(false);
  const [progress, setProgress] = useState(0);
  const [error, setError] = useState<string | null>(null);
  const fileInputRef = useRef<HTMLInputElement>(null);

  const [opusConfigured, setOpusConfigured] = useState<boolean | null>(null);
  const [opusKeyInput, setOpusKeyInput] = useState("");
  const [savingKey, setSavingKey] = useState(false);

  function load() {
    fetch("/api/socials/clips")
      .then((res) => (res.ok ? res.json() : null))
      .then((data: { clips: ClipRow[] } | null) => setClips(data?.clips ?? []));
  }

  function loadKeyStatus() {
    fetch("/api/socials/opusclip/key")
      .then((res) => (res.ok ? res.json() : null))
      .then((data: { configured: boolean } | null) => setOpusConfigured(data?.configured ?? false));
  }

  useEffect(() => {
    load();
    loadKeyStatus();
  }, []);

  async function saveOpusKey() {
    if (!opusKeyInput.trim()) return;
    setSavingKey(true);
    const res = await fetch("/api/socials/opusclip/key", {
      method: "POST",
      headers: { "content-type": "application/json" },
      body: JSON.stringify({ apiKey: opusKeyInput.trim() }),
    });
    setSavingKey(false);
    if (res.ok) {
      setOpusKeyInput("");
      setOpusConfigured(true);
    }
  }

  async function removeOpusKey() {
    setSavingKey(true);
    await fetch("/api/socials/opusclip/key", { method: "DELETE" });
    setSavingKey(false);
    setOpusConfigured(false);
  }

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

  const allSegments = (clips ?? []).flatMap((clip) => clip.segments.map((segment) => ({ clip, segment })));

  return (
    <div>
      <div className="card" style={{ marginBottom: 18 }}>
        <div className="card-head">
          <h2 className="h2">Your OpusClip account</h2>
          {opusConfigured && (
            <span className="pill active" style={{ color: "#8ef0c8", borderColor: "rgba(52,211,153,0.4)" }}>
              <Check width={11} height={11} style={{ marginRight: 4, verticalAlign: -1.5 }} />
              Connected
            </span>
          )}
        </div>
        <p style={{ margin: "0 0 14px", fontSize: 12.5, color: "var(--sm-text-dim)", lineHeight: 1.6, maxWidth: 760 }}>
          Every upload here is submitted to <strong style={{ color: "var(--sm-text)" }}>your own OpusClip account</strong> for
          AI clipping and captioning — billed directly to you there, never a shared platform account. Get an API key
          from <strong style={{ color: "var(--sm-text)" }}>clip.opus.pro/dashboard</strong> (needs a plan with API
          access), then paste it below.
        </p>
        {opusConfigured ? (
          <button type="button" className="btn btn-ghost btn-sm" onClick={removeOpusKey} disabled={savingKey}>
            {savingKey ? <Loader2 width={13} height={13} className="animate-spin" /> : <X width={13} height={13} />}
            Disconnect
          </button>
        ) : (
          <form
            style={{ display: "flex", gap: 8, flexWrap: "wrap", alignItems: "center" }}
            onSubmit={(e) => {
              e.preventDefault();
              saveOpusKey();
            }}
          >
            <input
              type="password"
              value={opusKeyInput}
              onChange={(e) => setOpusKeyInput(e.target.value)}
              placeholder="Paste your OpusClip API key"
              className="field-sm"
              style={{ width: 280 }}
            />
            <button type="submit" className="btn btn-primary btn-sm" disabled={!opusKeyInput.trim() || savingKey}>
              {savingKey ? <Loader2 width={13} height={13} className="animate-spin" /> : null}
              Connect
            </button>
          </form>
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
                  <div style={{ fontSize: 12, color: "var(--sm-text-faint)", marginBottom: 8 }}>
                    Uploaded {uploadedAgo(clip.createdAt)} ·{" "}
                    <span className="pill" style={statusPillStyle(clip.status)}>
                      {STATUS_LABEL[clip.status] ?? clip.status}
                    </span>
                  </div>
                  {clip.errorMessage && (
                    <p style={{ fontSize: 12, color: clip.status === "FAILED" ? "var(--sm-red)" : "var(--sm-orange)", margin: 0 }}>
                      {clip.errorMessage}
                      {clip.errorMessage.includes("OpusClip API key") && (
                        <>
                          {" "}
                          <a href="#" onClick={(e) => e.preventDefault()} style={{ textDecoration: "underline" }}>
                            see above
                          </a>
                        </>
                      )}
                    </p>
                  )}
                </div>
              </div>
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

      <div className="card-head">
        <h2 className="h2">{allSegments.length} clips generated</h2>
      </div>
      <div className="grid-4" style={{ marginTop: 14 }}>
        {allSegments.length === 0 ? (
          <p style={{ fontSize: 13, color: "var(--sm-text-dim)" }}>
            Nothing generated yet — upload a video above once your OpusClip account is connected.
          </p>
        ) : (
          allSegments.map(({ clip, segment }) => {
            const flagged = segment.complianceStatus === "FLAGGED";
            const scheduleHref = `/socials/composer?clipSegmentId=${encodeURIComponent(segment.id)}&clipVideoUrl=${encodeURIComponent(
              segment.videoUrl,
            )}&prefill=${encodeURIComponent(segment.suggestedCaption ?? "")}`;
            return (
              <div key={segment.id} className="clip-card">
                <div className="clip-thumb">
                  {segment.hookScore !== null && <span className="score-badge">{segment.hookScore} hook</span>}
                  <span className="dur-badge">{formatDuration(segment.endSeconds - segment.startSeconds)}</span>
                  <div className="clip-caption">{segment.title}</div>
                </div>
                <div style={{ padding: "10px 12px" }}>
                  <div style={{ display: "flex", alignItems: "center", gap: 6, marginBottom: 8, flexWrap: "wrap" }}>
                    <span className="pill" title={clip.title} style={{ fontSize: 10 }}>
                      {clip.title.length > 18 ? `${clip.title.slice(0, 18)}…` : clip.title}
                    </span>
                    {flagged && (
                      <span className="pill" title={segment.complianceNotes ?? undefined} style={{ color: "var(--sm-orange)", fontSize: 10 }}>
                        <ShieldAlert width={10} height={10} style={{ marginRight: 3, verticalAlign: -1.5 }} />
                        Review
                      </span>
                    )}
                  </div>
                  <div style={{ display: "flex", gap: 6 }}>
                    <a href={segment.videoUrl} target="_blank" rel="noreferrer" className="btn btn-ghost btn-sm" style={{ flex: 1 }}>
                      Preview
                    </a>
                    <Link href={scheduleHref} className="btn btn-primary btn-sm" style={{ flex: 1 }}>
                      Schedule
                    </Link>
                  </div>
                </div>
              </div>
            );
          })
        )}
      </div>
    </div>
  );
}
