"use client";

import { useEffect, useState } from "react";
import { useSession } from "next-auth/react";
import { MAPPABLE_FIELDS, type MappableField } from "@/lib/outbound/contactIngest";
import { Skeleton } from "@/components/ui/Skeleton";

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

function Field({
  label,
  children,
}: {
  label: React.ReactNode;
  children: React.ReactNode;
}) {
  return (
    <label style={{ display: "block", fontSize: 12.5, color: "var(--sm-text-dim)" }}>
      {label}
      <div style={{ marginTop: 6 }}>{children}</div>
    </label>
  );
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
    <div className="card">
      <div className="card-head">
        <h2 className="h2">Sendblue</h2>
        {configured && (
          <span className="pill" style={{ color: "#8ef0c8", borderColor: "rgba(52,211,153,0.4)" }}>
            Configured
          </span>
        )}
      </div>
      <div style={{ display: "flex", flexDirection: "column", gap: 12 }}>
        <Field label="Your Sendblue number (E.164, e.g. +15551234567)">
          <input className="field-sm" style={{ width: "100%" }} value={number} onChange={(e) => setNumber(e.target.value)} />
        </Field>
        <Field label="API Key">
          <input
            className="field-sm"
            style={{ width: "100%" }}
            type="password"
            placeholder={configured ? "••••••••" : ""}
            value={apiKey}
            onChange={(e) => setApiKey(e.target.value)}
          />
        </Field>
        <Field label="API Secret">
          <input
            className="field-sm"
            style={{ width: "100%" }}
            type="password"
            placeholder={configured ? "••••••••" : ""}
            value={apiSecret}
            onChange={(e) => setApiSecret(e.target.value)}
          />
        </Field>
        <button type="button" className="btn btn-primary" style={{ alignSelf: "flex-start" }} onClick={save} disabled={saving}>
          {saving ? "Saving…" : "Save"}
        </button>
      </div>
    </div>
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
    <div className="card">
      <div className="card-head">
        <h2 className="h2">Inbound Webhook</h2>
      </div>
      <p style={{ marginBottom: 12, fontSize: 13, color: "var(--sm-text-dim)" }}>
        Paste this URL into Sendblue&apos;s webhook settings so replies and delivery updates reach this app.
      </p>
      <div style={{ display: "flex", gap: 8 }}>
        <input readOnly value={url} className="field-sm" style={{ flex: 1, fontFamily: "monospace", fontSize: 12 }} />
        <button
          type="button"
          className="btn btn-outline btn-sm"
          onClick={() => {
            navigator.clipboard.writeText(url);
            setCopied(true);
            setTimeout(() => setCopied(false), 1500);
          }}
        >
          {copied ? "Copied" : "Copy"}
        </button>
      </div>
    </div>
  );
}

