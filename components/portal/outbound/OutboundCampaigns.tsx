"use client";

import { useEffect, useState } from "react";
import { Button } from "@/components/ui/Button";
import { Modal } from "@/components/ui/Modal";
import { Input, Select } from "@/components/ui/Input";
import { cn } from "@/lib/cn";

const TEXTAREA_CLASS =
  "w-full rounded-lg border border-copper-focus-gradient bg-surface px-3 py-2 text-sm text-foreground placeholder:text-muted focus:outline-none";
const DAY_LABELS = ["Sun", "Mon", "Tue", "Wed", "Thu", "Fri", "Sat"];

type Step = {
  dayOffset: number;
  phonePriority: number;
  messageTemplate: string;
  variants: string[];
  useAi: boolean;
};

type Campaign = {
  id: string;
  name: string;
  sourceType: "LIST" | "LIVE_SHEET";
  status: "DRAFT" | "RUNNING" | "PAUSED" | "DONE";
  isMain: boolean;
  startsAt: string | null;
  list: { name: string } | null;
  steps: Step[];
  _count: { enrollments: number };
};

type ContactList = { id: string; name: string; _count: { contacts: number } };

function emptyStep(): Step {
  return { dayOffset: 0, phonePriority: 1, messageTemplate: "", variants: [], useAi: false };
}

function statusBadgeClass(status: Campaign["status"]) {
  if (status === "RUNNING") return "border-emerald-500/40 text-emerald-300";
  if (status === "DRAFT") return "border-copper-dim-gradient text-copper";
  return "border-border text-muted";
}

