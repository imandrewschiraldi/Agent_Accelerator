"use client";

import { useEffect, useState } from "react";
import { Skeleton } from "@/components/ui/Skeleton";

type Settings = {
  aiAutoReplyEnabled: boolean;
  aiSystemPrompt: string | null;
  aiQualifyingRules: string | null;
  appointmentConfirmationTemplate: string | null;
  appointmentReminderTemplate: string | null;
  appointmentReminderLeadHours: number;
};

function defaultSettings(): Settings {
  return {
    aiAutoReplyEnabled: false,
    aiSystemPrompt: "",
    aiQualifyingRules: "",
    appointmentConfirmationTemplate: "",
    appointmentReminderTemplate: "",
    appointmentReminderLeadHours: 24,
  };
}

function TextareaField({
  label,
  rows,
  value,
  onChange,
}: {
  label: React.ReactNode;
  rows: number;
  value: string;
  onChange: (value: string) => void;
}) {
  return (
    <label style={{ display: "block", fontSize: 12.5, color: "var(--sm-text-dim)" }}>
      {label}
      <textarea
        rows={rows}
        value={value}
        onChange={(e) => onChange(e.target.value)}
        style={{
          width: "100%",
          marginTop: 6,
          background: "var(--sm-surface-hi)",
          border: "1px solid var(--sm-border)",
          borderRadius: 10,
          padding: "8px 11px",
          color: "var(--sm-text)",
          fontFamily: "var(--sm-font-body)",
          fontSize: 13,
          resize: "vertical",
        }}
      />
    </label>
  );
}

export function OutboundAiAgentSettings() {
  const [settings, setSettings] = useState<Settings | null>(null);
  const [saving, setSaving] = useState(false);
  const [savedAt, setSavedAt] = useState<number | null>(null);

  useEffect(() => {
    fetch("/api/agent/outbound/settings")
      .then((res) => (res.ok ? res.json() : null))
      .then((json) => json && setSettings(json.settings ?? defaultSettings()));
  }, []);

  async function save() {
    if (!settings) return;
    setSaving(true);
    try {
      await fetch("/api/agent/outbound/settings", {
        method: "PATCH",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify(settings),
      });
      setSavedAt(Date.now());
    } finally {
      setSaving(false);
    }
  }

  if (!settings) return <Skeleton rows={3} suite />;

  return (
    <div style={{ maxWidth: 640, display: "flex", flexDirection: "column", gap: 18 }}>
      <div className="card">
        <div className="card-head">
          <h2 className="h2">AI Replies</h2>
          <label style={{ display: "flex", alignItems: "center", gap: 8, fontSize: 13 }}>
            <input
              type="checkbox"
              checked={settings.aiAutoReplyEnabled}
              onChange={(e) => setSettings({ ...settings, aiAutoReplyEnabled: e.target.checked })}
            />
            Let the AI reply and book appointments automatically
          </label>
        </div>

        <div style={{ display: "flex", flexDirection: "column", gap: 16 }}>
          <TextareaField
            label="Agent instructions (tone, what to emphasize, anything the AI should know)"
            rows={4}
            value={settings.aiSystemPrompt ?? ""}
            onChange={(v) => setSettings({ ...settings, aiSystemPrompt: v })}
          />
          <TextareaField
            label="Qualifying rules (who to flag for a human instead of booking)"
            rows={3}
            value={settings.aiQualifyingRules ?? ""}
            onChange={(v) => setSettings({ ...settings, aiQualifyingRules: v })}
          />
        </div>
      </div>

      <div className="card">
        <div className="card-head">
          <h2 className="h2">Appointment Messages</h2>
        </div>
        <div style={{ display: "flex", flexDirection: "column", gap: 16 }}>
          <TextareaField
            label={
              <>
                Confirmation (sent the moment the AI books the call) — {"{{firstName}}"}, {"{{agentName}}"}
              </>
            }
            rows={2}
            value={settings.appointmentConfirmationTemplate ?? ""}
            onChange={(v) => setSettings({ ...settings, appointmentConfirmationTemplate: v })}
          />
          <TextareaField
            label="Reminder"
            rows={2}
            value={settings.appointmentReminderTemplate ?? ""}
            onChange={(v) => setSettings({ ...settings, appointmentReminderTemplate: v })}
          />
          <label style={{ display: "block", fontSize: 12.5, color: "var(--sm-text-dim)" }}>
            Send the reminder this many hours before the appointment
            <input
              type="number"
              min={1}
              className="field-sm"
              style={{ display: "block", marginTop: 6, maxWidth: 120 }}
              value={settings.appointmentReminderLeadHours}
              onChange={(e) =>
                setSettings({ ...settings, appointmentReminderLeadHours: Number(e.target.value) || 24 })
              }
            />
          </label>
        </div>
      </div>

      <div style={{ display: "flex", alignItems: "center", gap: 12 }}>
        <button type="button" className="btn btn-primary" onClick={save} disabled={saving}>
          {saving ? "Saving…" : "Save"}
        </button>
        {savedAt && <span style={{ fontSize: 12, color: "var(--sm-text-dim)" }}>Saved.</span>}
      </div>
    </div>
  );
}