function SendingLimitsSection({ settings, onSave }: { settings: Settings; onSave: (s: Partial<Settings>) => void }) {
  const [cap, setCap] = useState(settings.dailySendCap);
  const [minSec, setMinSec] = useState(settings.sendIntervalMinSec);
  const [maxSec, setMaxSec] = useState(settings.sendIntervalMaxSec);

  return (
    <div className="card">
      <div className="card-head">
        <h2 className="h2">Sending Limits</h2>
      </div>
      <div className="grid-3" style={{ marginBottom: 14 }}>
        <Field label="Daily send cap">
          <input className="field-sm" style={{ width: "100%" }} type="number" value={cap} onChange={(e) => setCap(Number(e.target.value))} />
        </Field>
        <Field label="Min seconds between sends">
          <input className="field-sm" style={{ width: "100%" }} type="number" value={minSec} onChange={(e) => setMinSec(Number(e.target.value))} />
        </Field>
        <Field label="Max seconds between sends">
          <input className="field-sm" style={{ width: "100%" }} type="number" value={maxSec} onChange={(e) => setMaxSec(Number(e.target.value))} />
        </Field>
      </div>
      <button
        type="button"
        className="btn btn-primary"
        onClick={() => onSave({ dailySendCap: cap, sendIntervalMinSec: minSec, sendIntervalMaxSec: maxSec })}
      >
        Save
      </button>
    </div>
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
    <div className="card">
      <div className="card-head">
        <h2 className="h2">Google Sheet (Live)</h2>
      </div>
      <div style={{ display: "flex", flexDirection: "column", gap: 14 }}>
        <div className="grid-2">
          <Field label="Sheet ID">
            <input className="field-sm" style={{ width: "100%" }} value={sheetId} onChange={(e) => setSheetId(e.target.value)} />
          </Field>
          <Field label="Tab name">
            <input className="field-sm" style={{ width: "100%" }} value={sheetTab} onChange={(e) => setSheetTab(e.target.value)} />
          </Field>
        </div>
        <button type="button" className="btn btn-outline btn-sm" style={{ alignSelf: "flex-start" }} onClick={preview} disabled={busy || !sheetId || !sheetTab}>
          Preview Columns
        </button>
        {error && <p style={{ fontSize: 13, color: "var(--sm-red)" }}>{error}</p>}

        {headers && (
          <div style={{ border: "1px solid var(--sm-border)", borderRadius: 12, padding: 14 }}>
            <p style={{ marginBottom: 10, fontSize: 11, fontWeight: 700, letterSpacing: "0.08em", color: "var(--sm-text-faint)", textTransform: "uppercase" }}>
              Map each column
            </p>
            <div className="grid-2" style={{ gap: 8 }}>
              {headers.map((h) => (
                <label key={h} style={{ display: "flex", alignItems: "center", justifyContent: "space-between", gap: 8, fontSize: 12, color: "var(--sm-text-dim)" }}>
                  <span style={{ overflow: "hidden", textOverflow: "ellipsis", whiteSpace: "nowrap" }}>{h}</span>
                  <select
                    className="field-sm"
                    style={{ width: 160, height: 30 }}
                    value={columnMap[h] ?? ""}
                    onChange={(e) => setColumnMap({ ...columnMap, [h]: e.target.value })}
                  >
                    <option value="">Ignore</option>
                    {MAPPABLE_FIELDS.map((f: MappableField) => (
                      <option key={f} value={f}>
                        {f}
                      </option>
                    ))}
                  </select>
                </label>
              ))}
            </div>
          </div>
        )}

        <div style={{ display: "flex", alignItems: "center", gap: 12 }}>
          <button type="button" className="btn btn-primary" onClick={saveAndSync} disabled={busy}>
            Save &amp; Sync Now
          </button>
          {syncMessage && <span style={{ fontSize: 12, color: "var(--sm-text-dim)" }}>{syncMessage}</span>}
        </div>
      </div>
    </div>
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
    <div className="card">
      <div className="card-head">
        <h2 className="h2">Google Service Account (Admin)</h2>
        {saved && (
          <span className="pill" style={{ color: "#8ef0c8", borderColor: "rgba(52,211,153,0.4)" }}>
            Saved
          </span>
        )}
      </div>
      <p style={{ marginBottom: 10, fontSize: 13, color: "var(--sm-text-dim)" }}>
        Shared across every agent&apos;s Google Sheet — paste the service account&apos;s JSON key here once.
      </p>
      <textarea
        rows={4}
        placeholder='{"client_email": "...", "private_key": "..."}'
        value={json}
        onChange={(e) => setJson(e.target.value)}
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
      />
      <button type="button" className="btn btn-primary" style={{ marginTop: 10 }} onClick={save} disabled={saving || !json.trim()}>
        Save
      </button>
    </div>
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
    <div className="grid-2">
      <div className="card">
        <div className="card-head">
          <h2 className="h2">Upload a CSV</h2>
        </div>
        <div style={{ display: "flex", flexDirection: "column", gap: 12 }}>
          <input className="field-sm" style={{ width: "100%" }} placeholder="List name" value={listName} onChange={(e) => setListName(e.target.value)} />
          <input type="file" accept=".csv" onChange={onCsvFile} style={{ fontSize: 13, color: "var(--sm-text-dim)" }} />
          {csvHeaders.length > 0 && (
            <div style={{ border: "1px solid var(--sm-border)", borderRadius: 12, padding: 14 }}>
              <p style={{ marginBottom: 10, fontSize: 11, fontWeight: 700, letterSpacing: "0.08em", color: "var(--sm-text-faint)", textTransform: "uppercase" }}>
                Map each column
              </p>
              <div style={{ display: "flex", flexDirection: "column", gap: 8 }}>
                {csvHeaders.map((h) => (
                  <label key={h} style={{ display: "flex", alignItems: "center", justifyContent: "space-between", gap: 8, fontSize: 12, color: "var(--sm-text-dim)" }}>
                    <span style={{ overflow: "hidden", textOverflow: "ellipsis", whiteSpace: "nowrap" }}>{h}</span>
                    <select
                      className="field-sm"
                      style={{ width: 160, height: 30 }}
                      value={csvColumnMap[h] ?? ""}
                      onChange={(e) => setCsvColumnMap({ ...csvColumnMap, [h]: e.target.value })}
                    >
                      <option value="">Ignore</option>
                      {MAPPABLE_FIELDS.map((f: MappableField) => (
                        <option key={f} value={f}>
                          {f}
                        </option>
                      ))}
                    </select>
                  </label>
                ))}
              </div>
            </div>
          )}
          <button type="button" className="btn btn-primary" style={{ alignSelf: "flex-start" }} onClick={createCsvList} disabled={!csvText || !listName.trim()}>
            Create List
          </button>
          {csvResult && <p style={{ fontSize: 12, color: "var(--sm-text-dim)" }}>{csvResult}</p>}
        </div>
      </div>

      <div className="card">
        <div className="card-head">
          <h2 className="h2">Import Existing CRM Leads</h2>
        </div>
        <div style={{ display: "flex", flexDirection: "column", gap: 12 }}>
          <div style={{ display: "flex", gap: 8 }}>
            <input
              className="field-sm"
              style={{ flex: 1 }}
              placeholder="Search leads by name or phone…"
              value={leadQuery}
              onChange={(e) => setLeadQuery(e.target.value)}
            />
            <button type="button" className="btn btn-outline btn-sm" onClick={searchLeads}>
              Search
            </button>
          </div>
          {leads.length > 0 && (
            <div style={{ maxHeight: 190, overflowY: "auto", border: "1px solid var(--sm-border)", borderRadius: 10, padding: 10 }}>
              {leads.map((l) => (
                <label key={l.id} style={{ display: "flex", alignItems: "center", gap: 8, fontSize: 13, padding: "4px 0" }}>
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
              ))}
            </div>
          )}
          <input className="field-sm" style={{ width: "100%" }} placeholder="List name" value={leadListName} onChange={(e) => setLeadListName(e.target.value)} />
          <button
            type="button"
            className="btn btn-primary"
            style={{ alignSelf: "flex-start" }}
            onClick={createLeadList}
            disabled={selectedLeadIds.size === 0 || !leadListName.trim()}
          >
            Add {selectedLeadIds.size || ""} to List
          </button>
          {leadResult && <p style={{ fontSize: 12, color: "var(--sm-text-dim)" }}>{leadResult}</p>}
        </div>
      </div>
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

  if (!settings) return <Skeleton rows={4} suite />;

  return (
    <div style={{ maxWidth: 820, display: "flex", flexDirection: "column", gap: 18 }}>
      <SendblueSection />
      <WebhookUrlSection />
      <GoogleSheetSection settings={settings} onSave={saveSettings} />
      {session?.user?.role === "ADMIN" && <GoogleServiceAccountSection />}
      <SendingLimitsSection settings={settings} onSave={saveSettings} />
      <ImportSection />
    </div>
  );
}
