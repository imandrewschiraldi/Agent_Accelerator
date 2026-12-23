"use client";

import { useEffect, useState } from "react";
import Image from "next/image";
import { upload } from "@vercel/blob/client";
import { GripVertical, Pencil, Plus, Trash2 } from "lucide-react";
import {
  DndContext,
  PointerSensor,
  TouchSensor,
  closestCenter,
  useSensor,
  useSensors,
  type DragEndEvent,
} from "@dnd-kit/core";
import { SortableContext, useSortable, verticalListSortingStrategy } from "@dnd-kit/sortable";
import { CSS } from "@dnd-kit/utilities";
import { Button } from "@/components/ui/Button";
import { Card } from "@/components/ui/Card";
import { Input } from "@/components/ui/Input";
import { Modal } from "@/components/ui/Modal";
import { Skeleton } from "@/components/ui/Skeleton";
import { EmptyState } from "@/components/ui/EmptyState";
import { Link2 } from "lucide-react";

type Link = {
  id: string;
  name: string;
  url: string;
  logoUrl: string | null;
};

/** Uploads an admin-picked logo straight to Blob storage, reusing the same
 *  generic image-upload route the Announcements/Lead Vendors admin flows do. */
async function uploadLogo(file: File) {
  const blob = await upload(file.name, file, {
    access: "public",
    handleUploadUrl: "/api/admin/announcements/upload",
    clientPayload: JSON.stringify({ kind: "image" }),
  });
  return blob.url;
}

function LinkForm({ link, onClose, onSaved }: { link: Link | null; onClose: () => void; onSaved: () => void }) {
  const isEdit = link !== null;
  const [name, setName] = useState(link?.name ?? "");
  const [url, setUrl] = useState(link?.url ?? "");
  const [logoUrl, setLogoUrl] = useState(link?.logoUrl ?? "");
  const [uploading, setUploading] = useState(false);
  const [saving, setSaving] = useState(false);
  const [error, setError] = useState<string | null>(null);

  async function onFilePicked(file: File | null) {
    if (!file) return;
    setUploading(true);
    setError(null);
    try {
      setLogoUrl(await uploadLogo(file));
    } catch (err) {
      setError(err instanceof Error ? err.message : "Logo upload failed.");
    } finally {
      setUploading(false);
    }
  }

  async function save() {
    setError(null);
    if (!name.trim()) return setError("Give it a name.");
    if (!url.trim()) return setError("A URL is required.");

    setSaving(true);
    try {
      const body = { name: name.trim(), url: url.trim(), logoUrl: logoUrl || null };
      const res = await fetch(isEdit ? `/api/admin/quick-links/${link.id}` : "/api/admin/quick-links", {
        method: isEdit ? "PATCH" : "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify(body),
      });
      const data = await res.json();
      if (!res.ok) {
        setError(data.error ?? "Failed to save.");
        return;
      }
      onSaved();
      onClose();
    } catch (err) {
      setError(err instanceof Error ? err.message : "Failed to save.");
    } finally {
      setSaving(false);
    }
  }

  return (
    <Modal open onClose={onClose} title={isEdit ? "Edit Quick Link" : "Add Quick Link"} maxWidthClassName="max-w-lg">
      <div className="space-y-3">
        <Input placeholder="Name" value={name} onChange={(e) => setName(e.target.value)} />
        <Input placeholder="https://example.com/" value={url} onChange={(e) => setUrl(e.target.value)} />

        <div className="space-y-2 rounded-lg border border-border p-3">
          <div className="flex items-center gap-3">
            {logoUrl && (
              <span className="flex h-10 w-20 items-center justify-center">
                <Image src={logoUrl} alt="" width={160} height={40} className="h-8 w-auto object-contain" unoptimized />
              </span>
            )}
            <input
              type="file"
              accept="image/png,image/jpeg,image/gif,image/webp"
              onChange={(e) => onFilePicked(e.target.files?.[0] ?? null)}
              className="min-w-0 flex-1 text-sm text-muted file:mr-3 file:rounded-md file:border-0 file:bg-surface2 file:px-3 file:py-1.5 file:text-xs file:font-bold file:text-foreground"
            />
          </div>
          {uploading && <p className="text-xs text-muted">Uploading...</p>}
          {!logoUrl && <p className="text-xs text-muted">No image yet — the tile will show its name as text instead.</p>}
        </div>

        {error && <p className="text-sm text-red-light">{error}</p>}
        <Button onClick={save} disabled={saving || uploading} className="w-full">
          {saving ? "Saving..." : isEdit ? "Save Changes" : "Add Quick Link"}
        </Button>
      </div>
    </Modal>
  );
}