function BuilderModal({ open, onClose, onCreated }: { open: boolean; onClose: () => void; onCreated: () => void }) {
  const [name, setName] = useState("");
  const [sourceType, setSourceType] = useState<"LIST" | "LIVE_SHEET">("LIST");
  const [lists, setLists] = useState<ContactList[]>([]);
  const [listId, setListId] = useState("");
  const [isMain, setIsMain] = useState(false);
  const [sendStartHour, setSendStartHour] = useState(10);
  const [sendEndHour, setSendEndHour] = useState(19);
  const [sendDays, setSendDays] = useState<number[]>([1, 2, 3, 4, 5]);
  const [aiReplies, setAiReplies] = useState(true);
  const [steps, setSteps] = useState<Step[]>([emptyStep()]);
  const [saving, setSaving] = useState(false);
  const [error, setError] = useState<string | null>(null);

  useEffect(() => {
    if (!open) return;
    fetch("/api/agent/outbound/lists")
      .then((res) => (res.ok ? res.json() : null))
      .then((json) => json && setLists(json.lists));
  }, [open]);

  function toggleDay(day: number) {
    setSendDays((prev) => (prev.includes(day) ? prev.filter((d) => d !== day) : [...prev, day].sort()));
  }

  async function create() {
    setError(null);
    if (!name.trim() || steps.some((s) => !s.messageTemplate.trim())) {
      setError("A name and a message for every step are required.");
      return;
    }
    if (sourceType === "LIST" && !listId) {
      setError("Pick a list for this campaign.");
      return;
    }
    setSaving(true);
    try {
      const res = await fetch("/api/agent/outbound/campaigns", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          name: name.trim(),
          sourceType,
          listId: sourceType === "LIST" ? listId : undefined,
          isMain: sourceType === "LIVE_SHEET" ? isMain : undefined,
          sendStartHour,
          sendEndHour,
          sendDays,
          aiReplies,
          steps: steps.map((s) => ({
            ...s,
            variants: s.variants.filter((v) => v.trim()),
          })),
        }),
      });
      const json = await res.json();
      if (!res.ok) {
        setError(json.error ?? "Could not create the campaign.");
        return;
      }
      onCreated();
      onClose();
      setName("");
      setSteps([emptyStep()]);
    } finally {
      setSaving(false);
    }
  }

  return (
    <Modal open={open} onClose={onClose} title="New Campaign" maxWidthClassName="max-w-3xl">
      <div className="space-y-4">
        <Input placeholder="Campaign name" value={name} onChange={(e) => setName(e.target.value)} />

        <div className="flex gap-2">
          <Button
            type="button"
            variant={sourceType === "LIST" ? "primary" : "ghost"}
            onClick={() => setSourceType("LIST")}
          >
            List (CSV / Manual / CRM)
          </Button>
          <Button
            type="button"
            variant={sourceType === "LIVE_SHEET" ? "primary" : "ghost"}
            onClick={() => setSourceType("LIVE_SHEET")}
          >
            Live Google Sheet
          </Button>
        </div>

        {sourceType === "LIST" ? (
          <Select value={listId} onChange={(e) => setListId(e.target.value)}>
            <option value="">Choose a list…</option>
            {lists.map((l) => (
              <option key={l.id} value={l.id}>
                {l.name} ({l._count.contacts})
              </option>
            ))}
          </Select>
        ) : (
          <label className="flex items-center gap-2 text-sm text-foreground">
            <input type="checkbox" checked={isMain} onChange={(e) => setIsMain(e.target.checked)} />
            Make this the main always-on campaign (every new synced contact auto-enrolls)
          </label>
        )}

        <div className="grid grid-cols-2 gap-3">
          <label className="block text-xs text-muted">
            Send from
            <Input
              className="mt-1"
              type="number"
              min={0}
              max={23}
              value={sendStartHour}
              onChange={(e) => setSendStartHour(Number(e.target.value))}
            />
          </label>
          <label className="block text-xs text-muted">
            Send until
            <Input
              className="mt-1"
              type="number"
              min={0}
              max={23}
              value={sendEndHour}
              onChange={(e) => setSendEndHour(Number(e.target.value))}
            />
          </label>
        </div>
        <p className="text-[11px] text-muted">
          Hours are clamped to 8am–9pm in each lead&apos;s own local time regardless of what&apos;s set here.
        </p>

        <div className="flex gap-1.5">
          {DAY_LABELS.map((label, i) => (
            <button
              key={label}
              type="button"
              onClick={() => toggleDay(i)}
              className={`rounded-md px-2.5 py-1 text-[11px] font-bold uppercase ${
                sendDays.includes(i) ? "bg-copper-gradient-12 text-[var(--copper-metal)]" : "bg-surface2 text-muted"
              }`}
            >
              {label}
            </button>
          ))}
        </div>

        <label className="flex items-center gap-2 text-sm text-foreground">
          <input type="checkbox" checked={aiReplies} onChange={(e) => setAiReplies(e.target.checked)} />
          Let the AI reply and book appointments for this campaign
        </label>

        <div className="space-y-3">
          <p className="text-xs font-bold tracking-[0.06em] text-muted uppercase">Steps</p>
          {steps.map((step, i) => (
            <div key={i} className="rounded-lg border border-border p-3">
              <div className="mb-2 flex items-center gap-3">
                <label className="text-xs text-muted">
                  Day{" "}
                  <input
                    type="number"
                    min={0}
                    className="w-14 rounded border border-border bg-surface2 px-1.5 py-0.5 text-foreground"
                    value={step.dayOffset}
                    onChange={(e) => {
                      const next = [...steps];
                      next[i] = { ...step, dayOffset: Number(e.target.value) };
                      setSteps(next);
                    }}
                  />
                </label>
                <label className="text-xs text-muted">
                  Phone #{" "}
                  <select
                    className="rounded border border-border bg-surface2 px-1.5 py-0.5 text-foreground"
                    value={step.phonePriority}
                    onChange={(e) => {
                      const next = [...steps];
                      next[i] = { ...step, phonePriority: Number(e.target.value) };
                      setSteps(next);
                    }}
                  >
                    <option value={1}>1</option>
                    <option value={2}>2</option>
                    <option value={3}>3</option>
                  </select>
                </label>
                {steps.length > 1 && (
                  <button
                    type="button"
                    className="ml-auto text-xs text-red-light"
                    onClick={() => setSteps(steps.filter((_, idx) => idx !== i))}
                  >
                    Remove
                  </button>
                )}
              </div>
              <textarea
                rows={2}
                className={TEXTAREA_CLASS}
                placeholder="Message — {{firstName}}, {{city}}, etc."
                value={step.messageTemplate}
                onChange={(e) => {
                  const next = [...steps];
                  next[i] = { ...step, messageTemplate: e.target.value };
                  setSteps(next);
                }}
              />
              <textarea
                rows={2}
                className={`${TEXTAREA_CLASS} mt-2`}
                placeholder="A/B variants, one per line (optional)"
                value={step.variants.join("\n")}
                onChange={(e) => {
                  const next = [...steps];
                  next[i] = { ...step, variants: e.target.value.split("\n") };
                  setSteps(next);
                }}
              />
            </div>
          ))}
          <Button type="button" variant="ghost" onClick={() => setSteps([...steps, emptyStep()])}>
            + Add Step
          </Button>
        </div>

        {error && <p className="text-sm text-red-light">{error}</p>}
        <div className="flex justify-end gap-2">
          <Button variant="ghost" onClick={onClose}>
            Cancel
          </Button>
          <Button onClick={create} disabled={saving}>
            {saving ? "Creating…" : "Create Campaign"}
          </Button>
        </div>
      </div>
    </Modal>
  );
}

