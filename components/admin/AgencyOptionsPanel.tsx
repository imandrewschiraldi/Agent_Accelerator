"use client";

import { useEffect, useState } from "react";
import { GripVertical, Pencil, Plus, Star, Trash2 } from "lucide-react";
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
import { Card } from "@/components/ui/Card";
import { Input } from "@/components/ui/Input";
import { Modal } from "@/components/ui/Modal";
import { Skeleton } from "@/components/ui/Skeleton";

type Kind = "TAG" | "LEAD_TYPE" | "LEAD_SOURCE";

type Option = {
  id: string;
  label: string;
  key: string;
  isGlobal: boolean;
  category: string | null;
  owner: { name: string | null; email: string } | null;
};

// The 7 built-in LeadType enum values keep their raw enum string as `key`
// (not slugified) — see the seed route's own comment — so a row is a
// built-in product line, not a custom addition, exactly when its kind is
// LEAD_TYPE and its key matches this set. Those rows can't be deleted and
// never lose their key on rename (the API route enforces this too; this
// list only drives what the UI disables).
const BUILT_IN_LEAD_TYPE_KEYS = new Set([
  "VETERANS_FINAL_EXPENSE",
  "MORTGAGE_PROTECTION",
  "FINAL_EXPENSE",
  "IUL",
  "ANNUITY",
  "WHOLE_LIFE",
  "TERM_LIFE",
]);

function isBuiltIn(kind: Kind, option: Option) {
  return kind === "LEAD_TYPE" && BUILT_IN_LEAD_TYPE_KEYS.has(option.key);
}

function EditModal({
  option,
  onClose,
  onSaved,
}: {
  option: Option;
  onClose: () => void;
  onSaved: () => void;
}) {
  const [label, setLabel] = useState(option.label);
  const [saving, setSaving] = useState(false);
  const [error, setError] = useState<string | null>(null);

  async function save() {
    setError(null);
    if (!label.trim()) return setError("Give it a name.");
    setSaving(true);
    try {
      const res = await fetch(`/api/admin/agency-options/${option.id}`, {
        method: "PATCH",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ label: label.trim() }),
      });
      const data = await res.json().catch(() => ({}));
      if (!res.ok) {
        setError(data.error ?? "Failed to save.");
        return;
      }
      onSaved();
      onClose();
    } finally {
      setSaving(false);
    }
  }

  return (
    <Modal open onClose={onClose} title="Rename" maxWidthClassName="max-w-md">
      <div className="space-y-3">
        <Input
          autoFocus
          value={label}
          onChange={(e) => setLabel(e.target.value)}
          onKeyDown={(e) => e.key === "Enter" && save()}
        />
        {error && <p className="text-sm text-red-light">{error}</p>}
        <Button onClick={save} disabled={saving} className="w-full">
          {saving ? "Saving..." : "Save Changes"}
        </Button>
      </div>
    </Modal>
  );
}

function AddModal({
  kind,
  onClose,
  onSaved,
}: {
  kind: Kind;
  onClose: () => void;
  onSaved: () => void;
}) {
  const [label, setLabel] = useState("");
  const [saving, setSaving] = useState(false);
  const [error, setError] = useState<string | null>(null);

  async function save() {
    setError(null);
    if (!label.trim()) return setError("Give it a name.");
    setSaving(true);
    try {
      const res = await fetch("/api/admin/agency-options", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ kind, label: label.trim() }),
      });
      const data = await res.json().catch(() => ({}));
      if (!res.ok) {
        setError(data.error ?? "Failed to save.");
        return;
      }
      onSaved();
      onClose();
    } finally {
      setSaving(false);
    }
  }

  return (
    <Modal open onClose={onClose} title="Add Option" maxWidthClassName="max-w-md">
      <div className="space-y-3">
        <Input
          autoFocus
          placeholder="Name"
          value={label}
          onChange={(e) => setLabel(e.target.value)}
          onKeyDown={(e) => e.key === "Enter" && save()}
        />
        {error && <p className="text-sm text-red-light">{error}</p>}
        <Button onClick={save} disabled={saving} className="w-full">
          {saving ? "Adding..." : "Add"}
        </Button>
      </div>
    </Modal>
  );
}

