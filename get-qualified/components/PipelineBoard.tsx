"use client";

import { useState, useTransition } from "react";
import Link from "next/link";
import clsx from "clsx";
import { DndContext, PointerSensor, useDraggable, useDroppable, useSensor, useSensors, type DragEndEvent } from "@dnd-kit/core";
import { moveDeal } from "@/lib/crm-actions";
import { STAGES, STAGE_LABELS, type DealStage } from "@/lib/stages";

export interface BoardDeal {
  id: string;
  contactId: string;
  business: string;
  owner: string;
  stage: DealStage;
  amount: number | null;
  commission: number;
  lastActivity: string; // already formatted ("3h ago")
  agentName?: string;
}

const usd = (n: number | null) => (n ? n.toLocaleString("en-US", { style: "currency", currency: "USD", maximumFractionDigits: 0 }) : "—");

const STAGE_ACCENT: Record<DealStage, string> = {
  new_lead: "border-t-slate-300",
  contacted: "border-t-sky-300",
  statements_requested: "border-t-amber-300",
  submitted: "border-t-indigo-300",
  offer_received: "border-t-mint",
  contract_out: "border-t-mint-600",
  funded: "border-t-brand",
  dead: "border-t-red-300",
};

export function PipelineBoard({ deals: initial, showAgent }: { deals: BoardDeal[]; showAgent: boolean }) {
  const [deals, setDeals] = useState(initial);
  const [view, setView] = useState<"board" | "table">("board");
  const [error, setError] = useState<string | null>(null);
  const [, startTransition] = useTransition();
  const sensors = useSensors(useSensor(PointerSensor, { activationConstraint: { distance: 6 } }));

  function move(id: string, stage: DealStage) {
    const deal = deals.find((d) => d.id === id);
    if (!deal || deal.stage === stage) return;
    let reason: string | undefined;
    if (stage === "dead") {
      const r = window.prompt("Why is this deal dead / DQ'd?", "");
      if (r === null) return;
      reason = r;
    }
    const before = deals;
    setDeals((ds) => ds.map((d) => (d.id === id ? { ...d, stage, lastActivity: "just now" } : d)));
    setError(null);
    startTransition(async () => {
      try {
        await moveDeal(id, stage, reason);
      } catch (e) {
        setDeals(before);
        setError(e instanceof Error ? e.message : "Couldn't move the deal.");
      }
    });
  }

  function onDragEnd(e: DragEndEvent) {
    if (e.over) move(String(e.active.id), e.over.id as DealStage);
  }

  return (
    <div>
      <div className="mb-3 flex items-center gap-3">
        <div className="flex rounded-lg border border-line bg-white p-0.5 text-sm">
          {(["board", "table"] as const).map((v) => (
            <button key={v} onClick={() => setView(v)} className={clsx("rounded-md px-3 py-1 capitalize", view === v ? "bg-brand text-white" : "text-muted hover:text-brand")}>
              {v === "board" ? "Kanban" : "Table"}
            </button>
          ))}
        </div>
        {error ? <span className="text-sm text-red-700">{error}</span> : null}
      </div>

      {view === "board" ? (
        <DndContext sensors={sensors} onDragEnd={onDragEnd}>
          <div className="flex gap-3 overflow-x-auto pb-4">
            {STAGES.map((s) => (
              <Column key={s} stage={s} deals={deals.filter((d) => d.stage === s)} showAgent={showAgent} />
            ))}
          </div>
        </DndContext>
      ) : (
        <div className="overflow-x-auto rounded-xl border border-line bg-white">
          <table className="w-full text-sm">
            <thead className="bg-canvas text-left text-xs uppercase tracking-wide text-muted">
              <tr>
                {["Business", "Owner", ...(showAgent ? ["Agent"] : []), "Stage", "Amount", "Est. commission", "Last activity"].map((h) => (
                  <th key={h} className="px-4 py-2 font-semibold">{h}</th>
                ))}
              </tr>
            </thead>
            <tbody>
              {deals.map((d) => (
                <tr key={d.id} className="border-t border-line">
                  <td className="px-4 py-2">
                    <Link href={`/contacts/${d.contactId}`} className="font-medium text-brand hover:underline">{d.business}</Link>
                  </td>
                  <td className="px-4 py-2">{d.owner}</td>
                  {showAgent ? <td className="px-4 py-2">{d.agentName}</td> : null}
                  <td className="px-4 py-2">
                    <select value={d.stage} onChange={(e) => move(d.id, e.target.value as DealStage)} className="rounded-md border border-line bg-white px-2 py-1 text-sm">
                      {STAGES.map((s) => <option key={s} value={s}>{STAGE_LABELS[s]}</option>)}
                    </select>
                  </td>
                  <td className="px-4 py-2">{usd(d.amount)}</td>
                  <td className="px-4 py-2">{usd(d.commission)}</td>
                  <td className="px-4 py-2 text-muted">{d.lastActivity}</td>
                </tr>
              ))}
              {!deals.length ? <tr><td colSpan={7} className="px-4 py-6 text-center text-muted">No deals yet. Interested replies create deals automatically, or open one from a contact.</td></tr> : null}
            </tbody>
          </table>
        </div>
      )}
    </div>
  );
}

function Column({ stage, deals, showAgent }: { stage: DealStage; deals: BoardDeal[]; showAgent: boolean }) {
  const { setNodeRef, isOver } = useDroppable({ id: stage });
  const total = deals.reduce((s, d) => s + (d.amount ?? 0), 0);
  return (
    <div ref={setNodeRef} className={clsx("flex w-64 shrink-0 flex-col rounded-xl border-t-4 bg-canvas", STAGE_ACCENT[stage], isOver && "ring-2 ring-mint")}>
      <div className="px-3 pb-2 pt-2.5">
        <div className="flex items-center justify-between text-sm font-semibold text-brand">
          {STAGE_LABELS[stage]}
          <span className="rounded-full bg-white px-2 text-xs text-muted">{deals.length}</span>
        </div>
        <div className="text-xs text-muted">{usd(total)}</div>
      </div>
      <div className="min-h-24 flex-1 space-y-2 px-2 pb-2">
        {deals.map((d) => <Card key={d.id} deal={d} showAgent={showAgent} />)}
      </div>
    </div>
  );
}

function Card({ deal, showAgent }: { deal: BoardDeal; showAgent: boolean }) {
  const { attributes, listeners, setNodeRef, transform, isDragging } = useDraggable({ id: deal.id });
  return (
    <div
      ref={setNodeRef}
      {...listeners}
      {...attributes}
      style={transform ? { transform: `translate3d(${transform.x}px, ${transform.y}px, 0)` } : undefined}
      className={clsx("cursor-grab rounded-lg border border-line bg-white p-3 text-sm shadow-sm", isDragging && "z-10 cursor-grabbing shadow-lg")}
    >
      <Link href={`/contacts/${deal.contactId}`} className="font-medium text-brand hover:underline" onPointerDown={(e) => e.stopPropagation()}>
        {deal.business}
      </Link>
      <div className="text-xs text-muted">{deal.owner}{showAgent && deal.agentName ? ` · ${deal.agentName}` : ""}</div>
      <div className="mt-2 flex items-end justify-between">
        <div>
          <div className="font-semibold text-brand">{usd(deal.amount)}</div>
          <div className="text-xs text-mint-600">{usd(deal.commission)} comm.</div>
        </div>
        <div className="text-xs text-muted">{deal.lastActivity}</div>
      </div>
    </div>
  );
}