function LinkRow({ link, onEdit, onDeleted }: { link: Link; onEdit: () => void; onDeleted: () => void }) {
  async function remove() {
    if (!confirm(`Remove ${link.name}?`)) return;
    await fetch(`/api/admin/quick-links/${link.id}`, { method: "DELETE" });
    onDeleted();
  }

  const { attributes, listeners, setNodeRef, transform, transition, isDragging } = useSortable({ id: link.id });
  const style = { transform: CSS.Transform.toString(transform), transition, opacity: isDragging ? 0.5 : 1 };

  return (
    <div ref={setNodeRef} style={style}>
      <Card className="flex items-center gap-4">
        <span
          {...attributes}
          {...listeners}
          title="Drag to reorder"
          className="flex h-6 w-6 shrink-0 cursor-grab touch-none items-center justify-center text-muted active:cursor-grabbing"
        >
          <GripVertical className="h-4 w-4" />
        </span>
        <span className="flex h-10 w-20 shrink-0 items-center justify-center">
          {link.logoUrl ? (
            <Image src={link.logoUrl} alt={link.name} width={160} height={40} className="h-8 w-auto object-contain" unoptimized />
          ) : (
            <div className="flex h-8 w-20 items-center justify-center rounded bg-surface2 text-[10px] font-bold text-muted">
              {link.name}
            </div>
          )}
        </span>
        <div className="min-w-0 flex-1">
          <p className="truncate text-sm font-bold text-white">{link.name}</p>
          <p className="truncate text-xs text-muted">{link.url}</p>
        </div>
        <button type="button" onClick={onEdit} aria-label="Edit" className="shrink-0 text-muted hover:text-foreground">
          <Pencil className="h-4 w-4" />
        </button>
        <button type="button" onClick={remove} aria-label="Delete" className="shrink-0 text-muted hover:text-red-light">
          <Trash2 className="h-4 w-4" />
        </button>
      </Card>
    </div>
  );
}

export function QuickLinksAdminPanel() {
  const [links, setLinks] = useState<Link[]>([]);
  const [loading, setLoading] = useState(true);
  const [editing, setEditing] = useState<Link | "new" | null>(null);
  const sensors = useSensors(useSensor(PointerSensor, { activationConstraint: { distance: 4 } }), useSensor(TouchSensor));

  function load() {
    fetch("/api/admin/quick-links")
      .then((res) => res.json())
      .then((data) => setLinks(data.links ?? []))
      .finally(() => setLoading(false));
  }

  useEffect(() => {
    load();
  }, []);

  // Reorders optimistically (so the drop feels instant) and persists via the
  // reorder endpoint — same pattern as Lead Vendors' admin panel.
  async function handleDragEnd(event: DragEndEvent) {
    const { active, over } = event;
    if (!over || active.id === over.id) return;
    const ids = links.map((l) => l.id);
    const oldIndex = ids.indexOf(String(active.id));
    const newIndex = ids.indexOf(String(over.id));
    if (oldIndex === -1 || newIndex === -1) return;
    const reordered = [...links];
    const [moved] = reordered.splice(oldIndex, 1);
    reordered.splice(newIndex, 0, moved);
    setLinks(reordered);
    await fetch("/api/admin/quick-links", {
      method: "PATCH",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({ reorder: reordered.map((l) => l.id) }),
    });
  }

  return (
    <div className="space-y-4">
      <Button onClick={() => setEditing("new")}>
        <Plus className="size-4" />
        Add Quick Link
      </Button>

      {loading ? (
        <Skeleton rows={3} />
      ) : links.length === 0 ? (
        <EmptyState icon={Link2} message="No quick links yet — add one above." />
      ) : (
        <DndContext sensors={sensors} collisionDetection={closestCenter} onDragEnd={handleDragEnd}>
          <SortableContext items={links.map((l) => l.id)} strategy={verticalListSortingStrategy}>
            <div className="space-y-2">
              {links.map((link) => (
                <LinkRow key={link.id} link={link} onEdit={() => setEditing(link)} onDeleted={load} />
              ))}
            </div>
          </SortableContext>
        </DndContext>
      )}

      {editing && <LinkForm link={editing === "new" ? null : editing} onClose={() => setEditing(null)} onSaved={load} />}
    </div>
  );
}
