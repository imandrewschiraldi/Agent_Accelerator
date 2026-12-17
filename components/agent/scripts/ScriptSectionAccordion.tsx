"use client";

import { ChevronDown, CircleHelp } from "lucide-react";
import { ScriptBlockView } from "./ScriptBlockView";
import type { ApiScriptSection, ApiScriptBlock } from "./types";
import type { ScriptFillValues } from "@/lib/scripts/interpolate";
import styles from "./salesScript.module.css";
import { cn } from "@/lib/cn";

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
    <div>
      {sections.map((section, i) => {
        const isOpen = openId === section.id;
        const isDone = doneIds.has(section.id);
        return (
          <div key={section.id} className={cn(styles.section, isOpen && styles.open)}>
            <button type="button" onClick={() => onOpenChange(section.id)} className={styles["sec-hdr"]}>
              <span className={styles["step-num"]}>{i + 1}</span>
              {editMode ? (
                <input
                  value={section.title}
                  onClick={(e) => e.stopPropagation()}
                  onChange={(e) => onEditSectionTitle(section.id, e.target.value)}
                  className="flex-1 rounded-md border border-border bg-background/40 px-2 py-1 text-sm font-bold text-foreground outline-none"
                />
              ) : (
                <span className={styles["sec-title"]}>{section.title}</span>
              )}
              <span className={cn(styles["sec-chk"], isDone && styles.done)}>
                <svg viewBox="0 0 24 24" fill="none">
                  <polyline points="4 13 9 18 20 6" />
                </svg>
              </span>
              <ChevronDown className={styles.chevron} />
            </button>
            {isOpen && (
              <div className={styles["sec-body"]}>
                {section.blocks.map((block) => (
                  <ScriptBlockView
                    key={block.id}
                    block={block}
                    fillValues={fillValues}
                    editMode={editMode}
                    onEditBlock={onEditBlock}
                  />
                ))}
                <div className={styles["action-row"]}>
                  <button
                    type="button"
                    onClick={() => onMarkDone(section)}
                    className={cn(styles.mdone, isDone && styles.marked)}
                  >
                    {isDone ? "Complete" : "Mark Done"}
                  </button>
                  {section.objectionsKey && (
                    <button
                      type="button"
                      onClick={() => onShowObjections(section.objectionsKey!)}
                      className={styles["obj-btn"]}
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
