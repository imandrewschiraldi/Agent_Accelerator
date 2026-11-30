"use client";

import { useRef, useState } from "react";
import { Button } from "@/components/ui/Button";
import { Input } from "@/components/ui/Input";
import { sniffCsvHeaders } from "@/lib/csvHeaders";
import { guessMapping, mappingIsComplete, type MappingState } from "@/lib/csvMapping";
import { ColumnSelect } from "@/components/shared/ColumnSelect";
import { FileDropZone } from "@/components/shared/FileDropZone";
import { isLeadType } from "@/lib/leadType";
import type { SmartList } from "@/components/agent/contacts/types";
import { OptionSelect, type AgencyOptionRow } from "@/components/agent/contacts/OptionSelect";

type ImportResult = {
  imported: number;
  skippedDuplicates: number;
  errors: { line: number; message: string }[];
  duplicates: { line: number; firstName: string; lastName: string; phone: string; reason: "in_file" | "already_imported" }[];
  importId: string | null;
};

/**
 * A leaner, single-file version of the admin CSV importer — an agent's own
 * leads land straight in their book (no unassigned/vault destination
 * choice), so this skips the multi-file batching the admin flow needs and
 * just imports the one file picked.
 */
export function AgentLeadImportForm({
  onImported,
  onSmartListCreated,
}: {
  onImported: () => void;
  // Only meaningful on the Contacts page, which has somewhere to put the
  // new list — AgentLeadImportForm's other caller (the plain "My Leads"
  // import toggle) just omits this and the checkbox below never fires it.
  onSmartListCreated?: (smartList: SmartList) => void;
}) {
  const fileRef = useRef<HTMLInputElement>(null);
  const [loading, setLoading] = useState(false);
  const [headers, setHeaders] = useState<string[] | null>(null);
  const [previewFilename, setPreviewFilename] = useState("");
  const [mapping, setMapping] = useState<MappingState | null>(null);
  const [leadTypeOption, setLeadTypeOption] = useState<AgencyOptionRow | null>(null);
  const [result, setResult] = useState<ImportResult | null>(null);
  const [error, setError] = useState<string | null>(null);
  const [addToSmartList, setAddToSmartList] = useState(false);
  const [smartListName, setSmartListName] = useState("");

  async function handleFileChosen(files: FileList | null) {
    const file = files?.[0];
    setError(null);
    setResult(null);
    if (!file) {
      setHeaders(null);
      setMapping(null);
      setPreviewFilename("");
      return;
    }
    const text = await file.text();
    const detected = sniffCsvHeaders(text);
    setHeaders(detected);
    setPreviewFilename(file.name);
    setMapping(guessMapping(detected));
    setSmartListName((prev) => prev || file.name.replace(/\.csv$/i, ""));
  }

  async function submit() {
    const file = fileRef.current?.files?.[0];
    if (!file || !mappingIsComplete(mapping) || !leadTypeOption) return;

    setLoading(true);
    setError(null);
    setResult(null);

    const formData = new FormData();
    formData.append("file", file);
    // A built-in type (its key is one of the 7 LeadType enum values, see
    // the seed route's own comment) posts the legacy field name; a custom
    // AgencyOption posts its id instead — see Lead.leadTypeOptionId's own
    // schema doc comment for why there's no single unified field.
    if (isLeadType(leadTypeOption.key)) {
      formData.append("leadType", leadTypeOption.key);
    } else {
      formData.append("leadTypeOptionId", leadTypeOption.id);
    }
    formData.append(
      "mapping",
      JSON.stringify({
        nameMode: mapping.nameMode,
        nameField: mapping.nameMode === "single" ? mapping.nameField : undefined,
        firstNameField: mapping.nameMode === "split" ? mapping.firstNameField : undefined,
        lastNameField: mapping.nameMode === "split" ? mapping.lastNameField : undefined,
        phoneField: mapping.phoneField,
        dobField: mapping.dobField,
        stateField: mapping.stateField,
      }),
    );

    try {
      const res = await fetch("/api/agent/leads/import", { method: "POST", body: formData });
      const data = await res.json().catch(() => ({}));
      if (!res.ok) {
        setError(data.error ?? "Import failed");
        return;
      }
      setResult(data);
      if (data.imported > 0) {
        onImported();
        if (addToSmartList && smartListName.trim() && data.importId) {
          const listRes = await fetch("/api/agent/smart-lists", {
            method: "POST",
            headers: { "Content-Type": "application/json" },
            body: JSON.stringify({
              name: smartListName.trim(),
              filterConditions: {
                logic: "AND",
                conditions: [{ id: crypto.randomUUID(), field: "sourceImportId", operator: "is", value: data.importId }],
              },
            }),
          });
          if (listRes.ok) {
            const listData = await listRes.json();
            onSmartListCreated?.({ ...listData.smartList, isOwner: true });
          }
        }
      }
      if (fileRef.current) fileRef.current.value = "";
      setHeaders(null);
      setMapping(null);
      setLeadTypeOption(null);
      setPreviewFilename("");
      setAddToSmartList(false);
      setSmartListName("");
    } catch {
      setError("Network error during upload");
    } finally {
      setLoading(false);
    }
  }

  return (
    <div className="mb-6 space-y-3 rounded-[10px] border-copper-dim-gradient bg-surface2 p-4">
      <p className="text-sm text-muted">
        Required columns: <span className="text-teal-light">Name</span> (or First Name / Last Name),{" "}
        <span className="text-teal-light">Phone</span>, <span className="text-teal-light">State</span>. Date of
        Birth and everything else — email, address, city, county, country, ZIP, employer, gender, marital status,
        military branch, mortgage lender/amount, beneficiary, and more — is optional and picked up automatically
        from matching column headers if present. Leads land straight in your book, ready to work. Rows with a
        phone number already in the system are skipped as duplicates.
      </p>

      <label className="block">
        <span className="mb-1 block text-[11px] font-bold tracking-[0.1em] text-muted uppercase">Lead Type</span>
        <OptionSelect
          kind="LEAD_TYPE"
          value={leadTypeOption}
          onChange={setLeadTypeOption}
          placeholder="Select lead type..."
          disabled={loading}
        />
      </label>

      <FileDropZone
        inputRef={fileRef}
        accept=".csv"
        disabled={loading}
        onFilesChosen={handleFileChosen}
        hint="Drop a CSV file here, or click to browse."
        selectedLabel={previewFilename || undefined}
      />

      {headers && mapping && (
        <div className="space-y-3 rounded-lg border-copper-dim-gradient bg-surface p-4">
          <p className="text-xs text-muted">
            Columns detected from <span className="metal-copper-text">{previewFilename}</span>.
          </p>

          <div className="flex gap-4 text-sm">
            <label className="flex items-center gap-2">
              <input
                type="radio"
                checked={mapping.nameMode === "split"}
                onChange={() => setMapping({ ...mapping, nameMode: "split" })}
              />
              First / Last in separate columns
            </label>
            <label className="flex items-center gap-2">
              <input
                type="radio"
                checked={mapping.nameMode === "single"}
                onChange={() => setMapping({ ...mapping, nameMode: "single" })}
              />
              Full name in one column
            </label>
          </div>

          <div className="grid grid-cols-2 gap-3">
            {mapping.nameMode === "split" ? (
              <>
                <ColumnSelect
                  label="First Name"
                  value={mapping.firstNameField}
                  headers={headers}
                  onChange={(v) => setMapping({ ...mapping, firstNameField: v })}
                />
                <ColumnSelect
                  label="Last Name"
                  value={mapping.lastNameField}
                  headers={headers}
                  onChange={(v) => setMapping({ ...mapping, lastNameField: v })}
                />
              </>
            ) : (
              <ColumnSelect
                label="Full Name"
                value={mapping.nameField}
                headers={headers}
                onChange={(v) => setMapping({ ...mapping, nameField: v })}
              />
            )}
            <ColumnSelect
              label="Phone"
              value={mapping.phoneField}
              headers={headers}
              onChange={(v) => setMapping({ ...mapping, phoneField: v })}
            />
            <ColumnSelect
              label="Date of Birth (optional)"
              value={mapping.dobField}
              headers={headers}
              onChange={(v) => setMapping({ ...mapping, dobField: v })}
            />
            <ColumnSelect
              label="State"
              value={mapping.stateField}
              headers={headers}
              onChange={(v) => setMapping({ ...mapping, stateField: v })}
            />
          </div>
        </div>
      )}

      {onSmartListCreated && (
        <div className="space-y-2">
          <label className="flex items-center gap-2 text-sm text-foreground">
            <input
              type="checkbox"
              checked={addToSmartList}
              onChange={(e) => setAddToSmartList(e.target.checked)}
              className="h-4 w-4"
            />
            Add these contacts to a new smart list
          </label>
          {addToSmartList && (
            <Input
              value={smartListName}
              onChange={(e) => setSmartListName(e.target.value)}
              placeholder="Smart list name"
            />
          )}
        </div>
      )}

      <Button onClick={submit} disabled={loading || !leadTypeOption || !mappingIsComplete(mapping)}>
        {loading ? "Importing..." : "Import Leads"}
      </Button>

      {error && <p className="text-sm text-red-light">{error}</p>}

      {result && (
        <div className="rounded-lg border border-border bg-surface p-3 text-sm">
          <p className="text-muted">
            <span className="text-green-light">{result.imported.toLocaleString()}</span> imported,{" "}
            {result.skippedDuplicates.toLocaleString()} duplicates skipped
            {result.errors.length > 0 && <span className="metal-copper-text">, {result.errors.length} row error(s)</span>}
          </p>
          {result.errors.length > 0 && (
            <ul className="mt-1 max-h-32 space-y-0.5 overflow-y-auto text-xs text-muted">
              {result.errors.slice(0, 50).map((e, i) => (
                <li key={i}>
                  Line {e.line}: {e.message}
                </li>
              ))}
            </ul>
          )}
        </div>
      )}
    </div>
  );
}
