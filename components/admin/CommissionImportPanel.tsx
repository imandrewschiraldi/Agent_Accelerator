"use client";

import { useEffect, useMemo, useRef, useState } from "react";
import { Button } from "@/components/ui/Button";
import { Card, CardHeader, CardTitle } from "@/components/ui/Card";
import { sniffCsvHeaders } from "@/lib/csvHeaders";
import { ColumnSelect } from "@/components/shared/ColumnSelect";
import { FileDropZone } from "@/components/shared/FileDropZone";

type Preset = {
  id: string;
  name: string;
  carrierName: string;
  policyNumberField: string;
  statusField: string;
  issuedDateField: string | null;
  statusValueMap: Record<string, string>;
};

type Stage = { id: string; name: string; colorToken: string; systemKey: string | null };

type PreviewRow = {
  line: number;
  policyNumber: string;
  rawStatus: string;
  issuedDateRaw?: string;
  matched: boolean;
  policyId?: string;
  clientName?: string;
  carrier?: string;
  currentStatus?: string;
};

type PreviewResponse = {
  rows: PreviewRow[];
  statuses: string[];
  parseErrors: { line: number; message: string }[];
  matchedCount: number;
  unmatchedCount: number;
};

type ApplyResult = {
  updated: number;
  unmatched: { line: number; policyNumber: string }[];
  unmapped: { line: number; policyNumber: string; rawStatus: string }[];
  batchId: string;
};

type ImportBatch = {
  id: string;
  carrierName: string;
  presetName: string | null;
  filename: string;
  rowCount: number;
  matchedCount: number;
  unmappedCount: number;
  updatedCount: number;
  createdAt: string;
  importedBy: { name: string } | null;
  revertedAt: string | null;
  revertedBy: { name: string } | null;
};

/** Lets an admin upload a carrier's pending-business/commission export CSV
 *  and bulk-move matched policies to the right pipeline stage (Issued,
 *  Chargeback, Lapsed, At Risk, ...) based on that carrier's own status
 *  text — saving the column mapping and the status-value -> stage choices
 *  as a reusable named preset per carrier. */
