"use client";

import { useEffect, useState } from "react";
import Link from "next/link";
import { Target } from "lucide-react";
import { Card } from "@/components/ui/Card";
import type { NextBestActionKind, NextBestActionItem } from "@/lib/nextBestAction";

const REASON_COLOR: Record<NextBestActionKind, string> = {
  taskOverdue: "text-red-light",
  followUpOverdue: "text-red-light",
  taskDueToday: "text-amber",
  annualReview: "text-teal-light",
  staleLead: "metal-copper-text",
};

/** "Who to work today" — a ranked merge of this agent's own overdue tasks,
 *  overdue policy follow-ups, annual-review-ready policies, and leads stuck
 *  in stage (see lib/nextBestAction.ts for the scoring). Self-fetching, same
 *  convention as MiniLeaderboard/GoalsMiniWidget — nothing here recomputes
 *  the ranking client-side. */
export function NextBestActionWidget() {
  const [items, setItems] = useState<NextBestActionItem[] | null>(null);

  useEffect(() => {
    let cancelled = false;
    fetch("/api/portal/next-best-action")
      .then((res) => (res.ok ? res.json() : Promise.reject()))
      .then((data) => !cancelled && setItems(data.items ?? []))
      .catch(() => !cancelled && setItems((prev) => prev ?? []));
    return () => {
      cancelled = true;
    };
  }, []);

  return (
    <Card className="flex h-full flex-col p-5">
      <div className="mb-4 flex items-center gap-2 border-b border-border pb-4">
        <Target className="h-[18px] w-[18px]" style={{ color: "var(--copper-metal-hi)" }} />
        <h3 className="font-condensed text-[15.5px] font-extrabold tracking-wide text-white uppercase">Next Best Action</h3>
      </div>

      {!items ? (
        <p className="text-sm text-muted">Loading...</p>
      ) : items.length === 0 ? (
        <p className="text-sm text-muted">Nothing urgent — your book is caught up.</p>
      ) : (
        <div className="flex flex-col gap-2.5">
          {items.map((item) => (
            <Link
              key={item.id}
              href={item.href}
              className="flex items-center justify-between gap-2 rounded-lg px-2 py-1.5 -mx-2 transition-colors hover:bg-surface2"
            >
              <span className="min-w-0 flex-1 truncate text-[13.5px] font-semibold text-foreground">{item.name}</span>
              <span className={`shrink-0 text-right text-[11.5px] font-bold ${REASON_COLOR[item.kind]}`}>{item.reason}</span>
            </Link>
          ))}
        </div>
      )}
    </Card>
  );
}
