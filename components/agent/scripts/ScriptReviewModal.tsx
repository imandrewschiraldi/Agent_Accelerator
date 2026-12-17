"use client";

import { Loader2 } from "lucide-react";
import { Modal } from "@/components/ui/Modal";
import { Button } from "@/components/ui/Button";

export type DirtyBlock = { id: string; kind: string; before: string; after: string };
export type DirtySection = { id: string; before: string; after: string };
export type DirtyObjection = { id: string; before: string; after: string };

function strip(html: string, max = 140): string {
  const text = html.replace(/<[^>]+>/g, "").trim();
  return text.length > max ? `${text.slice(0, max)}…` : text;
}

/** The deliberate second step before any admin edit goes live — Review
 * Changes shows exactly what's about to publish to every agent, and only
 * "Save & Publish" here actually sends it. There's no path from a typed
 * edit straight to a live PATCH without stopping here first. */
export function ScriptReviewModal({
  open,
  onClose,
  diff,
  saving,
  saveError,
  onPublish,
}: {
  open: boolean;
  onClose: () => void;
  diff: { blocks: DirtyBlock[]; sections: DirtySection[]; objections: DirtyObjection[] };
  saving: boolean;
  saveError: string | null;
  onPublish: () => void;
}) {
  const total = diff.blocks.length + diff.sections.length + diff.objections.length;

  return (
    <Modal open={open} onClose={onClose} title="Review changes" maxWidthClassName="max-w-3xl">
      <div className="flex flex-col gap-6 p-7">
        <p className="text-[15px] text-muted">
          <strong className="text-foreground">
            {total} {total === 1 ? "change" : "changes"}
          </strong>{" "}
          about to go live for every agent. Check each one, then publish.
        </p>

        {/* A divided changelog list, not a stack of cards — each entry is a
            row separated by a hairline rule, location label on the left,
            the actual before/after stacked on the right so the edit itself
            carries the visual weight, not a border around it. */}
        <div className="flex flex-col divide-y divide-border border-y border-border">
          {diff.sections.map((s) => (
            <div key={s.id} className="grid grid-cols-[140px_1fr] gap-6 py-5">
              <p className="text-[11px] font-bold tracking-[0.1em] text-copper uppercase">
                Section title
              </p>
              <div className="flex flex-col gap-1">
                <p className="text-[15px] text-muted line-through decoration-1">{s.before}</p>
                <p className="text-[15px] font-bold text-foreground">{s.after}</p>
              </div>
            </div>
          ))}
          {diff.blocks.map((b) => (
            <div key={b.id} className="grid grid-cols-[140px_1fr] gap-6 py-5">
              <p className="text-[11px] font-bold tracking-[0.1em] text-copper uppercase">
                {b.kind} block
              </p>
              <div className="flex flex-col gap-1">
                <p className="text-[15px] text-muted line-through decoration-1">{strip(b.before)}</p>
                <p className="text-[15px] font-bold text-foreground">{strip(b.after)}</p>
              </div>
            </div>
          ))}
        </div>

        {saveError && <p className="text-sm text-red">{saveError}</p>}

        <div className="flex items-center justify-end gap-5 pt-1">
          <button
            type="button"
            onClick={onClose}
            disabled={saving}
            className="font-condensed px-4 py-2 text-[13px] font-bold tracking-[0.08em] text-muted uppercase transition-colors hover:text-foreground disabled:opacity-40"
          >
            Keep Editing
          </button>
          <Button onClick={onPublish} disabled={saving || total === 0}>
            {saving && <Loader2 className="h-4 w-4 animate-spin" />}
            Save &amp; Publish
          </Button>
        </div>
      </div>
    </Modal>
  );
}