function GlobalRow({
  kind,
  option,
  onEdit,
  onChanged,
}: {
  kind: Kind;
  option: Option;
  onEdit: () => void;
  onChanged: () => void;
}) {
  const builtIn = isBuiltIn(kind, option);

  async function remove() {
    if (!confirm(`Remove "${option.label}"? This can't be undone.`)) return;
    const res = await fetch(`/api/admin/agency-options/${option.id}`, { method: "DELETE" });
    const data = await res.json().catch(() => ({}));
    if (!res.ok) {
      alert(data.error ?? "Failed to delete.");
      return;
    }
    onChanged();
  }

  const { attributes, listeners, setNodeRef, transform, transition, isDragging } = useSortable({
    id: option.id,
    disabled: builtIn,
  });
  const style = {
    transform: CSS.Transform.toString(transform),
    transition,
    opacity: isDragging ? 0.5 : 1,
  };

  return (
    <div ref={setNodeRef} style={style}>
      <Card className="flex items-center gap-3 py-2.5">
        <span
          {...(builtIn ? {} : attributes)}
          {...(builtIn ? {} : listeners)}
          title={builtIn ? undefined : "Drag to reorder"}
          className={`flex h-6 w-6 shrink-0 items-center justify-center text-muted ${builtIn ? "opacity-30" : "cursor-grab touch-none active:cursor-grabbing"}`}
        >
          <GripVertical className="h-4 w-4" />
        </span>
        <div className="min-w-0 flex-1">
          <p className="truncate text-sm font-semibold text-white">{option.label}</p>
          {option.category && (
            <p className="font-condensed truncate text-[10px] font-bold tracking-[0.08em] text-muted uppercase">
              {option.category}
            </p>
          )}
        </div>
        {builtIn && (
          <span className="font-condensed shrink-0 rounded-md bg-surface2 px-2 py-1 text-[10px] font-bold tracking-[0.08em] text-muted uppercase">
            Built-in
          </span>
        )}
        {!builtIn && (
          <button
            type="button"
            onClick={onEdit}
            aria-label="Rename"
            className="shrink-0 text-muted hover:text-foreground"
          >
            <Pencil className="h-4 w-4" />
          </button>
        )}
        {!builtIn && (
          <button
            type="button"
            onClick={remove}
            aria-label="Delete"
            className="shrink-0 text-muted hover:text-red-light"
          >
            <Trash2 className="h-4 w-4" />
          </button>
        )}
      </Card>
    </div>
  );
}

function PersonalRow({ option, onChanged }: { option: Option; onChanged: () => void }) {
  async function promote() {
    const res = await fetch(`/api/admin/agency-options/${option.id}`, {
      method: "PATCH",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({ isGlobal: true }),
    });
    if (res.ok) onChanged();
  }

  async function remove() {
    if (!confirm(`Remove "${option.label}"? This can't be undone.`)) return;
    const res = await fetch(`/api/admin/agency-options/${option.id}`, { method: "DELETE" });
    if (res.ok) onChanged();
  }

  return (
    <Card className="flex items-center gap-3 py-2.5">
      <span className="min-w-0 flex-1 truncate text-sm font-semibold text-white">
        {option.label}
      </span>
      <span className="truncate text-xs text-muted">
        {option.owner?.name ?? option.owner?.email ?? "Unknown"}
      </span>
      <button
        type="button"
        onClick={promote}
        title="Promote to agency-wide"
        className="font-condensed flex shrink-0 items-center gap-1 text-[11px] font-bold tracking-wide text-teal-light uppercase hover:underline"
      >
        <Star className="h-3.5 w-3.5" />
        Promote
      </button>
      <button
        type="button"
        onClick={remove}
        aria-label="Delete"
        className="shrink-0 text-muted hover:text-red-light"
      >
        <Trash2 className="h-4 w-4" />
      </button>
    </Card>
  );
}

