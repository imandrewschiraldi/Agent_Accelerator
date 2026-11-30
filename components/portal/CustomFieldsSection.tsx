"use client";

import { useEffect, useState } from "react";
import { Card, CardHeader, CardTitle } from "@/components/ui/Card";
import { Input, Select } from "@/components/ui/Input";

type FieldType = "TEXT" | "NUMBER" | "DATE" | "CHECKBOX" | "SELECT";
type CustomField = {
  id: string;
  name: string;
  type: FieldType;
  options: string[];
  value: string | null;
};

/** The admin-defined extra fields (see /admin/custom-fields) for this Lead
 *  or Policy, shown read/write right on its own detail view — the way
 *  GoHighLevel surfaces custom fields directly on a contact/opportunity
 *  rather than in a separate settings screen. Renders nothing at all when
 *  this phase has no custom fields defined yet, so agencies that never set
 *  any up see no empty card. */
export function CustomFieldsSection({
  leadId,
  policyId,
}: {
  leadId?: string;
  policyId?: string;
}) {
  const [fields, setFields] = useState<CustomField[] | null>(null);
  const [error, setError] = useState<string | null>(null);

  useEffect(() => {
    function load() {
      setError(null);
      const params = leadId ? `leadId=${leadId}` : `policyId=${policyId}`;
      fetch(`/api/portal/custom-field-values?${params}`)
        .then((res) => (res.ok ? res.json() : Promise.reject(res)))
        .then((data) => setFields(data.fields ?? []))
        .catch(() => setError("Failed to load custom fields."));
    }
    load();
  }, [leadId, policyId]);

  async function saveValue(fieldId: string, value: string | null) {
    setFields((prev) =>
      prev?.map((f) => (f.id === fieldId ? { ...f, value } : f)) ?? prev,
    );
    await fetch("/api/portal/custom-field-values", {
      method: "PATCH",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({ fieldId, leadId, policyId, value }),
    });
  }

  if (error) return <p className="text-sm text-red-light">{error}</p>;
  if (!fields || fields.length === 0) return null;

  return (
    <Card>
      <CardHeader>
        <CardTitle>Custom Fields</CardTitle>
      </CardHeader>
      <div className="grid grid-cols-2 gap-3">
        {fields.map((field) => (
          <div key={field.id}>
            <label className="font-condensed mb-1 block text-[11px] font-bold tracking-[0.12em] text-muted uppercase">
              {field.name}
            </label>
            {field.type === "CHECKBOX" ? (
              <label className="flex items-center gap-2 text-sm text-foreground">
                <input
                  type="checkbox"
                  checked={field.value === "true"}
                  onChange={(e) => saveValue(field.id, e.target.checked ? "true" : "false")}
                />
                {field.value === "true" ? "Yes" : "No"}
              </label>
            ) : field.type === "SELECT" ? (
              <Select
                value={field.value ?? ""}
                onChange={(e) => saveValue(field.id, e.target.value || null)}
              >
                <option value="">—</option>
                {field.options.map((opt) => (
                  <option key={opt} value={opt}>
                    {opt}
                  </option>
                ))}
              </Select>
            ) : field.type === "DATE" ? (
              <input
                type="date"
                value={field.value ?? ""}
                onChange={(e) => saveValue(field.id, e.target.value || null)}
                className="w-full rounded-lg border border-copper-focus-gradient bg-surface px-3 py-2 text-sm text-foreground focus:outline-none"
              />
            ) : (
              <Input
                type={field.type === "NUMBER" ? "number" : "text"}
                defaultValue={field.value ?? ""}
                onBlur={(e) => saveValue(field.id, e.target.value || null)}
              />
            )}
          </div>
        ))}
      </div>
    </Card>
  );
}
