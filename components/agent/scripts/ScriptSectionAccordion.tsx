"use client";

import { Check, ChevronDown, CircleHelp } from "lucide-react";
import { ScriptBlockView } from "./ScriptBlockView";
import type { ApiScriptSection, ApiScriptBlock } from "./types";
import type { ScriptFillValues } from "@/lib/scripts/interpolate";

export function ScriptSectionAccordion({
  sections,
  fillValues,
  doneIds,
  openId,
  onOpenChange,
  onMarkDone,
  onShowObjections,
  editMode,
  onEditBlock,
  onEditSectionTitle,
}: {
  sections: ApiScriptSection[];
  fillValues: ScriptFillValues;
  doneIds: Set<string>;
  openId: string | null;
  onOpenChange: (id: string) => void;
  onMarkDone: (section: ApiScriptSection) => void;
  onShowObjections: (key: string) => void;
  editMode: boolean;
  onEditBlock: (blockId: string, patch: Partial<ApiScriptBlock>) => void;
  onEditSectionTitle: (sectionId: string, title: string) => void;
}) {
  return (
    <div className="flex flex-col gap-3">
      {sections.map((section, i) => {
        const isOpen = openId === section.id;
        const isDone = doneIds.has(section.id);
        return (
          <div
            key={section.id}
            className="overflow-hidden rounded-xl border border-border bg-surface"
          >
            <button
              type="button"
              onClick={() => onOpenChange(section.id)}
              className="flex w-full items-center gap-3 px-4 py-3.5 text-left"
            >
              <span className="font-condensed flex h-6 w-6 shrink-0 items-center justify-center rounded-full bg-background text-xs font-bold text-muted">
                {i + 1}
              </span>
              {editMode ? (
                <input
                  value={section.title}
                  onClick={(e) => e.stopPropagation()}
                  onChange={(e) => onEditSectionTitle(section.id, e.target.value)}
                  className="flex-1 rounded-md border border-border bg-background/40 px-2 py-1 text-sm font-bold text-foreground outline-none"
                />
              ) : (
                <span className="flex-1 text-sm font-bold text-foreground">{section.title}</span>
              )}
              {isDone && (
                <span className="flex h-5 w-5 shrink-0 items-center justify-center rounded-full bg-green text-background">
                  <Check className="h-3.5 w-3.5" />
                </span>
              )}
              <ChevronDown
                className={`h-4 w-4 shrink-0 text-muted transition-transform ${isOpen ? "rotate-180" : ""}`}
              />
            </button>
            {isOpen && (
              <div className="flex flex-col gap-3 border-t border-border px-4 py-4">
                {section.blocks.map((block) => (
                  <ScriptBlockView
                    key={block.id}
                    block={block}
                    fillValues={fillValues}
                    editMode={editMode}
                    onEditBlock={onEditBlock}
                  />
                ))}
                <div className="flex items-center gap-2 pt-1">
                  <button
                    type="button"
                    onClick={() => onMarkDone(section)}
                    className={`font-condensed rounded-md px-4 py-2 text-[13px] font-bold tracking-[0.08em] uppercase transition-colors ${
                      isDone
                        ? "btn-metal-green"
                        : "border-[1.5px] border-border bg-transparent text-muted hover:border-copper-dim-gradient hover:text-foreground"
                    }`}
                  >
                    {isDone ? "Complete" : "Mark Done"}
                  </button>
                  {section.objectionsKey && (
                    <button
                      type="button"
                      onClick={() => onShowObjections(section.objectionsKey!)}
                      className="font-condensed inline-flex items-center gap-1.5 rounded-md border-[1.5px] border-border bg-transparent px-4 py-2 text-[13px] font-bold tracking-[0.08em] text-muted uppercase transition-colors hover:border-copper-dim-gradient hover:text-foreground"
                    >
                      <CircleHelp className="h-3.5 w-3.5" />
                      Objections
                    </button>
                  )}
                </div>
              </div>
            )}
          </div>
        );
      })}
    </div>
  );
}
