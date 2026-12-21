"use client";

import { useEffect, useState } from "react";
import { Plus } from "lucide-react";
import { SuiteModal } from "@/components/portal/SuiteModal";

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

function statusPillStyle(status: Campaign["status"]): React.CSSProperties | undefined {
  if (status === "RUNNING") return { color: "#8ef0c8", borderColor: "rgba(52,211,153,0.4)" };
  if (status === "DRAFT") return { color: "var(--sm-copper)", borderColor: "rgba(198,109,53,0.4)" };
  if (status === "PAUSED" || status === "DONE") return { color: "var(--sm-text-dim)" };
  return undefined;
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
    <SuiteModal open={open} onClose={onClose} title="New Campaign" maxWidth={720}>
      <div style={{ display: "flex", flexDirection: "column", gap: 16 }}>
        <input
          className="field-sm"
          style={{ width: "100%" }}
          placeholder="Campaign name"
          value={name}
          onChange={(e) => setName(e.target.value)}
        />

        <div style={{ display: "flex", gap: 8 }}>
          <button
            type="button"
            className={sourceType === "LIST" ? "btn btn-primary btn-sm" : "btn btn-ghost btn-sm"}
            onClick={() => setSourceType("LIST")}
          >
            List (CSV / Manual / CRM)
          </button>
          <button
            type="button"
            className={sourceType === "LIVE_SHEET" ? "btn btn-primary btn-sm" : "btn btn-ghost btn-sm"}
            onClick={() => setSourceType("LIVE_SHEET")}
          >
            Live Google Sheet
          </button>
        </div>

        {sourceType === "LIST" ? (
          <select className="field-sm" style={{ width: "100%" }} value={listId} onChange={(e) => setListId(e.target.value)}>
            <option value="">Choose a list…</option>
            {lists.map((l) => (
              <option key={l.id} value={l.id}>
                {l.name} ({l._count.contacts})
              </option>
            ))}
          </select>
        ) : (
          <label style={{ display: "flex", alignItems: "center", gap: 8, fontSize: 13 }}>
            <input type="checkbox" checked={isMain} onChange={(e) => setIsMain(e.target.checked)} />
            Make this the main always-on campaign (every new synced contact auto-enrolls)
          </label>
        )}

        <div className="grid-2">
          <label style={{ display: "block", fontSize: 12.5, color: "var(--sm-text-dim)" }}>
            Send from
            <input
              className="field-sm"
              style={{ width: "100%", marginTop: 6 }}
              type="number"
              min={0}
              max={23}
              value={sendStartHour}
              onChange={(e) => setSendStartHour(Number(e.target.value))}
            />
          </label>
          <label style={{ display: "block", fontSize: 12.5, color: "var(--sm-text-dim)" }}>
            Send until
            <input
              className="field-sm"
              style={{ width: "100%", marginTop: 6 }}
              type="number"
              min={0}
              max={23}
              value={sendEndHour}
              onChange={(e) => setSendEndHour(Number(e.target.value))}
            />
          </label>
        </div>
        <p style={{ fontSize: 11.5, color: "var(--sm-text-faint)" }}>
          Hours are clamped to 8am–9pm in each lead&apos;s own local time regardless of what&apos;s set here.
        </p>

        <div style={{ display: "flex", gap: 6 }}>
          {DAY_LABELS.map((label, i) => (
            <span
              key={label}
              className={sendDays.includes(i) ? "pill active" : "pill"}
              style={{ cursor: "pointer" }}
              onClick={() => toggleDay(i)}
            >
              {label}
            </span>
          ))}
        </div>

        <label style={{ display: "flex", alignItems: "center", gap: 8, fontSize: 13 }}>
          <input type="checkbox" checked={aiReplies} onChange={(e) => setAiReplies(e.target.checked)} />
          Let the AI reply and book appointments for this campaign
        </label>

        <div style={{ display: "flex", flexDirection: "column", gap: 12 }}>
          <p style={{ fontSize: 11, fontWeight: 700, letterSpacing: "0.06em", color: "var(--sm-text-faint)", textTransform: "uppercase" }}>
            Steps
          </p>
          {steps.map((step, i) => (
            <div key={i} style={{ border: "1px solid var(--sm-border)", borderRadius: 10, padding: 12 }}>
              <div style={{ marginBottom: 8, display: "flex", alignItems: "center", gap: 12 }}>
                <label style={{ fontSize: 12, color: "var(--sm-text-dim)" }}>
                  Day{" "}
                  <input
                    type="number"
                    min={0}
                    className="field-sm"
                    style={{ width: 56, display: "inline-block" }}
                    value={step.dayOffset}
                    onChange={(e) => {
                      const next = [...steps];
                      next[i] = { ...step, dayOffset: Number(e.target.value) };
                      setSteps(next);
                    }}
                  />
                </label>
                <label style={{ fontSize: 12, color: "var(--sm-text-dim)" }}>
                  Phone #{" "}
                  <select
                    className="field-sm"
                    style={{ display: "inline-block" }}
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
                    style={{ marginLeft: "auto", fontSize: 12, color: "var(--sm-red)", background: "none", border: 0, cursor: "pointer" }}
                    onClick={() => setSteps(steps.filter((_, idx) => idx !== i))}
                  >
                    Remove
                  </button>
                )}
              </div>
              <textarea
                rows={2}
                style={{
                  width: "100%",
                  background: "var(--sm-surface-hi)",
                  border: "1px solid var(--sm-border)",
                  borderRadius: 10,
                  padding: "8px 11px",
                  color: "var(--sm-text)",
                  fontFamily: "var(--sm-font-body)",
                  fontSize: 13,
                  resize: "vertical",
                }}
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
                style={{
                  width: "100%",
                  marginTop: 8,
                  background: "var(--sm-surface-hi)",
                  border: "1px solid var(--sm-border)",
                  borderRadius: 10,
                  padding: "8px 11px",
                  color: "var(--sm-text)",
                  fontFamily: "var(--sm-font-body)",
                  fontSize: 13,
                  resize: "vertical",
                }}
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
          <button type="button" className="btn btn-ghost btn-sm" style={{ alignSelf: "flex-start" }} onClick={() => setSteps([...steps, emptyStep()])}>
            + Add Step
          </button>
        </div>

        {error && <p style={{ fontSize: 13, color: "var(--sm-red)" }}>{error}</p>}
        <div style={{ display: "flex", justifyContent: "flex-end", gap: 8 }}>
          <button type="button" className="btn btn-ghost" onClick={onClose}>
            Cancel
          </button>
          <button type="button" className="btn btn-primary" onClick={create} disabled={saving}>
            {saving ? "Creating…" : "Create Campaign"}
          </button>
        </div>
      </div>
    </SuiteModal>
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
    <SuiteModal open onClose={onClose} title={`Start "${campaign.name}"`}>
      <div style={{ display: "flex", flexDirection: "column", gap: 16 }}>
        <div style={{ display: "flex", gap: 8 }}>
          <button type="button" className={!later ? "btn btn-primary btn-sm" : "btn btn-ghost btn-sm"} onClick={() => setLater(false)}>
            Start Now
          </button>
          <button type="button" className={later ? "btn btn-primary btn-sm" : "btn btn-ghost btn-sm"} onClick={() => setLater(true)}>
            Start Later
          </button>
        </div>
        {later && (
          <input className="field-sm" style={{ width: "100%" }} type="datetime-local" value={when} onChange={(e) => setWhen(e.target.value)} />
        )}
        <div style={{ display: "flex", justifyContent: "flex-end", gap: 8 }}>
          <button type="button" className="btn btn-ghost" onClick={onClose}>
            Cancel
          </button>
          <button type="button" className="btn btn-primary" onClick={start} disabled={starting || (later && !when)}>
            {starting ? "Starting…" : "Start"}
          </button>
        </div>
      </div>
    </SuiteModal>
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
      <div style={{ display: "flex", justifyContent: "flex-end", marginBottom: 18 }}>
        <button className="btn btn-primary" type="button" onClick={() => setBuilderOpen(true)}>
          <Plus width={13} height={13} />
          New campaign
        </button>
      </div>

      {campaigns.length === 0 && <p style={{ fontSize: 13, color: "var(--sm-text-dim)" }}>No campaigns yet.</p>}
      <div className="grid-3">
        {campaigns.map((c) => (
          <div key={c.id} className="camp-card">
            <div style={{ display: "flex", alignItems: "center", justifyContent: "space-between", gap: 8 }}>
              <span style={{ fontWeight: 700, fontSize: 14.5 }}>{c.name}</span>
              {c.isMain && (
                <span className="pill active" style={{ fontSize: 10 }}>
                  MAIN
                </span>
              )}
            </div>
            <div style={{ display: "flex", gap: 6, flexWrap: "wrap" }}>
              <span className="pill" style={{ fontSize: 11 }}>
                {c.sourceType === "LIVE_SHEET" ? "Live Sheet" : `List · ${c.list?.name ?? "List"}`}
              </span>
              <span className="pill" style={statusPillStyle(c.status)}>
                {c.status}
              </span>
            </div>
            <div style={{ display: "flex", gap: 18, fontSize: 12, color: "var(--sm-text-dim)" }}>
              <span>
                <strong style={{ color: "var(--sm-text)" }}>
                  {c._count.enrollments > 0 ? c._count.enrollments.toLocaleString() : "—"}
                </strong>{" "}
                enrolled
              </span>
              <span>
                <strong style={{ color: "var(--sm-text)" }}>{c.steps.length}</strong> step
                {c.steps.length === 1 ? "" : "s"}
              </span>
            </div>
            <div>
              {c.status === "RUNNING" ? (
                <button className="btn btn-ghost btn-sm" type="button" style={{ alignSelf: "flex-start" }} onClick={() => pause(c.id)}>
                  Pause
                </button>
              ) : c.status === "DONE" ? (
                <button className="btn btn-ghost btn-sm" type="button" style={{ alignSelf: "flex-start" }} disabled>
                  Completed
                </button>
              ) : (
                <button
                  className="btn btn-primary btn-sm"
                  type="button"
                  style={{ alignSelf: "flex-start" }}
                  onClick={() => setStartTarget(c)}
                >
                  Start
                </button>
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
