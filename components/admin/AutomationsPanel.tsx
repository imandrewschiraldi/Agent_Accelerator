"use client";

import { useEffect, useMemo, useState } from "react";
import { Pencil, Plus, Trash2, Zap } from "lucide-react";
import { Button } from "@/components/ui/Button";
import { Card } from "@/components/ui/Card";
import { Input } from "@/components/ui/Input";
import { Modal } from "@/components/ui/Modal";
import { cn } from "@/lib/cn";
import { Skeleton } from "@/components/ui/Skeleton";
import { EmptyState } from "@/components/ui/EmptyState";

type Phase = "LEAD" | "CLIENT";
type TriggerType = "STAGE_ENTERED" | "TIME_IN_STAGE" | "RECORD_CREATED" | "FIELD_THRESHOLD";
type ActionType = "CREATE_TASK" | "ADD_TAG" | "NOTIFY";
type AssignTo = "AGENT" | "MANAGER";
type NotifyTarget = "AGENT" | "MANAGER" | "ADMIN";

type Stage = { id: string; phase: Phase; name: string };

type Rule = {
  id: string;
  name: string;
  phase: Phase;
  enabled: boolean;
  triggerType: TriggerType;
  triggerConfig: Record<string, unknown>;
  actionType: ActionType;
  actionConfig: Record<string, unknown>;
  createdBy: { name: string } | null;
};

const TRIGGER_LABELS: Record<Phase, Record<TriggerType, string>> = {
  LEAD: {
    STAGE_ENTERED: "A lead enters a stage",
    TIME_IN_STAGE: "A lead sits in a stage for N+ days",
    RECORD_CREATED: "A new lead is created",
    FIELD_THRESHOLD: "Annual Premium threshold met",
  },
  CLIENT: {
    STAGE_ENTERED: "A policy enters a stage",
    TIME_IN_STAGE: "A policy sits in a stage for N+ days",
    RECORD_CREATED: "A new policy is submitted",
    FIELD_THRESHOLD: "Annual Premium threshold met",
  },
};

const ACTION_LABELS: Record<ActionType, string> = {
  CREATE_TASK: "Create a task",
  ADD_TAG: "Add a tag",
  NOTIFY: "Send a notification",
};

const TRIGGERS_BY_PHASE: Record<Phase, TriggerType[]> = {
  LEAD: ["STAGE_ENTERED", "TIME_IN_STAGE", "RECORD_CREATED"],
  CLIENT: ["STAGE_ENTERED", "TIME_IN_STAGE", "RECORD_CREATED", "FIELD_THRESHOLD"],
};

const ACTIONS_BY_PHASE: Record<Phase, ActionType[]> = {
  LEAD: ["CREATE_TASK", "ADD_TAG", "NOTIFY"],
  CLIENT: ["NOTIFY"],
};

const SELECT_CLASS =
  "w-full rounded-md border border-border bg-surface2 px-3 py-2 text-sm text-foreground";