export function CommissionImportPanel() {
  const fileRef = useRef<HTMLInputElement>(null);
  const [presets, setPresets] = useState<Preset[]>([]);
  const [stages, setStages] = useState<Stage[]>([]);
  const [loadingLookups, setLoadingLookups] = useState(true);

  const [carrierName, setCarrierName] = useState("");
  const [selectedPresetId, setSelectedPresetId] = useState("");
  const [headers, setHeaders] = useState<string[] | null>(null);
  const [fileText, setFileText] = useState<string | null>(null);
  const [filename, setFilename] = useState("");
  const [policyNumberField, setPolicyNumberField] = useState("");
  const [statusField, setStatusField] = useState("");
  const [issuedDateField, setIssuedDateField] = useState("");

  const [previewing, setPreviewing] = useState(false);
  const [preview, setPreview] = useState<PreviewResponse | null>(null);
  const [statusValueMap, setStatusValueMap] = useState<Record<string, string>>({});

  const [savePresetAs, setSavePresetAs] = useState("");
  const [applying, setApplying] = useState(false);
  const [applyResult, setApplyResult] = useState<ApplyResult | null>(null);
  const [error, setError] = useState<string | null>(null);

  const [batches, setBatches] = useState<ImportBatch[]>([]);
  const [revertingId, setRevertingId] = useState<string | null>(null);

  function loadBatches() {
    fetch("/api/admin/commission-import/batches")
      .then((res) => (res.ok ? res.json() : null))
      .then((data) => data?.batches && setBatches(data.batches))
      .catch(() => {});
  }

  useEffect(() => {
    (async () => {
      const [presetsRes, stagesRes] = await Promise.all([
        fetch("/api/admin/commission-import/presets"),
        fetch("/api/admin/pipeline/stages?phase=CLIENT"),
      ]);
      const presetsData = await presetsRes.json().catch(() => ({ presets: [] }));
      const stagesData = await stagesRes.json().catch(() => ({ stages: [] }));
      setPresets(presetsData.presets ?? []);
      setStages(stagesData.stages ?? []);
      setLoadingLookups(false);
    })();
    loadBatches();
  }, []);

  async function handleRevert(batchId: string) {
    if (!window.confirm("Revert this entire batch? Every policy it moved will be restored to its exact status and stage from before this import.")) {
      return;
    }
    setRevertingId(batchId);
    try {
      const res = await fetch(`/api/admin/commission-import/batches/${batchId}/revert`, { method: "POST" });
      const data = await res.json().catch(() => ({}));
      if (!res.ok) {
        setError(data.error ?? "Revert failed");
        return;
      }
      loadBatches();
    } finally {
      setRevertingId(null);
    }
  }

  // The dry-run diff: for every status this file uses that's mapped to a
  // stage, how many matched policies currently sitting at each status are
  // about to move there — e.g. "14 Pending Requirements -> Issued". Purely
  // derived from state already on screen, recomputed live as the admin
  // changes a mapping, so there's no extra round-trip before Apply.
  const transitionDiff = useMemo(() => {
    if (!preview) return [];
    const counts = new Map<string, { from: string; to: string; count: number }>();
    for (const row of preview.rows) {
      if (!row.matched) continue;
      const stageId = statusValueMap[row.rawStatus];
      if (!stageId) continue;
      const stage = stages.find((s) => s.id === stageId);
      if (!stage) continue;
      const from = row.currentStatus ?? "Unknown";
      const key = `${from}->${stage.name}`;
      const existing = counts.get(key);
      if (existing) existing.count++;
      else counts.set(key, { from, to: stage.name, count: 1 });
    }
    return [...counts.values()].sort((a, b) => b.count - a.count);
  }, [preview, statusValueMap, stages]);

  function applyPreset(preset: Preset | null) {
    if (!preset) {
      setSelectedPresetId("");
      return;
    }
    setSelectedPresetId(preset.id);
    setCarrierName(preset.carrierName);
    setPolicyNumberField(preset.policyNumberField);
    setStatusField(preset.statusField);
    setIssuedDateField(preset.issuedDateField ?? "");
  }

  async function handleFileChosen(files: FileList | null) {
    setError(null);
    setPreview(null);
    setApplyResult(null);
    if (!files || files.length === 0) {
      setHeaders(null);
      setFileText(null);
      return;
    }
    const file = files[0];
    const text = await file.text();
    setFileText(text);
    setFilename(file.name);
    setHeaders(sniffCsvHeaders(text));
  }

  async function handlePreview() {
    if (!fileRef.current?.files?.[0] || !policyNumberField || !statusField) {
      setError("Choose a file and map Policy Number / Status before previewing.");
      return;
    }
    setError(null);
    setPreviewing(true);
    setApplyResult(null);

    const formData = new FormData();
    formData.append("file", fileRef.current.files[0]);
    formData.append("policyNumberField", policyNumberField);
    formData.append("statusField", statusField);
    if (issuedDateField) formData.append("issuedDateField", issuedDateField);

    try {
      const res = await fetch("/api/admin/commission-import/preview", { method: "POST", body: formData });
      if (!res.ok) {
        const body = await res.json().catch(() => ({}));
        setError(body.error ?? "Preview failed");
        return;
      }
      const data: PreviewResponse = await res.json();
      setPreview(data);

      const preset = presets.find((p) => p.id === selectedPresetId);
      const nextMap: Record<string, string> = {};
      for (const status of data.statuses) {
        nextMap[status] = preset?.statusValueMap?.[status] ?? "";
      }
      setStatusValueMap(nextMap);
    } finally {
      setPreviewing(false);
    }
  }

  async function handleApply() {
    if (!preview) return;
    setApplying(true);
    setError(null);

    try {
      const preset = presets.find((p) => p.id === selectedPresetId);
      const res = await fetch("/api/admin/commission-import/apply", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          rows: preview.rows,
          statusValueMap,
          carrierName,
          filename,
          presetName: preset ? `${preset.carrierName} — ${preset.name}` : savePresetAs.trim() || null,
        }),
      });
      if (!res.ok) {
        const body = await res.json().catch(() => ({}));
        setError(body.error ?? "Import failed");
        return;
      }
      const result: ApplyResult = await res.json();
      setApplyResult(result);
      loadBatches();

      if (savePresetAs.trim()) {
        const presetRes = await fetch("/api/admin/commission-import/presets", {
          method: "POST",
          headers: { "Content-Type": "application/json" },
          body: JSON.stringify({
            name: savePresetAs.trim(),
            carrierName,
            policyNumberField,
            statusField,
            issuedDateField: issuedDateField || null,
            statusValueMap,
          }),
        });
        const presetData = await presetRes.json().catch(() => null);
        if (presetData?.preset) {
          setPresets((prev) => {
            const withoutDup = prev.filter((p) => p.id !== presetData.preset.id);
            return [...withoutDup, presetData.preset].sort((a, b) => a.carrierName.localeCompare(b.carrierName));
          });
          setSelectedPresetId(presetData.preset.id);
        }
      }
    } finally {
      setApplying(false);
    }
  }

  function resetAll() {
    setHeaders(null);
    setFileText(null);
    setFilename("");
    setPreview(null);
    setApplyResult(null);
    setStatusValueMap({});
    setSavePresetAs("");
    if (fileRef.current) fileRef.current.value = "";
  }

  const unmappedStatusCount = preview ? preview.statuses.filter((s) => !statusValueMap[s]).length : 0;

  return (
    <div className="max-w-3xl space-y-6">
      <Card>
        <CardHeader>
          <CardTitle>Upload Commission / Pending-Business Export</CardTitle>
        </CardHeader>
        <p className="mb-4 text-sm text-muted">
          Upload a carrier&apos;s pending-business or commission statement CSV to bulk-move matching policies to the
          right stage — Issued, Chargeback, Lapsed, At Risk — based on that carrier&apos;s own status text. Rows are
          matched to a policy by policy number only; nothing changes until you review and confirm.
        </p>

        <div className="space-y-4">
          <div className="grid grid-cols-2 gap-3">
            <label className="block">
              <span className="mb-1 block text-[11px] font-bold tracking-[0.1em] text-muted uppercase">Carrier</span>
              <input
                value={carrierName}
                onChange={(e) => setCarrierName(e.target.value)}
                placeholder="e.g. Americo"
                className="h-9 w-full rounded-lg border-copper-focus-gradient bg-surface px-2 text-sm text-foreground focus:outline-none"
              />
            </label>
            <label className="block">
              <span className="mb-1 block text-[11px] font-bold tracking-[0.1em] text-muted uppercase">
                Saved Mapping Preset
              </span>
              <select
                value={selectedPresetId}
                disabled={loadingLookups}
                onChange={(e) => applyPreset(presets.find((p) => p.id === e.target.value) ?? null)}
                className="h-9 w-full rounded-lg border-copper-focus-gradient bg-surface px-2 text-sm text-foreground focus:outline-none disabled:opacity-50"
              >
                <option value="">None — map manually</option>
                {presets.map((p) => (
                  <option key={p.id} value={p.id}>
                    {p.carrierName} — {p.name}
                  </option>
                ))}
              </select>
            </label>
          </div>

          <FileDropZone
            inputRef={fileRef}
            accept=".csv"
            onFilesChosen={handleFileChosen}
            hint="Drop a carrier CSV here, or click to browse."
            selectedLabel={filename || undefined}
          />

          {headers && (
            <div className="grid grid-cols-3 gap-3 rounded-lg border-copper-dim-gradient bg-surface2 p-4">
              <ColumnSelect label="Policy Number" value={policyNumberField} headers={headers} onChange={setPolicyNumberField} />
              <ColumnSelect label="Status" value={statusField} headers={headers} onChange={setStatusField} />
              <ColumnSelect
                label="Issued Date (optional)"
                value={issuedDateField}
                headers={headers}
                onChange={setIssuedDateField}
              />
            </div>
          )}

          <Button onClick={handlePreview} disabled={previewing || !fileText || !policyNumberField || !statusField}>
            {previewing ? "Reading file..." : "Preview Import"}
          </Button>
        </div>

        {error && <p className="mt-4 text-sm text-red-light">{error}</p>}
      </Card>

      {preview && !applyResult && (
        <Card>
          <CardHeader>
            <CardTitle>Map Each Status, Then Confirm</CardTitle>
          </CardHeader>
          <p className="mb-4 text-sm text-muted">
            <span className="text-green-light">{preview.matchedCount.toLocaleString()}</span> row(s) matched an
            existing policy by policy number
            {preview.unmatchedCount > 0 && (
              <span className="text-red-light"> — {preview.unmatchedCount.toLocaleString()} row(s) had no match</span>
            )}
            . Pick which stage each status in this file should move a matched policy to — leave one blank to skip
            rows with that status.
          </p>

          {preview.rows.some((r) => !r.matched) && (
            <details className="mb-4 rounded-lg border-copper-dim-gradient bg-surface2 p-3">
              <summary className="cursor-pointer text-xs font-bold tracking-[0.08em] text-red-light uppercase">
                {preview.unmatchedCount.toLocaleString()} unmatched row(s) — no policy on file with that number
              </summary>
              <ul className="mt-2 max-h-48 space-y-0.5 overflow-y-auto text-xs text-muted">
                {preview.rows
                  .filter((r) => !r.matched)
                  .slice(0, 500)
                  .map((r, i) => (
                    <li key={i}>
                      Line {r.line}: policy number {r.policyNumber}, status &quot;{r.rawStatus}&quot;
                    </li>
                  ))}
              </ul>
            </details>
          )}

          <div className="space-y-2">
            {preview.statuses.map((status) => (
              <div key={status} className="grid grid-cols-2 items-center gap-3">
                <span className="rounded bg-surface2 px-2 py-1 text-sm text-white">{status}</span>
                <select
                  value={statusValueMap[status] ?? ""}
                  onChange={(e) => setStatusValueMap((prev) => ({ ...prev, [status]: e.target.value }))}
                  className="h-9 w-full rounded-lg border-copper-focus-gradient bg-surface px-2 text-sm text-foreground focus:outline-none"
                >
                  <option value="">Skip this status</option>
                  {stages.map((s) => (
                    <option key={s.id} value={s.id}>
                      {s.name}
                    </option>
                  ))}
                </select>
              </div>
            ))}
          </div>

          {transitionDiff.length > 0 && (
            <div className="mt-4 border-t border-border pt-4">
              <p className="mb-2 text-[11px] font-bold tracking-[0.1em] text-muted uppercase">
                Pending Changes — Review Before Apply
              </p>
              <table className="w-full text-left text-sm">
                <thead>
                  <tr className="text-[11px] text-muted uppercase">
                    <th className="py-1 pr-4">From</th>
                    <th className="py-1 pr-4">To</th>
                    <th className="py-1 pr-4">Cards</th>
                  </tr>
                </thead>
                <tbody>
                  {transitionDiff.map((d) => (
                    <tr key={`${d.from}->${d.to}`} className="border-t border-border/60">
                      <td className="py-1.5 pr-4 text-muted">{d.from}</td>
                      <td className="py-1.5 pr-4 text-white">{d.to}</td>
                      <td className="py-1.5 pr-4 font-semibold text-green-light">{d.count.toLocaleString()}</td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
          )}

          <div className="mt-4 space-y-3 border-t border-border pt-4">
            <label className="block">
              <span className="mb-1 block text-[11px] font-bold tracking-[0.1em] text-muted uppercase">
                Save this mapping as a preset (optional)
              </span>
              <input
                value={savePresetAs}
                onChange={(e) => setSavePresetAs(e.target.value)}
                placeholder={carrierName ? `${carrierName} Pending Business Export` : "Preset name"}
                className="h-9 w-full rounded-lg border-copper-focus-gradient bg-surface px-2 text-sm text-foreground focus:outline-none"
              />
            </label>

            {unmappedStatusCount > 0 && (
              <p className="text-xs text-muted">
                {unmappedStatusCount} status value(s) are set to skip — those rows will be left untouched.
              </p>
            )}

            <Button onClick={handleApply} disabled={applying}>
              {applying ? "Applying..." : "Apply Import"}
            </Button>
          </div>
        </Card>
      )}

      {applyResult && (
        <Card>
          <CardHeader>
            <CardTitle>Import Complete</CardTitle>
          </CardHeader>
          <p className="text-sm">
            <span className="font-semibold text-green-light">{applyResult.updated.toLocaleString()}</span> policy/policies
            moved.
          </p>
          <p className="mt-1 text-xs text-muted">
            Batch ID <span className="text-white">{applyResult.batchId}</span> — see Recent Import Batches below to
            trace or revert it.
          </p>
          {applyResult.unmatched.length > 0 && (
            <details className="mt-2">
              <summary className="cursor-pointer text-xs text-teal-light hover:underline">
                {applyResult.unmatched.length} row(s) had no matching policy
              </summary>
              <ul className="mt-1 max-h-48 space-y-0.5 overflow-y-auto text-xs text-muted">
                {applyResult.unmatched.slice(0, 500).map((r, i) => (
                  <li key={i}>
                    Line {r.line}: policy number {r.policyNumber}
                  </li>
                ))}
              </ul>
            </details>
          )}
          {applyResult.unmapped.length > 0 && (
            <details className="mt-2">
              <summary className="cursor-pointer text-xs text-teal-light hover:underline">
                {applyResult.unmapped.length} row(s) were skipped (status not mapped to a stage)
              </summary>
              <ul className="mt-1 max-h-48 space-y-0.5 overflow-y-auto text-xs text-muted">
                {applyResult.unmapped.slice(0, 500).map((r, i) => (
                  <li key={i}>
                    Line {r.line}: policy number {r.policyNumber}, status &quot;{r.rawStatus}&quot;
                  </li>
                ))}
              </ul>
            </details>
          )}
          <Button className="mt-4" onClick={resetAll}>
            Import Another File
          </Button>
        </Card>
      )}

      {batches.length > 0 && (
        <Card>
          <CardHeader>
            <CardTitle>Recent Import Batches</CardTitle>
          </CardHeader>
          <p className="mb-4 text-sm text-muted">
            Every applied import, newest first. If a carrier sends a corrupted file, revert that exact batch —
            every policy it touched goes back to its exact status and stage from right before this import.
          </p>
          <div className="overflow-x-auto">
            <table className="w-full text-left text-sm">
              <thead>
                <tr className="text-[11px] font-bold tracking-[0.1em] text-muted uppercase">
                  <th className="py-2 pr-4">Carrier</th>
                  <th className="py-2 pr-4">File</th>
                  <th className="py-2 pr-4">Rows</th>
                  <th className="py-2 pr-4">Moved</th>
                  <th className="py-2 pr-4">By</th>
                  <th className="py-2 pr-4">When</th>
                  <th className="py-2 pr-4" />
                </tr>
              </thead>
              <tbody>
                {batches.map((b) => (
                  <tr key={b.id} className="border-t border-border/60 align-top">
                    <td className="py-2 pr-4 text-white">{b.carrierName}</td>
                    <td className="py-2 pr-4 text-muted">{b.filename}</td>
                    <td className="py-2 pr-4 text-muted">
                      {b.rowCount.toLocaleString()} ({b.matchedCount.toLocaleString()} matched)
                    </td>
                    <td className="py-2 pr-4 text-green-light">{b.updatedCount.toLocaleString()}</td>
                    <td className="py-2 pr-4 text-muted">{b.importedBy?.name ?? "—"}</td>
                    <td className="py-2 pr-4 text-muted">{new Date(b.createdAt).toLocaleString()}</td>
                    <td className="py-2 pr-4">
                      {b.revertedAt ? (
                        <span className="text-xs text-muted">Reverted by {b.revertedBy?.name ?? "—"}</span>
                      ) : (
                        <Button
                          variant="danger"
                          className="px-2 py-1 text-[11px]"
                          disabled={revertingId === b.id}
                          onClick={() => handleRevert(b.id)}
                        >
                          {revertingId === b.id ? "Reverting..." : "Revert"}
                        </Button>
                      )}
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        </Card>
      )}
    </div>
  );
}
