"use client";

import { useState } from "react";
import { ChevronDown, ChevronRight } from "lucide-react";
import { interpolate, type ScriptFillValues } from "@/lib/scripts/interpolate";
import type { ApiScriptBlock, ChecklistItem } from "./types";

/** A subDropdown's nested blocks are plain {kind,html|text} objects stored
 * in the parent block's `items` column (see lib/scripts/types.ts's
 * ScriptBlock["subDropdown"]) — never their own DB rows, so they're given a
 * synthetic id here (their index) purely so this component can key/address
 * them the same way as a real ApiScriptBlock. */
type NestedBlock = { kind: string; html?: string; text?: string };
function toApiBlock(nested: NestedBlock, index: number): ApiScriptBlock {
  return {
    id: `nested-${index}`,
    order: index,
    kind: nested.kind,
    html: nested.html ?? null,
    text: nested.text ?? null,
    heading: null,
    label: null,
    items: null,
  };
}

/** One block, rendered by its `kind` exactly like the original tool's
 * color-coded legend (client dialogue / agent-only note / if-then condition
 * / power question / sub-label / bulleted callout / discovery checklist),
 * redesigned with the app's own metal/copper visual language instead of the
 * standalone tool's own CSS variables.
 *
 * `html`/`text` content is static, admin-authored copy (never end-user
 * input) carrying a handful of inline tags (<strong>, <em>, <br>, the
 * pause-marker <span>) from the original scripts — rendered via
 * dangerouslySetInnerHTML same as the source tool did, inside the
 * `.guided-script-prose` wrapper that styles the pause marker
 * (globals.css). In edit mode this flips to a plain textarea over that same
 * raw markup, so an admin edits the authored HTML directly rather than
 * through a rich editor. */
export function ScriptBlockView({
  block,
  fillValues,
  editMode,
  onEditBlock,
}: {
  block: ApiScriptBlock;
  fillValues: ScriptFillValues;
  editMode: boolean;
  onEditBlock?: (blockId: string, patch: Partial<ApiScriptBlock>) => void;
}) {
  if (editMode && onEditBlock) {
    return <EditableBlock block={block} onEditBlock={onEditBlock} />;
  }

  switch (block.kind) {
    case "client":
      return (
        <div
          className="guided-script-prose rounded-r-lg border-l-4 border-copper bg-surface p-4 text-[15px] leading-relaxed text-foreground"
          dangerouslySetInnerHTML={{ __html: interpolate(block.html ?? "", fillValues) }}
        />
      );
    case "agentNote":
      return (
        <div className="guided-script-prose rounded-lg border border-teal/30 bg-teal/10 p-4 text-sm text-foreground">
          <p className="mb-1 text-[10px] font-bold tracking-[0.12em] text-teal uppercase">
            Agent note only
          </p>
          <div dangerouslySetInnerHTML={{ __html: interpolate(block.html ?? "", fillValues) }} />
        </div>
      );
    case "condition":
      return (
        <div
          className="guided-script-prose rounded-r-lg border-l-4 border-green bg-green/10 p-4 text-sm leading-relaxed text-foreground"
          dangerouslySetInnerHTML={{ __html: interpolate(block.html ?? "", fillValues) }}
        />
      );
    case "gold":
      return (
        <div
          className="guided-script-prose rounded-lg border border-gold/30 bg-gold/10 p-4 text-sm leading-relaxed font-semibold text-foreground"
          dangerouslySetInnerHTML={{ __html: interpolate(block.html ?? "", fillValues) }}
        />
      );
    case "subLabel":
      return (
        <p className="text-[11px] font-bold tracking-[0.14em] text-copper uppercase">
          {block.text}
        </p>
      );
    case "bulletNote":
      return (
        <div className="rounded-lg border border-border bg-background/40 p-4">
          <h4 className="mb-2 text-sm font-bold text-foreground">{block.heading}</h4>
          <ul className="list-disc space-y-1.5 pl-5 text-sm leading-relaxed text-muted">
            {((block.items as string[] | null) ?? []).map((item, i) => (
              <li key={i}>{item}</li>
            ))}
          </ul>
        </div>
      );
    case "checklist":
      return (
        <div className="flex flex-col gap-2">
          {block.label && (
            <p className="text-[11px] font-bold tracking-[0.1em] text-muted uppercase">
              {block.label}
            </p>
          )}
          {((block.items as ChecklistItem[] | null) ?? []).map((item, i) => (
            <ChecklistRow key={i} item={item} />
          ))}
        </div>
      );
    case "subDropdown":
      return <SubDropdown block={block} fillValues={fillValues} />;
    default:
      return null;
  }
}

function SubDropdown({
  block,
  fillValues,
}: {
  block: ApiScriptBlock;
  fillValues: ScriptFillValues;
}) {
  const [open, setOpen] = useState(false);
  const nested = ((block.items as NestedBlock[] | null) ?? []).map(toApiBlock);
  return (
    <div className="rounded-lg border border-dashed border-copper-dim">
      <button
        type="button"
        onClick={() => setOpen((v) => !v)}
        className="flex w-full items-center gap-2 px-4 py-3 text-left text-sm font-bold text-copper"
      >
        {open ? <ChevronDown className="h-4 w-4" /> : <ChevronRight className="h-4 w-4" />}
        {block.heading}
      </button>
      {open && (
        <div className="flex flex-col gap-3 border-t border-dashed border-copper-dim p-4">
          {nested.map((b) => (
            <ScriptBlockView key={b.id} block={b} fillValues={fillValues} editMode={false} />
          ))}
        </div>
      )}
    </div>
  );
}

