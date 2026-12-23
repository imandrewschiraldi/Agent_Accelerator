"use client";

import { useEffect, useRef, useState } from "react";
import Image from "next/image";
import { upload } from "@vercel/blob/client";
import { useSession } from "next-auth/react";
import {
  Download,
  ExternalLink,
  GripVertical,
  Pause,
  Play,
  Plus,
  Settings,
  Trash2,
  ChevronLeft,
  ChevronRight,
  FileText,
  Megaphone,
} from "lucide-react";
import {
  DndContext,
  PointerSensor,
  TouchSensor,
  closestCenter,
  useSensor,
  useSensors,
  type DragEndEvent,
} from "@dnd-kit/core";
import {
  SortableContext,
  useSortable,
  verticalListSortingStrategy,
} from "@dnd-kit/sortable";
import { CSS } from "@dnd-kit/utilities";
import { Button } from "@/components/ui/Button";
import { Input, Select } from "@/components/ui/Input";
import { Modal } from "@/components/ui/Modal";
import { optimizableImageUrl } from "@/lib/profileImage";
import { youtubeThumbnailUrl, youtubeEmbedUrl } from "@/lib/youtube";
import { Skeleton } from "@/components/ui/Skeleton";
import { EmptyState } from "@/components/ui/EmptyState";
import {
  generateVideoThumbnail,
  generatePdfThumbnail,
} from "@/lib/clientThumbnail";

type AnnouncementType = "VIDEO" | "IMAGE" | "UPLOADED_VIDEO" | "PDF";
type Item = {
  id: string;
  type: AnnouncementType;
  title: string;
  url: string;
  thumbnailUrl?: string | null;
  active?: boolean;
};

const CARD_WIDTH = 280;
const CARD_HEIGHT = 158;
const CARD_GAP = 9;
const STEP = CARD_WIDTH + CARD_GAP;
// Pixels per second of continuous auto-scroll — tuned to read as a steady
// drift rather than either a jump or a crawl.
const SCROLL_SPEED = 40;
// How many back-to-back copies of the slide set are rendered. Only 2 are
// strictly needed for a seamless loop (see the wraparound effect below),
// but with a short set — 3, 4, 5 slides — the repeat is visible almost
// immediately, reading as "it only loops twice" rather than an endless
// carousel. Rendering 10 copies means a full 9 passes go by before the
// viewer ever reaches the point the scroll position wraps back to, long
// enough that it reads as unbroken no matter how few slides are in it.
const SET_COPIES = 10;

function Badge({ children }: { children: React.ReactNode }) {
  return (
    <span
      className="font-condensed absolute top-2 left-2 rounded px-1.5 py-0.5 text-[9px] font-extrabold tracking-wide text-black uppercase"
      style={{ background: "var(--copper-metal-hi)" }}
    >
      {children}
    </span>
  );
}

/** Every Announcements type now opens the same way — a click anywhere on
 *  the card opens the Lightbox, which is where any watch/download action
 *  actually lives. No per-card overlay buttons. */
function ClickableThumb({
  item,
  onOpen,
  children,
}: {
  item: Item;
  onOpen: () => void;
  children: React.ReactNode;
}) {
  return (
    <div
      role="button"
      tabIndex={0}
      onClick={onOpen}
      onKeyDown={(e) => {
        if (e.key === "Enter" || e.key === " ") onOpen();
      }}
      className="relative w-full cursor-pointer overflow-hidden rounded-[10px] bg-surface2"
      style={{ height: CARD_HEIGHT }}
      title={item.title}
    >
      {children}
    </div>
  );
}

