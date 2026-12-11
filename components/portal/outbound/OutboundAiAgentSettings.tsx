"use client";

import { useEffect, useState } from "react";
import { Card, CardHeader, CardTitle } from "@/components/ui/Card";
import { Button } from "@/components/ui/Button";
import { Input } from "@/components/ui/Input";

const TEXTAREA_CLASS =
  "w-full rounded-lg border border-copper-focus-gradient bg-surface px-3 py-2 text-sm text-foreground placeholder:text-muted focus:outline-none";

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

  if (!settings) return <p className="text-sm text-muted">Loading…</p>;

  return (
    <div className="max-w-2xl space-y-5">
      <Card>
        <CardHeader>
          <CardTitle>AI Replies</CardTitle>
          <label className="flex items-center gap-2 text-sm text-foreground">
            <input
              type="checkbox"
              checked={settings.aiAutoReplyEnabled}
              onChange={(e) => setSettings({ ...settings, aiAutoReplyEnabled: e.target.checked })}
            />
            Let the AI reply and book appointments automatically
          </label>
        </CardHeader>

        <div className="space-y-4">
          <label className="block text-xs text-muted">
            Agent instructions (tone, what to emphasize, anything the AI should know)
            <textarea
              rows={4}
              className={`${TEXTAREA_CLASS} mt-1`}
              value={settings.aiSystemPrompt ?? ""}
              onChange={(e) => setSettings({ ...settings, aiSystemPrompt: e.target.value })}
            />
          </label>
          <label className="block text-xs text-muted">
            Qualifying rules (who to flag for a human instead of booking)
            <textarea
              rows={3}
              className={`${TEXTAREA_CLASS} mt-1`}
              value={settings.aiQualifyingRules ?? ""}
              onChange={(e) => setSettings({ ...settings, aiQualifyingRules: e.target.value })}
            />
          </label>
        </div>
      </Card>

      <Card>
        <CardHeader>
          <CardTitle>Appointment Messages</CardTitle>
        </CardHeader>
        <div className="space-y-4">
          <label className="block text-xs text-muted">
            Confirmation (sent the moment the AI books the call) — {"{{firstName}}"}, {"{{agentName}}"}
            <textarea
              rows={2}
              className={`${TEXTAREA_CLASS} mt-1`}
              value={settings.appointmentConfirmationTemplate ?? ""}
              onChange={(e) => setSettings({ ...settings, appointmentConfirmationTemplate: e.target.value })}
            />
          </label>
          <label className="block text-xs text-muted">
            Reminder
            <textarea
              rows={2}
              className={`${TEXTAREA_CLASS} mt-1`}
              value={settings.appointmentReminderTemplate ?? ""}
              onChange={(e) => setSettings({ ...settings, appointmentReminderTemplate: e.target.value })}
            />
          </label>
          <label className="block text-xs text-muted">
            Send the reminder this many hours before the appointment
            <Input
              type="number"
              min={1}
              className="mt-1 max-w-[120px]"
              value={settings.appointmentReminderLeadHours}
              onChange={(e) =>
                setSettings({ ...settings, appointmentReminderLeadHours: Number(e.target.value) || 24 })
              }
            />
          </label>
        </div>
      </Card>

      <div className="flex items-center gap-3">
        <Button onClick={save} disabled={saving}>
          {saving ? "Saving…" : "Save"}
        </Button>
        {savedAt && <span className="text-xs text-muted">Saved.</span>}
      </div>
    </div>
  );
}