function ChecklistRow({ item }: { item: ChecklistItem }) {
  return (
    <label className="guided-script-prose flex cursor-pointer items-start gap-3 rounded-lg border border-border bg-surface p-3 text-sm transition-colors hover:border-copper-dim-gradient">
      <input type="checkbox" className="mt-1 accent-copper" />
      <span className="flex flex-col gap-1">
        <span dangerouslySetInnerHTML={{ __html: item.text }} />
        {item.filler && (
          <span
            className="text-xs text-muted italic"
            dangerouslySetInnerHTML={{ __html: item.filler }}
          />
        )}
      </span>
    </label>
  );
}

function EditableBlock({
  block,
  onEditBlock,
}: {
  block: ApiScriptBlock;
  onEditBlock: (blockId: string, patch: Partial<ApiScriptBlock>) => void;
}) {
  if (block.kind === "subLabel") {
    return (
      <input
        value={block.text ?? ""}
        onChange={(e) => onEditBlock(block.id, { text: e.target.value })}
        className="w-full rounded-md border-[1.5px] border-copper-dim bg-surface px-3 py-2 text-[13px] font-bold tracking-[0.1em] text-copper uppercase outline-none"
      />
    );
  }
  if (block.kind === "bulletNote") {
    const items = (block.items as string[] | null) ?? [];
    return (
      <div className="rounded-lg border-[1.5px] border-copper-dim bg-background/40 p-4">
        <input
          value={block.heading ?? ""}
          onChange={(e) => onEditBlock(block.id, { heading: e.target.value })}
          className="mb-2 w-full rounded-md border border-border bg-surface px-2 py-1 text-sm font-bold text-foreground outline-none"
        />
        <textarea
          value={items.join("\n")}
          onChange={(e) => onEditBlock(block.id, { items: e.target.value.split("\n") })}
          rows={Math.max(3, items.length)}
          className="w-full rounded-md border border-border bg-surface px-2 py-1.5 text-sm text-foreground outline-none"
        />
        <p className="mt-1 text-[11px] text-muted">One bullet per line.</p>
      </div>
    );
  }
  if (block.kind === "subDropdown") {
    const nested = (block.items as NestedBlock[] | null) ?? [];
    return (
      <div className="rounded-lg border-[1.5px] border-dashed border-copper-dim p-4">
        <input
          value={block.heading ?? ""}
          onChange={(e) => onEditBlock(block.id, { heading: e.target.value })}
          className="mb-2 w-full rounded-md border border-border bg-surface px-2 py-1 text-sm font-bold text-copper outline-none"
        />
        <p className="mb-2 text-[11px] text-muted">
          Nested blocks (one per box) — the kind of each stays fixed, only its text is editable here.
        </p>
        {nested.map((n, i) => (
          <textarea
            key={i}
            value={n.html ?? n.text ?? ""}
            onChange={(e) => {
              const next = [...nested];
              next[i] = { ...next[i], [n.html !== undefined ? "html" : "text"]: e.target.value };
              onEditBlock(block.id, { items: next });
            }}
            rows={3}
            className="mb-2 w-full rounded-md border border-border bg-surface px-2 py-1.5 font-mono text-[13px] text-foreground outline-none"
          />
        ))}
      </div>
    );
  }
  if (block.kind === "checklist") {
    const items = (block.items as ChecklistItem[] | null) ?? [];
    return (
      <div className="flex flex-col gap-2 rounded-lg border-[1.5px] border-copper-dim bg-background/40 p-4">
        <input
          value={block.label ?? ""}
          onChange={(e) => onEditBlock(block.id, { label: e.target.value })}
          className="w-full rounded-md border border-border bg-surface px-2 py-1 text-[11px] font-bold tracking-[0.1em] text-muted uppercase outline-none"
        />
        {items.map((item, i) => (
          <div key={i} className="flex flex-col gap-1 rounded-md border border-border bg-surface p-2">
            <textarea
              value={item.text}
              onChange={(e) => {
                const next = [...items];
                next[i] = { ...next[i], text: e.target.value };
                onEditBlock(block.id, { items: next });
              }}
              rows={2}
              className="w-full bg-transparent text-sm text-foreground outline-none"
            />
            <textarea
              value={item.filler ?? ""}
              onChange={(e) => {
                const next = [...items];
                next[i] = { ...next[i], filler: e.target.value };
                onEditBlock(block.id, { items: next });
              }}
              rows={1}
              placeholder="Filler note (optional)"
              className="w-full bg-transparent text-xs text-muted italic outline-none"
            />
          </div>
        ))}
      </div>
    );
  }
  // client / agentNote / condition / gold all just carry `html`.
  return (
    <textarea
      value={block.html ?? ""}
      onChange={(e) => onEditBlock(block.id, { html: e.target.value })}
      rows={Math.max(3, Math.ceil((block.html?.length ?? 0) / 80))}
      className="w-full rounded-lg border-[1.5px] border-copper-dim bg-background/40 p-3 font-mono text-[13px] leading-relaxed text-foreground outline-none"
    />
  );
}
