"use client";

import { useState } from "react";
import { useSearchParams } from "next/navigation";
import { SocialsTabs } from "@/components/portal/socials/SocialsTabs";
import { SocialsRecordingStudio } from "@/components/portal/socials/SocialsRecordingStudio";

type Tab = "board" | "record";
const TABS: { key: Tab; label: string }[] = [
  { key: "board", label: "Board" },
  { key: "record", label: "Record" },
];

/** A real page layout — a static sample board, since there's no real
 * production-stage field on any content model yet to drive this from (see
 * PreviewPill). No drag-and-drop here, unlike the Content Calendar, since
 * there's nothing underneath for a drop to actually update. Folds in the
 * old, separate Recording Studio page as a second tab — recording a take
 * is the step right before a clip enters this board's own "Editing"
 * column, so the two belong together. */
const COLUMNS: { label: string; color: string; items: { title: string; meta: string }[] }[] = [
  {
    label: "Scripted",
    color: "var(--sm-text-faint)",
    items: [
      { title: "\"I already have life insurance\" rebuttal", meta: "From Script Library" },
      { title: "Weekly recruiting recap", meta: "Draft notes only" },
    ],
  },
  {
    label: "Recording",
    color: "var(--sm-cyan)",
    items: [{ title: "Q4 recruiting call source video", meta: "62 min raw footage" }],
  },
  {
    label: "Editing",
    color: "var(--sm-orange)",
    items: [
      { title: "Clip 04 — \"Why I left my 9-to-5\"", meta: "AI Clips Studio" },
      { title: "Clip 11 — \"The real cost of comfort\"", meta: "AI Clips Studio" },
    ],
  },
  {
    label: "Scheduled",
    color: "var(--sm-copper)",
    items: [
      { title: "Nobody owes you motivation...", meta: "X + Threads · Today 7:40 PM" },
      { title: "Clip 04 — \"Why I left my 9-to-5\"", meta: "Instagram + TikTok · Today 8:15 PM" },
    ],
  },
  {
    label: "Posted",
    color: "var(--sm-green)",
    items: [{ title: "A weak person avoids pressure...", meta: "X + Threads · Yesterday" }],
  },
];

export function SocialsProductionCommandCenter() {
  const initialTab = useSearchParams().get("tab") === "record" ? "record" : "board";
  const [tab, setTab] = useState<Tab>(initialTab);

  if (tab === "record") {
    return (
      <div>
        <SocialsTabs tabs={TABS} active={tab} onChange={setTab} />
        <SocialsRecordingStudio />
      </div>
    );
  }

  return (
    <div>
      <SocialsTabs tabs={TABS} active={tab} onChange={setTab} />
      <div
        style={{
          display: "grid",
          gridTemplateColumns: `repeat(${COLUMNS.length}, minmax(200px, 1fr))`,
          gap: 14,
          overflowX: "auto",
        }}
      >
      {COLUMNS.map((column) => (
        <div key={column.label} style={{ display: "flex", flexDirection: "column", gap: 10, minWidth: 0 }}>
          <div style={{ display: "flex", alignItems: "center", gap: 6 }}>
            <span style={{ width: 7, height: 7, borderRadius: 999, background: column.color, flex: "none" }} />
            <span style={{ fontSize: 11.5, fontWeight: 700, letterSpacing: "0.04em", textTransform: "uppercase", color: "var(--sm-text-dim)" }}>
              {column.label}
            </span>
            <span style={{ fontSize: 11, color: "var(--sm-text-faint)" }}>{column.items.length}</span>
          </div>
          {column.items.map((item) => (
            <div
              key={item.title}
              className="card"
              style={{ padding: "12px 14px", display: "flex", flexDirection: "column", gap: 4 }}
            >
              <div style={{ fontSize: 12.5, fontWeight: 600, lineHeight: 1.35 }}>{item.title}</div>
              <div style={{ fontSize: 11, color: "var(--sm-text-faint)" }}>{item.meta}</div>
            </div>
          ))}
          {column.items.length === 0 && (
            <div className="card" style={{ padding: "12px 14px", fontSize: 11.5, color: "var(--sm-text-faint)" }}>
              Nothing here
            </div>
          )}
        </div>
      ))}
      </div>
    </div>
  );
}