function KindColumn({ kind, title, description }: { kind: Kind; title: string; description: string }) {
  const [options, setOptions] = useState<Option[]>([]);
  const [loading, setLoading] = useState(true);
  const [editing, setEditing] = useState<Option | null>(null);
  const [adding, setAdding] = useState(false);
  const sensors = useSensors(
    useSensor(PointerSensor, { activationConstraint: { distance: 4 } }),
    useSensor(TouchSensor),
  );

  function load() {
    fetch(`/api/admin/agency-options?kind=${kind}`)
      .then((res) => res.json())
      .then((data) => setOptions(data.options ?? []))
      .finally(() => setLoading(false));
  }

  useEffect(() => {
    load();
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, []);

  const globalOptions = options.filter((o) => o.isGlobal);
  const personalOptions = options.filter((o) => !o.isGlobal);

  async function handleDragEnd(event: DragEndEvent) {
    const { active, over } = event;
    if (!over || active.id === over.id) return;
    const ids = globalOptions.map((o) => o.id);
    const oldIndex = ids.indexOf(String(active.id));
    const newIndex = ids.indexOf(String(over.id));
    if (oldIndex === -1 || newIndex === -1) return;
    const reordered = [...globalOptions];
    const [moved] = reordered.splice(oldIndex, 1);
    reordered.splice(newIndex, 0, moved);
    setOptions([...reordered, ...personalOptions]);
    await fetch("/api/admin/agency-options", {
      method: "PATCH",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({ kind, reorder: reordered.map((o) => o.id) }),
    });
  }

  return (
    <div className="space-y-4">
      <div>
        <h2 className="font-condensed text-lg font-extrabold tracking-wide text-white uppercase">
          {title}
        </h2>
        <p className="text-sm text-muted">{description}</p>
      </div>

      <Button onClick={() => setAdding(true)} variant="secondary">
        <Plus className="size-4" />
        Add
      </Button>

      {loading ? (
        <Skeleton rows={4} />
      ) : (
        <>
          <DndContext sensors={sensors} collisionDetection={closestCenter} onDragEnd={handleDragEnd}>
            <SortableContext items={globalOptions.map((o) => o.id)} strategy={verticalListSortingStrategy}>
              <div className="space-y-2">
                {globalOptions.map((option) => (
                  <GlobalRow
                    key={option.id}
                    kind={kind}
                    option={option}
                    onEdit={() => setEditing(option)}
                    onChanged={load}
                  />
                ))}
              </div>
            </SortableContext>
          </DndContext>

          {personalOptions.length > 0 && (
            <div className="space-y-2">
              <h3 className="font-condensed pt-2 text-xs font-bold tracking-[0.1em] text-muted uppercase">
                Personal additions — not yet agency-wide
              </h3>
              {personalOptions.map((option) => (
                <PersonalRow key={option.id} option={option} onChanged={load} />
              ))}
            </div>
          )}
        </>
      )}

      {editing && <EditModal option={editing} onClose={() => setEditing(null)} onSaved={load} />}
      {adding && <AddModal kind={kind} onClose={() => setAdding(false)} onSaved={load} />}
    </div>
  );
}

function SeedStarterSet() {
  const [seeding, setSeeding] = useState(false);
  const [result, setResult] = useState<{ tagsSeeded: number; leadTypesSeeded: number; sourcesSeeded: number } | null>(
    null,
  );
  const [error, setError] = useState<string | null>(null);

  async function seed() {
    setSeeding(true);
    setError(null);
    try {
      const res = await fetch("/api/admin/agency-options/seed", { method: "POST" });
      const data = await res.json().catch(() => ({}));
      if (!res.ok) {
        setError(data.error ?? "Failed to seed.");
        return;
      }
      setResult(data);
      window.location.reload();
    } finally {
      setSeeding(false);
    }
  }

  return (
    <Card className="flex flex-wrap items-center justify-between gap-3 lg:col-span-3">
      <div>
        <p className="font-condensed text-sm font-extrabold tracking-wide text-white uppercase">Seed Starter Set</p>
        <p className="text-sm text-muted">
          One-time (safe to re-run) — adds the standard Tags, the 7 built-in Lead Types plus Truckers, and the
          standard Lead Sources, skipping anything that already exists.
        </p>
        {result && (
          <p className="mt-1 text-sm text-teal-light">
            Added {result.tagsSeeded} tags, {result.leadTypesSeeded} lead types, {result.sourcesSeeded} sources.
          </p>
        )}
        {error && <p className="mt-1 text-sm text-red-light">{error}</p>}
      </div>
      <Button onClick={seed} disabled={seeding} variant="secondary">
        {seeding ? "Seeding..." : "Seed Starter Set"}
      </Button>
    </Card>
  );
}

export function AgencyOptionsPanel() {
  return (
    <div className="grid gap-8 lg:grid-cols-3">
      <SeedStarterSet />
      <KindColumn
        kind="TAG"
        title="Tags"
        description="Agency-wide tag options offered everywhere a Contact can be tagged."
      />
      <KindColumn
        kind="LEAD_TYPE"
        title="Lead Types"
        description="Product lines offered when adding or editing a Contact. The 7 built-ins can't be renamed or removed; add your own below."
      />
      <KindColumn
        kind="LEAD_SOURCE"
        title="Lead Sources"
        description="Source options offered when adding or editing a Contact."
      />
    </div>
  );
}
