"use client";

import { useEffect, useState } from "react";
import { useSession } from "next-auth/react";
import { Card, CardHeader, CardTitle } from "@/components/ui/Card";
import { Button } from "@/components/ui/Button";
import { Input, Select } from "@/components/ui/Input";
import { MAPPABLE_FIELDS, type MappableField } from "@/lib/outbound/contactIngest";

const TEXTAREA_CLASS =
  "w-full rounded-lg border border-copper-focus-gradient bg-surface px-3 py-2 text-sm text-foreground placeholder:text-muted focus:outline-none";

type Settings = {
  sendblueNumber: string | null;
  dailySendCap: number;
  sendIntervalMinSec: number;
  sendIntervalMaxSec: number;
  sheetId: string | null;
  sheetTab: string | null;
  columnMap: Record<string, string>;
};

function defaultSettings(): Settings {
  return {
    sendblueNumber: null,
    dailySendCap: 150,
    sendIntervalMinSec: 30,
    sendIntervalMaxSec: 60,
    sheetId: null,
    sheetTab: null,
    columnMap: {},
  };
}

function SendblueSection() {
  const [number, setNumber] = useState("");
  const [apiKey, setApiKey] = useState("");
  const [apiSecret, setApiSecret] = useState("");
  const [configured, setConfigured] = useState(false);
  const [saving, setSaving] = useState(false);

  useEffect(() => {
    fetch("/api/agent/outbound/settings")
      .then((res) => (res.ok ? res.json() : null))
      .then((json) => {
        if (!json) return;
        setNumber(json.settings?.sendblueNumber ?? "");
        setConfigured(Boolean(json.sendblueConfigured));
      });
  }, []);

  async function save() {
    setSaving(true);
    try {
      await fetch("/api/agent/outbound/settings", {
        method: "PATCH",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ sendblueNumber: number }),
      });
      if (apiKey) await postSecret("sendblue_api_key", apiKey);
      if (apiSecret) await postSecret("sendblue_api_secret", apiSecret);
      if (apiKey || apiSecret) setConfigured(true);
      setApiKey("");
      setApiSecret("");
    } finally {
      setSaving(false);
    }
  }

  return (
    <Card>
      <CardHeader>
        <CardTitle>Sendblue</CardTitle>
        {configured && <span className="text-xs font-bold text-green">Configured ✓</span>}
      </CardHeader>
      <div className="space-y-3">
        <label className="block text-xs text-muted">
          Your Sendblue number (E.164, e.g. +15551234567)
          <Input className="mt-1" value={number} onChange={(e) => setNumber(e.target.value)} />
        </label>
        <label className="block text-xs text-muted">
          API Key
          <Input
            className="mt-1"
            type="password"
            placeholder={configured ? "••••••••" : ""}
            value={apiKey}
            onChange={(e) => setApiKey(e.target.value)}
          />
        </label>
        <label className="block text-xs text-muted">
          API Secret
          <Input
            className="mt-1"
            type="password"
            placeholder={configured ? "••••••••" : ""}
            value={apiSecret}
            onChange={(e) => setApiSecret(e.target.value)}
          />
        </label>
        <Button onClick={save} disabled={saving}>
          {saving ? "Saving…" : "Save"}
        </Button>
      </div>
    </Card>
  );
}

async function postSecret(key: string, value: string) {
  await fetch("/api/agent/outbound/secrets", {
    method: "POST",
    headers: { "Content-Type": "application/json" },
    body: JSON.stringify({ key, value }),
  });
}

function WebhookUrlSection() {
  const [url, setUrl] = useState("");
  const [copied, setCopied] = useState(false);

  useEffect(() => {
    fetch("/api/agent/outbound/webhook-url")
      .then((res) => (res.ok ? res.json() : null))
      .then((json) => json && setUrl(json.url));
  }, []);

  return (
    <Card>
      <CardHeader>
        <CardTitle>Inbound Webhook</CardTitle>
      </CardHeader>
      <p className="mb-3 text-sm text-muted">
        Paste this URL into Sendblue&apos;s webhook settings so replies and delivery updates reach this app.
      </p>
      <div className="flex gap-2">
        <Input readOnly value={url} className="font-mono text-xs" />
        <Button
          variant="secondary"
          onClick={() => {
            navigator.clipboard.writeText(url);
            setCopied(true);
            setTimeout(() => setCopied(false), 1500);
          }}
        >
          {copied ? "Copied" : "Copy"}
        </Button>
      </div>
    </Card>
  );
}