function Thumbnail({ item, onOpen }: { item: Item; onOpen: () => void }) {
  if (item.type === "VIDEO" || item.type === "UPLOADED_VIDEO") {
    const thumb =
      item.type === "VIDEO" ? youtubeThumbnailUrl(item.url) : item.thumbnailUrl;
    return (
      <ClickableThumb item={item} onOpen={onOpen}>
        {thumb && (
          // A fixed-size YouTube thumbnail or a locally-generated video
          // frame, not a user-controlled remote image — no crash risk from
          // an oversized source, so a plain <img> is fine here.
          // eslint-disable-next-line @next/next/no-img-element
          <img src={thumb} alt="" className="h-full w-full object-cover" />
        )}
        <span className="absolute inset-0 flex items-center justify-center">
          <span className="flex h-10 w-10 items-center justify-center rounded-full bg-black/55">
            <Play className="h-4.5 w-4.5 translate-x-0.5 fill-white text-white" />
          </span>
        </span>
      </ClickableThumb>
    );
  }

  if (item.type === "PDF") {
    return (
      <ClickableThumb item={item} onOpen={onOpen}>
        {item.thumbnailUrl ? (
          // eslint-disable-next-line @next/next/no-img-element
          <img
            src={item.thumbnailUrl}
            alt=""
            className="h-full w-full object-cover"
          />
        ) : (
          <div className="flex h-full w-full items-center justify-center text-muted">
            <FileText className="h-8 w-8" />
          </div>
        )}
        <Badge>PDF</Badge>
      </ClickableThumb>
    );
  }

  const src = optimizableImageUrl(item.url);
  return (
    <ClickableThumb item={item} onOpen={onOpen}>
      {src ? (
        <Image src={src} alt="" fill sizes="280px" className="object-cover" />
      ) : (
        <div className="flex h-full w-full items-center justify-center text-xs text-muted">
          Image unavailable
        </div>
      )}
    </ClickableThumb>
  );
}

/** Full-size preview for any Announcements item, opened by clicking its
 *  card — an enlarged image, the actual PDF rendered in an iframe (the
 *  browser's own PDF viewer, not just the first-page thumbnail blown up),
 *  an uploaded video played inline, or an embedded YouTube player. The
 *  action below the preview is whatever actually makes sense for that
 *  type: downloading a file, or opening YouTube itself (nothing to
 *  download from an embed). */
function Lightbox({ item, onClose }: { item: Item; onClose: () => void }) {
  const embedUrl = item.type === "VIDEO" ? youtubeEmbedUrl(item.url) : null;
  const imageSrc =
    item.type === "IMAGE" ? (optimizableImageUrl(item.url) ?? item.url) : null;

  return (
    <Modal
      open
      onClose={onClose}
      title={item.title}
      maxWidthClassName="max-w-4xl"
      panelBorderClassName="border-copper-gradient"
    >
      <div className="space-y-4">
        {item.type === "PDF" ? (
          <iframe
            src={item.url}
            title={item.title}
            className="h-[75vh] w-full rounded-lg border border-border bg-white"
          />
        ) : item.type === "UPLOADED_VIDEO" ? (
          <video
            src={item.url}
            controls
            autoPlay
            className="max-h-[75vh] w-full rounded-lg bg-black"
          />
        ) : item.type === "VIDEO" ? (
          embedUrl ? (
            <iframe
              src={`${embedUrl}?autoplay=1`}
              title={item.title}
              allow="autoplay; encrypted-media; picture-in-picture"
              allowFullScreen
              className="aspect-video w-full rounded-lg border border-border"
            />
          ) : (
            <p className="text-sm text-muted">Couldn&apos;t load this video.</p>
          )
        ) : (
          // eslint-disable-next-line @next/next/no-img-element
          <img
            src={imageSrc ?? item.url}
            alt={item.title}
            className="max-h-[75vh] w-full rounded-lg object-contain"
          />
        )}

        {item.type === "VIDEO" ? (
          <a
            href={item.url}
            target="_blank"
            rel="noopener noreferrer"
            className="font-condensed inline-flex items-center gap-1.5 text-[11px] font-bold tracking-wide text-teal-light uppercase hover:underline"
          >
            <ExternalLink className="h-3.5 w-3.5" />
            Open on YouTube
          </a>
        ) : (
          <a
            href={item.url}
            download
            target="_blank"
            rel="noopener noreferrer"
            className="font-condensed inline-flex items-center gap-1.5 text-[11px] font-bold tracking-wide text-teal-light uppercase hover:underline"
          >
            <Download className="h-3.5 w-3.5" />
            Download
          </a>
        )}
      </div>
    </Modal>
  );
}