function StartModal({
  campaign,
  onClose,
  onStarted,
}: {
  campaign: Campaign | null;
  onClose: () => void;
  onStarted: () => void;
}) {
  const [later, setLater] = useState(false);
  const [when, setWhen] = useState("");
  const [starting, setStarting] = useState(false);

  if (!campaign) return null;
  const target = campaign;

  async function start() {
    setStarting(true);
    try {
      await fetch(`/api/agent/outbound/campaigns/${target.id}/start`, {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify(later && when ? { startsAt: when } : {}),
      });
      onStarted();
      onClose();
    } finally {
      setStarting(false);
    }
  }

  return (
    <Modal open onClose={onClose} title={`Start "${campaign.name}"`}>
      <div className="space-y-4">
        <div className="flex gap-2">
          <Button type="button" variant={!later ? "primary" : "ghost"} onClick={() => setLater(false)}>
            Start Now
          </Button>
          <Button type="button" variant={later ? "primary" : "ghost"} onClick={() => setLater(true)}>
            Start Later
          </Button>
        </div>
        {later && (
          <Input type="datetime-local" value={when} onChange={(e) => setWhen(e.target.value)} />
        )}
        <div className="flex justify-end gap-2">
          <Button variant="ghost" onClick={onClose}>
            Cancel
          </Button>
          <Button onClick={start} disabled={starting || (later && !when)}>
            {starting ? "Starting…" : "Start"}
          </Button>
        </div>
      </div>
    </Modal>
  );
}

export function OutboundCampaigns() {
  const [campaigns, setCampaigns] = useState<Campaign[]>([]);
  const [builderOpen, setBuilderOpen] = useState(false);
  const [startTarget, setStartTarget] = useState<Campaign | null>(null);

  function load() {
    fetch("/api/agent/outbound/campaigns")
      .then((res) => (res.ok ? res.json() : null))
      .then((json) => json && setCampaigns(json.campaigns));
  }

  useEffect(() => {
    load();
  }, []);

  async function pause(id: string) {
    await fetch(`/api/agent/outbound/campaigns/${id}/pause`, { method: "POST" });
    load();
  }

  return (
    <div>
      <div className="mb-4 flex justify-end">
        <Button onClick={() => setBuilderOpen(true)}>New Campaign</Button>
      </div>

      {campaigns.length === 0 && <p className="text-sm text-muted">No campaigns yet.</p>}
      <div className="grid grid-cols-1 gap-4 sm:grid-cols-2 lg:grid-cols-3">
        {campaigns.map((c) => (
          <div key={c.id} className="flex flex-col gap-3 rounded-[10px] border border-border bg-surface2 p-4">
            <div className="flex items-center justify-between gap-2">
              <span className="text-[14.5px] font-bold text-white">{c.name}</span>
              {c.isMain && (
                <span className="shrink-0 rounded-full border border-white/30 bg-white/10 px-2 py-0.5 text-[10px] font-bold text-foreground">
                  MAIN
                </span>
              )}
            </div>
            <div className="flex flex-wrap gap-1.5">
              <span className="rounded-full border border-border px-2 py-0.5 text-[11px] font-semibold text-muted">
                {c.sourceType === "LIVE_SHEET" ? "Live Sheet" : `List · ${c.list?.name ?? "List"}`}
              </span>
              <span className={cn("rounded-full border px-2 py-0.5 text-[11px] font-semibold", statusBadgeClass(c.status))}>
                {c.status}
              </span>
            </div>
            <div className="flex gap-4 text-xs text-muted">
              <span>
                <strong className="font-semibold text-foreground">
                  {c._count.enrollments > 0 ? c._count.enrollments.toLocaleString() : "—"}
                </strong>{" "}
                enrolled
              </span>
              <span>
                <strong className="font-semibold text-foreground">{c.steps.length}</strong> step
                {c.steps.length === 1 ? "" : "s"}
              </span>
            </div>
            <div>
              {c.status === "RUNNING" ? (
                <Button variant="ghost" onClick={() => pause(c.id)}>
                  Pause
                </Button>
              ) : c.status === "DONE" ? (
                <Button variant="ghost" disabled>
                  Completed
                </Button>
              ) : (
                <Button variant="secondary" onClick={() => setStartTarget(c)}>
                  Start
                </Button>
              )}
            </div>
          </div>
        ))}
      </div>

      <BuilderModal open={builderOpen} onClose={() => setBuilderOpen(false)} onCreated={load} />
      <StartModal campaign={startTarget} onClose={() => setStartTarget(null)} onStarted={load} />
    </div>
  );
}