function RuleForm({
  rule,
  stages,
  onClose,
  onSaved,
}: {
  rule: Rule | null;
  stages: Stage[];
  onClose: () => void;
  onSaved: () => void;
}) {
  const isEdit = rule !== null;
  const [name, setName] = useState(rule?.name ?? "");
  const [phase, setPhase] = useState<Phase>(rule?.phase ?? "LEAD");
  const [triggerType, setTriggerType] = useState<TriggerType>(rule?.triggerType ?? "RECORD_CREATED");
  const [actionType, setActionType] = useState<ActionType>(rule?.actionType ?? "NOTIFY");

  const [stageId, setStageId] = useState((rule?.triggerConfig.stageId as string) ?? "");
  const [days, setDays] = useState(String(rule?.triggerConfig.days ?? "7"));
  const [operator, setOperator] = useState((rule?.triggerConfig.operator as string) ?? "gte");
  const [value, setValue] = useState(String(rule?.triggerConfig.value ?? "5000"));

  const [title, setTitle] = useState((rule?.actionConfig.title as string) ?? "");
  const [assignTo, setAssignTo] = useState<AssignTo>((rule?.actionConfig.assignTo as AssignTo) ?? "AGENT");
  const [tag, setTag] = useState((rule?.actionConfig.tag as string) ?? "");
  const [target, setTarget] = useState<NotifyTarget>((rule?.actionConfig.target as NotifyTarget) ?? "AGENT");
  const [message, setMessage] = useState((rule?.actionConfig.message as string) ?? "");

  const [saving, setSaving] = useState(false);
  const [error, setError] = useState<string | null>(null);

  const stagesForPhase = useMemo(() => stages.filter((s) => s.phase === phase), [stages, phase]);

  function changePhase(next: Phase) {
    setPhase(next);
    if (!TRIGGERS_BY_PHASE[next].includes(triggerType)) setTriggerType("RECORD_CREATED");
    if (!ACTIONS_BY_PHASE[next].includes(actionType)) setActionType("NOTIFY");
    setStageId("");
  }

  async function save() {
    setError(null);
    if (!name.trim()) return setError("Give it a name.");
    if ((triggerType === "STAGE_ENTERED" || triggerType === "TIME_IN_STAGE") && !stageId) {
      return setError("Pick a stage.");
    }

    const triggerConfig =
      triggerType === "STAGE_ENTERED"
        ? { stageId }
        : triggerType === "TIME_IN_STAGE"
          ? { stageId, days: Number(days) }
          : triggerType === "FIELD_THRESHOLD"
            ? { field: "annualPremium", operator, value: Number(value) }
            : {};

    const actionConfig =
      actionType === "CREATE_TASK"
        ? { title: title.trim(), assignTo }
        : actionType === "ADD_TAG"
          ? { tag: tag.trim() }
          : { target, message: message.trim() };

    setSaving(true);
    try {
      const res = await fetch(
        isEdit ? `/api/admin/automation-rules/${rule.id}` : "/api/admin/automation-rules",
        {
          method: isEdit ? "PATCH" : "POST",
          headers: { "Content-Type": "application/json" },
          body: JSON.stringify({ name: name.trim(), phase, triggerType, triggerConfig, actionType, actionConfig }),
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
    <Modal open onClose={onClose} title={isEdit ? "Edit Automation" : "Add Automation"} maxWidthClassName="max-w-lg">
      <div className="space-y-4">
        <Input placeholder="Rule name" value={name} onChange={(e) => setName(e.target.value)} />

        <div>
          <p className="mb-1 text-xs font-semibold tracking-wide text-muted uppercase">Applies to</p>
          <select value={phase} onChange={(e) => changePhase(e.target.value as Phase)} className={SELECT_CLASS}>
            <option value="LEAD">Leads</option>
            <option value="CLIENT">Clients (Policies)</option>
          </select>
        </div>

        <div className="space-y-2 rounded-md border border-border p-3">
          <p className="text-xs font-semibold tracking-wide text-muted uppercase">When...</p>
          <select
            value={triggerType}
            onChange={(e) => setTriggerType(e.target.value as TriggerType)}
            className={SELECT_CLASS}
          >
            {TRIGGERS_BY_PHASE[phase].map((t) => (
              <option key={t} value={t}>
                {TRIGGER_LABELS[phase][t]}
              </option>
            ))}
          </select>

          {(triggerType === "STAGE_ENTERED" || triggerType === "TIME_IN_STAGE") && (
            <select value={stageId} onChange={(e) => setStageId(e.target.value)} className={SELECT_CLASS}>
              <option value="">Pick a stage...</option>
              {stagesForPhase.map((s) => (
                <option key={s.id} value={s.id}>
                  {s.name}
                </option>
              ))}
            </select>
          )}
          {triggerType === "TIME_IN_STAGE" && (
            <Input
              type="number"
              min={1}
              placeholder="Days"
              value={days}
              onChange={(e) => setDays(e.target.value)}
            />
          )}
          {triggerType === "FIELD_THRESHOLD" && (
            <div className="flex gap-2">
              <select
                value={operator}
                onChange={(e) => setOperator(e.target.value)}
                className={cn(SELECT_CLASS, "w-40")}
              >
                <option value="gte">Annual Premium at least</option>
                <option value="lte">Annual Premium at most</option>
              </select>
              <Input
                type="number"
                min={0}
                placeholder="Amount"
                value={value}
                onChange={(e) => setValue(e.target.value)}
              />
            </div>
          )}
        </div>

        <div className="space-y-2 rounded-md border border-border p-3">
          <p className="text-xs font-semibold tracking-wide text-muted uppercase">Then...</p>
          <select
            value={actionType}
            onChange={(e) => setActionType(e.target.value as ActionType)}
            className={SELECT_CLASS}
          >
            {ACTIONS_BY_PHASE[phase].map((a) => (
              <option key={a} value={a}>
                {ACTION_LABELS[a]}
              </option>
            ))}
          </select>

          {actionType === "CREATE_TASK" && (
            <>
              <Input placeholder="Task title" value={title} onChange={(e) => setTitle(e.target.value)} />
              <select value={assignTo} onChange={(e) => setAssignTo(e.target.value as AssignTo)} className={SELECT_CLASS}>
                <option value="AGENT">Assign to the owning agent</option>
                <option value="MANAGER">Assign to the agent&apos;s manager</option>
              </select>
            </>
          )}
          {actionType === "ADD_TAG" && (
            <Input placeholder="Tag" value={tag} onChange={(e) => setTag(e.target.value)} />
          )}
          {actionType === "NOTIFY" && (
            <>
              <select value={target} onChange={(e) => setTarget(e.target.value as NotifyTarget)} className={SELECT_CLASS}>
                <option value="AGENT">Notify the owning agent</option>
                <option value="MANAGER">Notify the agent&apos;s manager</option>
                <option value="ADMIN">Notify every admin</option>
              </select>
              <textarea
                placeholder="Message — use {name} for the lead/client's name"
                value={message}
                onChange={(e) => setMessage(e.target.value)}
                rows={3}
                className="w-full rounded-md border border-border bg-surface2 px-3 py-2 text-sm text-foreground"
              />
            </>
          )}
        </div>

        {error && <p className="text-sm text-red-light">{error}</p>}
        <Button onClick={save} disabled={saving} className="w-full">
          {saving ? "Saving..." : isEdit ? "Save Changes" : "Add Automation"}
        </Button>
      </div>
    </Modal>
  );
}

function stageName(stages: Stage[], id: string | undefined) {
  return stages.find((s) => s.id === id)?.name ?? "an unknown stage";
}

function summarizeTrigger(rule: Rule, stages: Stage[]) {
  const config = rule.triggerConfig;
  switch (rule.triggerType) {
    case "STAGE_ENTERED":
      return `Enters "${stageName(stages, config.stageId as string)}"`;
    case "TIME_IN_STAGE":
      return `Sits in "${stageName(stages, config.stageId as string)}" for ${config.days}+ days`;
    case "RECORD_CREATED":
      return rule.phase === "LEAD" ? "New lead created" : "New policy submitted";
    case "FIELD_THRESHOLD":
      return `Annual Premium ${config.operator === "gte" ? "at least" : "at most"} $${Number(config.value).toLocaleString()}`;
  }
}

function summarizeAction(rule: Rule) {
  const config = rule.actionConfig;
  switch (rule.actionType) {
    case "CREATE_TASK":
      return `Create task "${config.title}" for the ${config.assignTo === "MANAGER" ? "manager" : "agent"}`;
    case "ADD_TAG":
      return `Add tag "${config.tag}"`;
    case "NOTIFY":
      return `Notify ${config.target === "MANAGER" ? "the manager" : config.target === "ADMIN" ? "every admin" : "the agent"}: "${config.message}"`;
  }
}

function RuleRow({
  rule,
  stages,
  onEdit,
  onChanged,
}: {
  rule: Rule;
  stages: Stage[];
  onEdit: () => void;
  onChanged: () => void;
}) {
  const [busy, setBusy] = useState(false);

  async function toggleEnabled() {
    setBusy(true);
    try {
      await fetch(`/api/admin/automation-rules/${rule.id}`, {
        method: "PATCH",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ enabled: !rule.enabled }),
      });
      onChanged();
    } finally {
      setBusy(false);
    }
  }

  async function remove() {
    if (!confirm(`Delete the "${rule.name}" automation?`)) return;
    await fetch(`/api/admin/automation-rules/${rule.id}`, { method: "DELETE" });
    onChanged();
  }

  return (
    <Card className="flex items-start gap-3 py-3">
      <Zap className={cn("mt-0.5 h-4 w-4 shrink-0", rule.enabled ? "metal-copper-text" : "text-muted")} />
      <div className="min-w-0 flex-1">
        <p className="truncate text-sm font-semibold text-white">{rule.name}</p>
        <p className="text-xs text-muted">
          {summarizeTrigger(rule, stages)} <span className="text-foreground">→</span> {summarizeAction(rule)}
        </p>
      </div>
      <Button onClick={toggleEnabled} disabled={busy} variant="secondary" className="shrink-0 px-3 py-1 text-xs">
        {rule.enabled ? "Enabled" : "Disabled"}
      </Button>
      <button type="button" onClick={onEdit} aria-label="Edit" className="shrink-0 text-muted hover:text-foreground">
        <Pencil className="h-4 w-4" />
      </button>
      <button type="button" onClick={remove} aria-label="Delete" className="shrink-0 text-muted hover:text-red-light">
        <Trash2 className="h-4 w-4" />
      </button>
    </Card>
  );
}

function SeedSuggestedAutomationsButton({ onSeeded }: { onSeeded: () => void }) {
  const [running, setRunning] = useState(false);
  const [result, setResult] = useState<string | null>(null);

  async function run() {
    setRunning(true);
    setResult(null);
    try {
      const res = await fetch("/api/admin/automations/seed-suggested", { method: "POST" });
      const data = await res.json();
      if (!res.ok) {
        setResult(data.error ?? "Setup failed.");
        return;
      }
      setResult(
        `Done — ${data.created} automation(s) created` +
          (data.skipped.length > 0 ? `, ${data.skipped.length} already existed or were skipped.` : "."),
      );
      onSeeded();
    } catch {
      setResult("Setup failed.");
    } finally {
      setRunning(false);
    }
  }

  return (
    <div className="rounded-lg border-copper-dim-gradient bg-surface2 p-3">
      <p className="mb-2 text-sm text-muted">
        Set up the At-Risk/Chargeback alerts in one click — agent + manager notifications when a
        policy enters At Risk or Chargeback, plus a 48-hour nudge and 7-day manager escalation for a
        policy stuck in Submitted. Run this once; safe to re-run (never touches a rule you&apos;ve
        already created, edited, or disabled).
      </p>
      <Button onClick={run} variant="secondary" disabled={running}>
        {running ? "Setting up..." : "Set Up At-Risk/Chargeback Alerts"}
      </Button>
      {result && <p className="mt-2 text-sm text-muted">{result}</p>}
    </div>
  );
}

export function AutomationsPanel() {
  const [rules, setRules] = useState<Rule[]>([]);
  const [stages, setStages] = useState<Stage[]>([]);
  const [loading, setLoading] = useState(true);
  const [editing, setEditing] = useState<Rule | "new" | null>(null);

  function load() {
    Promise.all([
      fetch("/api/admin/automation-rules").then((res) => res.json()),
      fetch("/api/admin/pipeline/stages").then((res) => res.json()),
    ])
      .then(([rulesData, stagesData]) => {
        setRules(rulesData.rules ?? []);
        setStages(stagesData.stages ?? []);
      })
      .finally(() => setLoading(false));
  }

  useEffect(() => {
    load();
  }, []);

  return (
    <div className="space-y-4">
      <p className="text-sm text-muted">
        Set up trigger → action rules that run automatically — no code change needed for a new one.
        The 3 built-in automations (stale-stage follow-up, big-deal manager alert, auto-tag
        unresponsive leads) keep running exactly as before, separate from anything set up here.
      </p>

      <SeedSuggestedAutomationsButton onSeeded={load} />

      <Button onClick={() => setEditing("new")} variant="secondary">
        <Plus className="size-4" />
        Add Automation
      </Button>

      {loading ? (
        <Skeleton rows={4} />
      ) : rules.length === 0 ? (
        <EmptyState icon={Zap} message="No automations yet." />
      ) : (
        <div className="space-y-2">
          {rules.map((rule) => (
            <RuleRow key={rule.id} rule={rule} stages={stages} onEdit={() => setEditing(rule)} onChanged={load} />
          ))}
        </div>
      )}

      {editing && (
        <RuleForm
          rule={editing === "new" ? null : editing}
          stages={stages}
          onClose={() => setEditing(null)}
          onSaved={load}
        />
      )}
    </div>
  );
}