/** Uploads one admin-picked file straight to Blob storage (bypassing this
 *  app's own server entirely) and hands back its public URL. */
async function uploadAnnouncementFile(
  file: File,
  kind: "image" | "video" | "pdf",
) {
  const blob = await upload(file.name, file, {
    access: "public",
    handleUploadUrl: "/api/admin/announcements/upload",
    clientPayload: JSON.stringify({ kind }),
  });
  return blob.url;
}

/** One row in the manage-list, draggable by its handle. The row's own
 *  content (type badge, title, show/hide, delete) is unchanged — this
 *  just wraps it with the drag affordance, same pattern as the Overview
 *  layout editor's EditableTile. */
function SortableAnnouncementRow({
  item,
  onToggleActive,
  onRemove,
}: {
  item: Item & { active: boolean };
  onToggleActive: () => void;
  onRemove: () => void;
}) {
  const {
    attributes,
    listeners,
    setNodeRef,
    transform,
    transition,
    isDragging,
  } = useSortable({ id: item.id });
  const style = {
    transform: CSS.Transform.toString(transform),
    transition,
    opacity: isDragging ? 0.5 : 1,
  };

  return (
    <div
      ref={setNodeRef}
      style={style}
      className="flex items-center gap-3 rounded-lg border border-border p-2.5"
    >
      <span
        {...attributes}
        {...listeners}
        title="Drag to reorder"
        className="flex h-6 w-6 shrink-0 cursor-grab touch-none items-center justify-center text-muted active:cursor-grabbing"
      >
        <GripVertical className="h-4 w-4" />
      </span>
      <span
        className="font-condensed shrink-0 rounded px-1.5 py-0.5 text-[10px] font-extrabold tracking-wide text-muted uppercase"
        style={{ border: "1px solid var(--border)" }}
      >
        {item.type.replace("_", " ")}
      </span>
      <span className="min-w-0 flex-1 truncate text-sm text-foreground">
        {item.title}
      </span>
      <button
        type="button"
        onClick={onToggleActive}
        className="font-condensed shrink-0 text-[11px] font-bold tracking-wide uppercase text-teal-light hover:underline"
      >
        {item.active ? "Hide" : "Show"}
      </button>
      <button
        type="button"
        onClick={onRemove}
        aria-label="Delete"
        className="shrink-0 text-muted hover:text-red-light"
      >
        <Trash2 className="h-4 w-4" />
      </button>
    </div>
  );
}

