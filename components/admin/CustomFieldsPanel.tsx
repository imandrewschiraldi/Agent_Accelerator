"use client";

import { useEffect, useState } from "react";
import { GripVertical, Pencil, Plus, Trash2, X } from "lucide-react";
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
import { Input, Select } from "@/components/ui/Input";
import { Modal } from "@/components/ui/Modal";
import { Skeleton } from "@/components/ui/Skeleton";
import { EmptyState } from "@/components/ui/EmptyState";
import { ListChecks } from "lucide-react";

type Phase = "LEAD" | "CLIENT";
type FieldType = "TEXT" | "NUMBER" | "DATE" | "CHECKBOX" | "SELECT";

const FIELD_TYPES: FieldType[] = ["TEXT", "NUMBER", "DATE", "CHECKBOX", "SELECT"];
const FIELD_TYPE_LABELS: Record<FieldType, string> = {
  TEXT: "Text",
  NUMBER: "Number",
  DATE: "Date",
  CHECKBOX: "Checkbox",
  SELECT: "Dropdown",
};

type Field = {
  id: string;
  phase: Phase;
  name: string;
  type: FieldType;
  options: string[];
  order: number;
};

function FieldForm({
  phase,
  field,
  onClose,
  onSaved,
}: {
  phase: Phase;
  field: Field | null;
  onClose: () => void;
  onSaved: () => void;
}) {
  const isEdit = field !== null;
  const [name, setName] = useState(field?.name ?? "");
  const [type, setType] = useState<FieldType>(field?.type ?? "TEXT");
  const [options, setOptions] = useState<string[]>(field?.options ?? [""]);
  const [saving, setSaving] = useState(false);
  const [error, setError] = useState<string | null>(null);

  async function save() {
    setError(null);
    if (!name.trim()) return setError("Give it a name.");
    const cleanOptions = options.map((o) => o.trim()).filter(Boolean);
    if (type === "SELECT" && cleanOptions.length === 0) {
      return setError("Add at least one option.");
    }

    setSaving(true);
    try {
      const res = await fetch(
        isEdit ? `/api/admin/custom-fields/${field.id}` : "/api/admin/custom-fields",
        {
          method: isEdit ? "PATCH" : "POST",
          headers: { "Content-Type": "application/json" },
          body: JSON.stringify(
            isEdit
              ? { name: name.trim(), options: cleanOptions }
              : { phase, name: name.trim(), type, options: cleanOptions },
          ),
        },
      );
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
    <Modal
      open
      onClose={onClose}
      title={isEdit ? "Edit Field" : "Add Custom Field"}
      maxWidthClassName="max-w-md"
    >
      <div className="space-y-3">
        <Input
          placeholder="Field name"
          value={name}
          onChange={(e) => setName(e.target.value)}
        />
        {!isEdit && (
          <Select value={type} onChange={(e) => setType(e.target.value as FieldType)}>
            {FIELD_TYPES.map((t) => (
              <option key={t} value={t}>
                {FIELD_TYPE_LABELS[t]}
              </option>
            ))}
          </Select>
        )}
        {(isEdit ? field.type : type) === "SELECT" && (
          <div className="space-y-2">
            <label className="font-condensed block text-[11px] font-bold tracking-[0.1em] text-muted uppercase">
              Options
            </label>
            {options.map((opt, i) => (
              <div key={i} className="flex gap-2">
                <Input
                  value={opt}
                  onChange={(e) =>
                    setOptions((prev) => prev.map((o, idx) => (idx === i ? e.target.value : o)))
                  }
                  placeholder={`Option ${i + 1}`}
                />
                <button
                  type="button"
                  onClick={() => setOptions((prev) => prev.filter((_, idx) => idx !== i))}
                  aria-label="Remove option"
                  className="shrink-0 text-muted hover:text-red-light"
                >
                  <X className="h-4 w-4" />
                </button>
              </div>
            ))}
            <Button
              type="button"
              variant="ghost"
              onClick={() => setOptions((prev) => [...prev, ""])}
            >
              <Plus className="h-3.5 w-3.5" />
              Add Option
            </Button>
          </div>
        )}
        {error && <p className="text-sm text-red-light">{error}</p>}
        <Button onClick={save} disabled={saving} className="w-full">
          {saving ? "Saving..." : isEdit ? "Save Changes" : "Add Field"}
        </Button>
      </div>
    </Modal>
  );
}

function FieldRow({
  field,
  onEdit,
  onDeleted,
}: {
  field: Field;
  onEdit: () => void;
  onDeleted: () => void;
}) {
  async function remove() {
    if (!confirm(`Remove the "${field.name}" field? Every saved value for it is deleted too.`))
      return;
    const res = await fetch(`/api/admin/custom-fields/${field.id}`, { method: "DELETE" });
    if (res.ok) onDeleted();
  }

  const { attributes, listeners, setNodeRef, transform, transition, isDragging } = useSortable({
    id: field.id,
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
          {...attributes}
          {...listeners}
          title="Drag to reorder"
          className="flex h-6 w-6 shrink-0 cursor-grab touch-none items-center justify-center text-muted active:cursor-grabbing"
        >
          <GripVertical className="h-4 w-4" />
        </span>
        <span className="min-w-0 flex-1 truncate text-sm font-semibold text-white">
          {field.name}
        </span>
        <span className="font-condensed shrink-0 rounded-md bg-surface2 px-2 py-1 text-[10px] font-bold tracking-[0.08em] text-muted uppercase">
          {FIELD_TYPE_LABELS[field.type]}
        </span>
        <button
          type="button"
          onClick={onEdit}
          aria-label="Edit"
          className="shrink-0 text-muted hover:text-foreground"
        >
          <Pencil className="h-4 w-4" />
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
    </div>
  );
}

function PhaseColumn({
  phase,
  title,
  description,
}: {
  phase: Phase;
  title: string;
  description: string;
}) {
  const [fields, setFields] = useState<Field[]>([]);
  const [loading, setLoading] = useState(true);
  const [editing, setEditing] = useState<Field | "new" | null>(null);
  const sensors = useSensors(
    useSensor(PointerSensor, { activationConstraint: { distance: 4 } }),
    useSensor(TouchSensor),
  );

  function load() {
    fetch(`/api/admin/custom-fields?phase=${phase}`)
      .then((res) => res.json())
      .then((data) => setFields(data.fields ?? []))
      .finally(() => setLoading(false));
  }

  useEffect(() => {
    load();
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, []);

  async function handleDragEnd(event: DragEndEvent) {
    const { active, over } = event;
    if (!over || active.id === over.id) return;
    const ids = fields.map((f) => f.id);
    const oldIndex = ids.indexOf(String(active.id));
    const newIndex = ids.indexOf(String(over.id));
    if (oldIndex === -1 || newIndex === -1) return;
    const reordered = [...fields];
    const [moved] = reordered.splice(oldIndex, 1);
    reordered.splice(newIndex, 0, moved);
    setFields(reordered);
    await fetch("/api/admin/custom-fields", {
      method: "PATCH",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({ phase, reorder: reordered.map((f) => f.id) }),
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

      <Button onClick={() => setEditing("new")} variant="secondary">
        <Plus className="size-4" />
        Add Field
      </Button>

      {loading ? (
        <Skeleton rows={4} />
      ) : fields.length === 0 ? (
        <EmptyState icon={ListChecks} message="No custom fields yet." />
      ) : (
        <DndContext sensors={sensors} collisionDetection={closestCenter} onDragEnd={handleDragEnd}>
          <SortableContext items={fields.map((f) => f.id)} strategy={verticalListSortingStrategy}>
            <div className="space-y-2">
              {fields.map((field) => (
                <FieldRow
                  key={field.id}
                  field={field}
                  onEdit={() => setEditing(field)}
                  onDeleted={load}
                />
              ))}
            </div>
          </SortableContext>
        </DndContext>
      )}

      {editing && (
        <FieldForm
          phase={phase}
          field={editing === "new" ? null : editing}
          onClose={() => setEditing(null)}
          onSaved={load}
        />
      )}
    </div>
  );
}

export function CustomFieldsPanel() {
  return (
    <div className="grid gap-8 lg:grid-cols-2">
      <PhaseColumn
        phase="LEAD"
        title="Lead Fields"
        description="Extra fields shown on every Lead's detail page, in Contacts and the Vault."
      />
      <PhaseColumn
        phase="CLIENT"
        title="Client Fields"
        description="Extra fields shown when editing any submitted policy in Book of Business."
      />
    </div>
  );
}