function SendingLimitsSection({ settings, onSave }: { settings: Settings; onSave: (s: Partial<Settings>) => void }) {
  const [cap, setCap] = useState(settings.dailySendCap);
  const [minSec, setMinSec] = useState(settings.sendIntervalMinSec);
  const [maxSec, setMaxSec] = useState(settings.sendIntervalMaxSec);

  return (
    <Card>
      <CardHeader>
        <CardTitle>Sending Limits</CardTitle>
      </CardHeader>
      <div className="grid grid-cols-3 gap-3">
        <label className="block text-xs text-muted">
          Daily send cap
          <Input className="mt-1" type="number" value={cap} onChange={(e) => setCap(Number(e.target.value))} />
        </label>
        <label className="block text-xs text-muted">
          Min seconds between sends
          <Input className="mt-1" type="number" value={minSec} onChange={(e) => setMinSec(Number(e.target.value))} />
        </label>
        <label className="block text-xs text-muted">
          Max seconds between sends
          <Input className="mt-1" type="number" value={maxSec} onChange={(e) => setMaxSec(Number(e.target.value))} />
        </label>
      </div>
      <Button
        className="mt-3"
        onClick={() => onSave({ dailySendCap: cap, sendIntervalMinSec: minSec, sendIntervalMaxSec: maxSec })}
      >
        Save
      </Button>
    </Card>
  );
}

function GoogleSheetSection({ settings, onSave }: { settings: Settings; onSave: (s: Partial<Settings>) => void }) {
  const [sheetId, setSheetId] = useState(settings.sheetId ?? "");
  const [sheetTab, setSheetTab] = useState(settings.sheetTab ?? "");
  const [headers, setHeaders] = useState<string[] | null>(null);
  const [columnMap, setColumnMap] = useState<Record<string, string>>(settings.columnMap ?? {});
  const [error, setError] = useState<string | null>(null);
  const [busy, setBusy] = useState(false);
  const [syncMessage, setSyncMessage] = useState<string | null>(null);

  async function preview() {
    setBusy(true);
    setError(null);
    try {
      const res = await fetch("/api/agent/outbound/sheet-preview", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ sheetId, sheetTab }),
      });
      const json = await res.json();
      if (!res.ok) {
        setError(json.error ?? "Could not read that sheet.");
        return;
      }
      setHeaders(json.headers);
      setColumnMap(json.guessedColumnMap);
    } finally {
      setBusy(false);
    }
  }

  async function saveAndSync() {
    setBusy(true);
    try {
      onSave({ sheetId, sheetTab, columnMap });
      await fetch("/api/agent/outbound/settings", {
        method: "PATCH",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ sheetId, sheetTab, columnMap }),
      });
      const res = await fetch("/api/agent/outbound/sheet-sync", { method: "POST" });
      const json = await res.json();
      setSyncMessage(json.syncRun?.error ?? `Synced — ${json.syncRun?.rowsNew ?? 0} new contact(s).`);
    } finally {
      setBusy(false);
    }
  }

  return (
    <Card>
      <CardHeader>
        <CardTitle>Google Sheet (Live)</CardTitle>
      </CardHeader>
      <div className="space-y-3">
        <div className="grid grid-cols-2 gap-3">
          <label className="block text-xs text-muted">
            Sheet ID
            <Input className="mt-1" value={sheetId} onChange={(e) => setSheetId(e.target.value)} />
          </label>
          <label className="block text-xs text-muted">
            Tab name
            <Input className="mt-1" value={sheetTab} onChange={(e) => setSheetTab(e.target.value)} />
          </label>
        </div>
        <Button variant="secondary" onClick={preview} disabled={busy || !sheetId || !sheetTab}>
          Preview Columns
        </Button>
        {error && <p className="text-sm text-red-light">{error}</p>}

        {headers && (
          <div className="rounded-lg border border-border p-3">
            <p className="mb-2 text-xs font-bold tracking-[0.06em] text-muted uppercase">Map each column</p>
            <div className="grid grid-cols-2 gap-2">
              {headers.map((h) => (
                <label key={h} className="flex items-center justify-between gap-2 text-xs text-muted">
                  <span className="truncate">{h}</span>
                  <Select
                    className="w-40 py-1"
                    value={columnMap[h] ?? ""}
                    onChange={(e) => setColumnMap({ ...columnMap, [h]: e.target.value })}
                  >
                    <option value="">Ignore</option>
                    {MAPPABLE_FIELDS.map((f: MappableField) => (
                      <option key={f} value={f}>
                        {f}
                      </option>
                    ))}
                  </Select>
                </label>
              ))}
            </div>
          </div>
        )}

        <div className="flex items-center gap-3">
          <Button onClick={saveAndSync} disabled={busy}>
            Save &amp; Sync Now
          </Button>
          {syncMessage && <span className="text-xs text-muted">{syncMessage}</span>}
        </div>
      </div>
    </Card>
  );
}