function AdminManageModal({
  onClose,
  onChanged,
}: {
  onClose: () => void;
  onChanged: () => void;
}) {
  const [items, setItems] = useState<(Item & { active: boolean })[]>([]);
  const [loading, setLoading] = useState(true);
  const [type, setType] = useState<AnnouncementType>("VIDEO");
  const [title, setTitle] = useState("");
  const [videoUrl, setVideoUrl] = useState("");
  const [file, setFile] = useState<File | null>(null);
  const [thumbnailDataUrl, setThumbnailDataUrl] = useState<string | null>(null);
  const [generatingThumbnail, setGeneratingThumbnail] = useState(false);
  const [saving, setSaving] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const sensors = useSensors(
    useSensor(PointerSensor, { activationConstraint: { distance: 4 } }),
    useSensor(TouchSensor),
  );

  function load() {
    fetch("/api/admin/announcements")
      .then((res) => res.json())
      .then((data) => setItems(data.items ?? []))
      .finally(() => setLoading(false));
  }

  useEffect(() => {
    load();
  }, []);

  async function onFilePicked(picked: File | null) {
    setFile(picked);
    setThumbnailDataUrl(null);
    setError(null);
    if (!picked || (type !== "UPLOADED_VIDEO" && type !== "PDF")) return;
    setGeneratingThumbnail(true);
    try {
      const dataUrl =
        type === "UPLOADED_VIDEO"
          ? await generateVideoThumbnail(picked)
          : await generatePdfThumbnail(picked);
      setThumbnailDataUrl(dataUrl);
    } catch (err) {
      setError(
        err instanceof Error
          ? err.message
          : "Couldn't generate a thumbnail for that file.",
      );
      setFile(null);
    } finally {
      setGeneratingThumbnail(false);
    }
  }

  async function addItem() {
    setError(null);
    if (!title.trim()) return setError("Give it a title.");
    setSaving(true);
    try {
      let url = "";
      let thumbnailUrl: string | null = null;

      if (type === "VIDEO") {
        url = videoUrl.trim();
        if (!url) {
          setError("Paste a YouTube link.");
          return;
        }
      } else if (type === "IMAGE") {
        if (!file) {
          setError("Choose an image.");
          return;
        }
        url = await uploadAnnouncementFile(file, "image");
      } else {
        if (!file || !thumbnailDataUrl) {
          setError(
            type === "UPLOADED_VIDEO" ? "Choose a video." : "Choose a PDF.",
          );
          return;
        }
        url = await uploadAnnouncementFile(
          file,
          type === "UPLOADED_VIDEO" ? "video" : "pdf",
        );
        thumbnailUrl = thumbnailDataUrl;
      }

      const res = await fetch("/api/admin/announcements", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ type, title: title.trim(), url, thumbnailUrl }),
      });
      const data = await res.json();
      if (!res.ok) {
        setError(data.error ?? "Failed to add.");
        return;
      }
      setTitle("");
      setVideoUrl("");
      setFile(null);
      setThumbnailDataUrl(null);
      load();
      onChanged();
    } catch (err) {
      setError(err instanceof Error ? err.message : "Upload failed.");
    } finally {
      setSaving(false);
    }
  }

  async function toggleActive(id: string, active: boolean) {
    await fetch("/api/admin/announcements", {
      method: "PATCH",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({ id, active }),
    });
    load();
    onChanged();
  }

  async function removeItem(id: string) {
    await fetch("/api/admin/announcements", {
      method: "DELETE",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({ id }),
    });
    load();
    onChanged();
  }

  // Reorders optimistically (so the drop feels instant) and persists via
  // the same PATCH the reorder endpoint already supported — no new API
  // needed, this was just never wired up to a drag UI before.
  async function handleDragEnd(event: DragEndEvent) {
    const { active, over } = event;
    if (!over || active.id === over.id) return;
    const ids = items.map((i) => i.id);
    const oldIndex = ids.indexOf(String(active.id));
    const newIndex = ids.indexOf(String(over.id));
    if (oldIndex === -1 || newIndex === -1) return;
    const reordered = [...items];
    const [moved] = reordered.splice(oldIndex, 1);
    reordered.splice(newIndex, 0, moved);
    setItems(reordered);
    await fetch("/api/admin/announcements", {
      method: "PATCH",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({ reorder: reordered.map((i) => i.id) }),
    });
    onChanged();
  }

  const fileAccept =
    type === "IMAGE"
      ? "image/png,image/jpeg,image/gif,image/webp"
      : type === "UPLOADED_VIDEO"
        ? "video/mp4,video/webm,video/quicktime"
        : "application/pdf";

  return (
    <Modal
      open
      onClose={onClose}
      title="Manage Announcements"
      maxWidthClassName="max-w-lg"
    >
      <div className="space-y-5">
        <div className="space-y-3 rounded-lg border border-border p-4">
          <Select
            value={type}
            onChange={(e) => {
              setType(e.target.value as AnnouncementType);
              setFile(null);
              setThumbnailDataUrl(null);
              setError(null);
            }}
          >
            <option value="VIDEO">YouTube Video</option>
            <option value="UPLOADED_VIDEO">Uploaded Video</option>
            <option value="IMAGE">Downloadable Image</option>
            <option value="PDF">PDF Document</option>
          </Select>
          <Input
            placeholder="Title"
            value={title}
            onChange={(e) => setTitle(e.target.value)}
          />
          {type === "VIDEO" ? (
            <Input
              placeholder="https://youtube.com/watch?v=..."
              value={videoUrl}
              onChange={(e) => setVideoUrl(e.target.value)}
            />
          ) : (
            <>
              <input
                type="file"
                accept={fileAccept}
                onChange={(e) => onFilePicked(e.target.files?.[0] ?? null)}
                className="w-full text-sm text-muted file:mr-3 file:rounded-md file:border-0 file:bg-surface2 file:px-3 file:py-1.5 file:text-xs file:font-bold file:text-foreground"
              />
              {type === "UPLOADED_VIDEO" && (
                <p className="text-xs text-muted">Up to 300MB.</p>
              )}
              {generatingThumbnail && (
                <p className="text-xs text-muted">Generating thumbnail...</p>
              )}
              {thumbnailDataUrl && (
                // eslint-disable-next-line @next/next/no-img-element
                <img
                  src={thumbnailDataUrl}
                  alt=""
                  className="h-20 w-auto rounded border border-border object-cover"
                />
              )}
            </>
          )}
          {error && <p className="text-sm text-red-light">{error}</p>}
          <Button
            onClick={addItem}
            disabled={saving || generatingThumbnail}
            className="w-full"
          >
            <Plus className="size-4" />
            {saving ? "Adding..." : "Add Slide"}
          </Button>
        </div>

        <div className="space-y-2">
          {loading ? (
            <Skeleton rows={2} />
          ) : items.length === 0 ? (
            <EmptyState icon={Megaphone} message="No slides yet." />
          ) : (
            <DndContext
              sensors={sensors}
              collisionDetection={closestCenter}
              onDragEnd={handleDragEnd}
            >
              <SortableContext
                items={items.map((i) => i.id)}
                strategy={verticalListSortingStrategy}
              >
                {items.map((item) => (
                  <SortableAnnouncementRow
                    key={item.id}
                    item={item}
                    onToggleActive={() => toggleActive(item.id, !item.active)}
                    onRemove={() => removeItem(item.id)}
                  />
                ))}
              </SortableContext>
            </DndContext>
          )}
        </div>
      </div>
    </Modal>
  );
}

