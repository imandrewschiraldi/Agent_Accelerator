"use client";

import { useEffect, useRef, useState } from "react";
import { Loader2, Trash2, Upload } from "lucide-react";
import { Card } from "@/components/ui/Card";
import { Button } from "@/components/ui/Button";
import { uploadTrainingVideo } from "@/lib/clientVideoUpload";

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

export function SocialsClips() {
  const [clips, setClips] = useState<ClipRow[] | null>(null);
  const [uploading, setUploading] = useState(false);
  const [progress, setProgress] = useState(0);
  const [error, setError] = useState<string | null>(null);
  const fileInputRef = useRef<HTMLInputElement>(null);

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
      <Card className="border-copper-dim-gradient border-l-4 border-l-[var(--copper-metal)]">
        <p className="text-sm text-white">
          <strong>Uploads work — AI processing doesn&apos;t yet.</strong> Turning a long-form video into AI-picked,
          captioned short clips needs a speech-to-text service and a place to run video processing outside Vercel&apos;s
          serverless functions — neither is wired up yet. Uploaded videos sit queued until that&apos;s set up.
        </p>
      </Card>

      <Card>
        <div className="mb-3 flex items-center justify-between">
          <h3 className="font-condensed text-sm font-extrabold uppercase tracking-wide text-white">Upload a video</h3>
          <Button
            type="button"
            onClick={() => fileInputRef.current?.click()}
            disabled={uploading}
          >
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

      <Card>
        <h3 className="font-condensed mb-3 text-sm font-extrabold uppercase tracking-wide text-white">Your uploads</h3>
        {clips === null ? (
          <p className="flex items-center gap-1.5 text-sm text-muted">
            <Loader2 className="h-3.5 w-3.5 animate-spin" /> Loading…
          </p>
        ) : clips.length === 0 ? (
          <p className="text-sm text-muted">Nothing uploaded yet.</p>
        ) : (
          <ul className="space-y-3">
            {clips.map((clip) => (
              <li key={clip.id} className="flex items-center gap-3 border-t border-border pt-3 first:border-t-0 first:pt-0">
                <div className="min-w-0 flex-1">
                  <p className="truncate text-sm font-semibold text-white">{clip.title}</p>
                  <p className="text-xs text-muted">{STATUS_LABEL[clip.status] ?? clip.status}</p>
                </div>
                <Button variant="ghost" onClick={() => removeClip(clip.id)} className="shrink-0">
                  <Trash2 className="h-3.5 w-3.5" />
                </Button>
              </li>
            ))}
          </ul>
        )}
      </Card>
    </div>
  );
}