function GoogleServiceAccountSection() {
  const [json, setJson] = useState("");
  const [saving, setSaving] = useState(false);
  const [saved, setSaved] = useState(false);

  async function save() {
    setSaving(true);
    try {
      await postSecret("google_service_account", json);
      setSaved(true);
      setJson("");
    } finally {
      setSaving(false);
    }
  }

  return (
    <Card>
      <CardHeader>
        <CardTitle>Google Service Account (Admin)</CardTitle>
        {saved && <span className="text-xs font-bold text-green">Saved ✓</span>}
      </CardHeader>
      <p className="mb-2 text-sm text-muted">
        Shared across every agent&apos;s Google Sheet — paste the service account&apos;s JSON key here once.
      </p>
      <textarea
        rows={4}
        className={TEXTAREA_CLASS}
        placeholder='{"client_email": "...", "private_key": "..."}'
        value={json}
        onChange={(e) => setJson(e.target.value)}
      />
      <Button className="mt-3" onClick={save} disabled={saving || !json.trim()}>
        Save
      </Button>
    </Card>
  );
}

type Lead = { id: string; firstName: string; lastName: string; phone: string };

function ImportSection() {
  const [listName, setListName] = useState("");
  const [csvText, setCsvText] = useState<string | null>(null);
  const [csvHeaders, setCsvHeaders] = useState<string[]>([]);
  const [csvColumnMap, setCsvColumnMap] = useState<Record<string, string>>({});
  const [csvResult, setCsvResult] = useState<string | null>(null);

  const [leadQuery, setLeadQuery] = useState("");
  const [leads, setLeads] = useState<Lead[]>([]);
  const [selectedLeadIds, setSelectedLeadIds] = useState<Set<string>>(new Set());
  const [leadListName, setLeadListName] = useState("");
  const [leadResult, setLeadResult] = useState<string | null>(null);

  function onCsvFile(e: React.ChangeEvent<HTMLInputElement>) {
    const file = e.target.files?.[0];
    if (!file) return;
    const reader = new FileReader();
    reader.onload = () => {
      const text = String(reader.result ?? "");
      setCsvText(text);
      const firstLine = text.split(/\r?\n/)[0] ?? "";
      const headers = firstLine.split(",").map((h) => h.trim().replace(/^"|"$/g, ""));
      setCsvHeaders(headers);
      setCsvColumnMap({});
    };
    reader.readAsText(file);
  }

  async function createCsvList() {
    if (!csvText || !listName.trim()) return;
    const res = await fetch("/api/agent/outbound/lists", {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({ name: listName.trim(), csvText, columnMap: csvColumnMap }),
    });
    const json = await res.json();
    setCsvResult(res.ok ? `Created "${json.list.name}" — ${json.created} contact(s), ${json.skipped} skipped.` : json.error);
  }

  async function searchLeads() {
    const res = await fetch(`/api/agent/leads?q=${encodeURIComponent(leadQuery)}&limit=20`);
    const json = await res.json().catch(() => null);
    if (json?.leads) setLeads(json.leads);
  }

  async function createLeadList() {
    if (selectedLeadIds.size === 0 || !leadListName.trim()) return;
    const res = await fetch("/api/agent/outbound/lists/from-leads", {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({ name: leadListName.trim(), leadIds: Array.from(selectedLeadIds) }),
    });
    const json = await res.json();
    setLeadResult(res.ok ? `Created "${json.list.name}" — ${json.created} contact(s), ${json.skipped} skipped.` : json.error);
    setSelectedLeadIds(new Set());
  }

  return (
    <div className="grid gap-5 md:grid-cols-2">
      <Card>
        <CardHeader>
          <CardTitle>Upload a CSV</CardTitle>
        </CardHeader>
        <div className="space-y-3">
          <Input placeholder="List name" value={listName} onChange={(e) => setListName(e.target.value)} />
          <input type="file" accept=".csv" onChange={onCsvFile} className="text-sm text-muted" />
          {csvHeaders.length > 0 && (
            <div className="rounded-lg border border-border p-3">
              <p className="mb-2 text-xs font-bold tracking-[0.06em] text-muted uppercase">Map each column</p>
              <div className="space-y-1.5">
                {csvHeaders.map((h) => (
                  <label key={h} className="flex items-center justify-between gap-2 text-xs text-muted">
                    <span className="truncate">{h}</span>
                    <Select
                      className="w-40 py-1"
                      value={csvColumnMap[h] ?? ""}
                      onChange={(e) => setCsvColumnMap({ ...csvColumnMap, [h]: e.target.value })}
                    >
                      <option value="">Ignore</option>
                      {MAPPABLE_FIELDS.map((f: MappableField) => (
                        <option key={f} value={f}>
                          {f}
                        </option>
                      ))}
                    </Select>
                  </label>
                ))}
              </div>
            </div>
          )}
          <Button onClick={createCsvList} disabled={!csvText || !listName.trim()}>
            Create List
          </Button>
          {csvResult && <p className="text-xs text-muted">{csvResult}</p>}
        </div>
      </Card>

      <Card>
        <CardHeader>
          <CardTitle>Import Existing CRM Leads</CardTitle>
        </CardHeader>
        <div className="space-y-3">
          <div className="flex gap-2">
            <Input
              placeholder="Search leads by name or phone…"
              value={leadQuery}
              onChange={(e) => setLeadQuery(e.target.value)}
            />
            <Button variant="secondary" onClick={searchLeads}>
              Search
            </Button>
          </div>
          {leads.length > 0 && (
            <ul className="max-h-48 space-y-1 overflow-y-auto rounded-lg border border-border p-2">
              {leads.map((l) => (
                <li key={l.id}>
                  <label className="flex items-center gap-2 text-sm text-foreground">
                    <input
                      type="checkbox"
                      checked={selectedLeadIds.has(l.id)}
                      onChange={(e) => {
                        const next = new Set(selectedLeadIds);
                        if (e.target.checked) next.add(l.id);
                        else next.delete(l.id);
                        setSelectedLeadIds(next);
                      }}
                    />
                    {l.firstName} {l.lastName} — {l.phone}
                  </label>
                </li>
              ))}
            </ul>
          )}
          <Input placeholder="List name" value={leadListName} onChange={(e) => setLeadListName(e.target.value)} />
          <Button onClick={createLeadList} disabled={selectedLeadIds.size === 0 || !leadListName.trim()}>
            Add {selectedLeadIds.size || ""} to List
          </Button>
          {leadResult && <p className="text-xs text-muted">{leadResult}</p>}
        </div>
      </Card>
    </div>
  );
}

export function OutboundManage() {
  const { data: session } = useSession();
  const [settings, setSettings] = useState<Settings | null>(null);

  useEffect(() => {
    fetch("/api/agent/outbound/settings")
      .then((res) => (res.ok ? res.json() : null))
      .then((json) => json && setSettings(json.settings ?? defaultSettings()));
  }, []);

  async function saveSettings(patch: Partial<Settings>) {
    setSettings((prev) => (prev ? { ...prev, ...patch } : prev));
    await fetch("/api/agent/outbound/settings", {
      method: "PATCH",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify(patch),
    });
  }

  if (!settings) return <p className="text-sm text-muted">Loading…</p>;

  return (
    <div className="max-w-3xl space-y-5">
      <SendblueSection />
      <WebhookUrlSection />
      <GoogleSheetSection settings={settings} onSave={saveSettings} />
      {session?.user?.role === "ADMIN" && <GoogleServiceAccountSection />}
      <SendingLimitsSection settings={settings} onSave={saveSettings} />
      <ImportSection />
    </div>
  );
}