export function AnnouncementsCarousel() {
  const { data: session } = useSession();
  const isAdmin = session?.user.role === "ADMIN";

  const [items, setItems] = useState<Item[]>([]);
  const [paused, setPaused] = useState(false);
  const [hovering, setHovering] = useState(false);
  const [managing, setManaging] = useState(false);
  const [lightbox, setLightbox] = useState<Item | null>(null);
  const scrollerRef = useRef<HTMLDivElement>(null);
  // Last animation-frame timestamp — null whenever the drift isn't actively
  // running (paused, hovered, or just (re)started), so the first frame
  // after resuming measures a fresh elapsed time instead of counting the
  // whole idle gap as a jump.
  const lastTickRef = useRef<number | null>(null);

  function load() {
    fetch("/api/portal/announcements")
      .then((res) => res.json())
      .then((data) => setItems(data.items ?? []))
      .catch(() => setItems([]));
  }

  useEffect(() => {
    load();
  }, []);

  // A continuous right-to-left drift, not periodic jumps — SET_COPIES
  // copies of the slide set are rendered back to back, and once the scroll
  // position has drifted through all but the last copy, it's snapped back
  // by that same distance (identical content at both the old and new
  // position, so the snap itself is imperceptible) — which is what makes
  // it loop forever instead of bouncing at the end, while still leaving a
  // full spare copy ahead at all times so nothing blanks out mid-snap.
  useEffect(() => {
    if (items.length === 0) return;
    let raf = 0;
    const setWidth = items.length * STEP;
    const wrapAt = setWidth * (SET_COPIES - 1);

    function tick(ts: number) {
      const el = scrollerRef.current;
      const running = el && !paused && !hovering && !lightbox;
      if (running) {
        if (lastTickRef.current !== null) {
          el.scrollLeft += SCROLL_SPEED * ((ts - lastTickRef.current) / 1000);
          if (el.scrollLeft >= wrapAt) el.scrollLeft -= wrapAt;
        }
        lastTickRef.current = ts;
      } else {
        lastTickRef.current = null;
      }
      raf = requestAnimationFrame(tick);
    }
    raf = requestAnimationFrame(tick);
    return () => cancelAnimationFrame(raf);
  }, [paused, hovering, lightbox, items.length]);

  function step(dir: 1 | -1) {
    const el = scrollerRef.current;
    if (!el) return;
    el.scrollLeft += dir * STEP;
  }

  if (items.length === 0 && !isAdmin) return null;

  return (
    <div data-tour="announcements-carousel" className="mb-9">
      <div className="mb-3.5 flex items-center justify-between">
        <h2 className="font-condensed text-[17px] font-extrabold tracking-wide text-white uppercase">
          Announcements
        </h2>
        <div className="flex items-center gap-1.5">
          {isAdmin && (
            <button
              type="button"
              onClick={() => setManaging(true)}
              aria-label="Manage announcements"
              className="flex h-7 w-7 items-center justify-center rounded-full text-muted transition-colors hover:bg-surface2 hover:text-foreground"
            >
              <Settings className="h-3.5 w-3.5" />
            </button>
          )}
          {items.length > 0 && (
            <>
              <button
                type="button"
                onClick={() => setPaused((p) => !p)}
                aria-label={paused ? "Resume auto-scroll" : "Pause auto-scroll"}
                className="flex h-7 w-7 items-center justify-center rounded-full border border-border text-muted transition-colors hover:bg-surface2 hover:text-foreground"
              >
                {paused ? (
                  <Play className="h-3.5 w-3.5" />
                ) : (
                  <Pause className="h-3.5 w-3.5" />
                )}
              </button>
              <button
                type="button"
                onClick={() => step(-1)}
                aria-label="Previous"
                className="flex h-7 w-7 items-center justify-center rounded-full border border-border text-muted transition-colors hover:bg-surface2 hover:text-foreground"
              >
                <ChevronLeft className="h-4 w-4" />
              </button>
              <button
                type="button"
                onClick={() => step(1)}
                aria-label="Next"
                className="flex h-7 w-7 items-center justify-center rounded-full border border-border text-muted transition-colors hover:bg-surface2 hover:text-foreground"
              >
                <ChevronRight className="h-4 w-4" />
              </button>
            </>
          )}
        </div>
      </div>

      {items.length === 0 ? (
        <p className="text-sm text-muted">
          No announcements yet — add one from the gear icon above.
        </p>
      ) : (
        <div
          ref={scrollerRef}
          onMouseEnter={() => setHovering(true)}
          onMouseLeave={() => setHovering(false)}
          className="flex overflow-x-auto pb-1"
          style={{ scrollbarWidth: "none", gap: CARD_GAP }}
        >
          {Array.from({ length: SET_COPIES }, () => items)
            .flat()
            .map((item, i) => (
              <div
                key={`${item.id}-${i}`}
                className="shrink-0"
                style={{ width: CARD_WIDTH }}
              >
                <Thumbnail item={item} onOpen={() => setLightbox(item)} />
              </div>
            ))}
        </div>
      )}

      {managing && (
        <AdminManageModal onClose={() => setManaging(false)} onChanged={load} />
      )}
      {lightbox && (
        <Lightbox item={lightbox} onClose={() => setLightbox(null)} />
      )}
    </div>
  );
}
