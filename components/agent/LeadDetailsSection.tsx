"use client";

import { useState } from "react";
import { Input } from "@/components/ui/Input";

// Core record fields — distinct from the Client Suitability Sheet (the
// live-call intake form) even though a few of the same underlying Lead
// columns (address, mortgage amount/lender) show in both places. Shown as
// its own section so "the lead's basic info" and "the call script form"
// stay conceptually separate, the way the user's own CRM mental model
// expects, even though they're backed by the same table.
export type LeadDetailsLead = {
  id: string;
  email?: string | null;
  address?: string | null;
  city?: string | null;
  zip?: string | null;
  county?: string | null;
  country?: string | null;
  employer?: string | null;
  mortgageLender?: string | null;
  mortgageAmount?: string | null;
  gender?: string | null;
  maritalStatus?: string | null;
  militaryBranch?: string | null;
  vendorNotes?: string | null;
};

const label = "font-condensed mb-1 block text-[11px] font-bold tracking-[0.1em] text-muted uppercase";
const sectionLabel = "font-condensed mb-1.5 text-[11px] font-extrabold tracking-[0.12em] text-copper uppercase";

// Shared with LeadDetailPanel.tsx, which builds its own read-only display
// (collapsed until "Edit" is pressed) and edit-form inputs from this same
// list instead of embedding this always-editable auto-save component, so
// both surfaces describe "what a Lead Detail field is" exactly once.
export const LEAD_DETAILS_FIELDS: {
  key: Exclude<keyof LeadDetailsLead, "id">;
  label: string;
  placeholder?: string;
}[] = [
  { key: "email", label: "Email" },
  { key: "address", label: "Address", placeholder: "Street address" },
  { key: "city", label: "City" },
  { key: "zip", label: "ZIP" },
  { key: "county", label: "County" },
  { key: "country", label: "Country" },
  { key: "employer", label: "Employer" },
  { key: "mortgageLender", label: "Mortgage Lender" },
  { key: "mortgageAmount", label: "Mortgage Amount" },
  { key: "gender", label: "Gender" },
  { key: "maritalStatus", label: "Marital Status" },
  { key: "militaryBranch", label: "Military Branch" },
];

export function LeadDetailsSection({
  lead,
  onUpdate,
}: {
  lead: LeadDetailsLead;
  onUpdate: (patch: Partial<LeadDetailsLead>) => void;
}) {
  const [form, setForm] = useState<LeadDetailsLead>(lead);
  const [saving, setSaving] = useState<string | null>(null);

  function set<K extends keyof LeadDetailsLead>(key: K, value: LeadDetailsLead[K]) {
    setForm((prev) => ({ ...prev, [key]: value }));
  }

  async function commit(key: keyof LeadDetailsLead, value: string) {
    if ((lead[key] ?? "") === value) return;
    setSaving(key);
    try {
      const res = await fetch(`/api/agent/leads/${lead.id}`, {
        method: "PATCH",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ [key]: value }),
      });
      if (res.ok) {
        const data = await res.json();
        onUpdate(data.lead);
      }
    } finally {
      setSaving(null);
    }
  }

  function field(key: keyof LeadDetailsLead, fieldLabel: string, placeholder?: string) {
    const value = (form[key] as string | null | undefined) ?? "";
    return (
      <div key={key}>
        <label className={label}>{fieldLabel}</label>
        <Input
          value={value}
          placeholder={placeholder}
          onChange={(e) => set(key, e.target.value as never)}
          onBlur={(e) => commit(key, e.target.value)}
        />
      </div>
    );
  }

  return (
    <div>
      <div className="mb-1.5 flex items-center gap-2">
        <p className={sectionLabel}>Lead Details</p>
        {saving && <span className="text-xs text-muted">Saving…</span>}
      </div>
      <div className="grid grid-cols-1 gap-3 sm:grid-cols-3">
        {LEAD_DETAILS_FIELDS.map((f) => field(f.key, f.label, f.placeholder))}
        <div className="sm:col-span-3">
          <label className={label}>Source Notes</label>
          <textarea
            value={form.vendorNotes ?? ""}
            rows={2}
            onChange={(e) => set("vendorNotes", e.target.value)}
            onBlur={(e) => commit("vendorNotes", e.target.value)}
            className="w-full resize-none rounded-lg border-copper-focus-gradient bg-surface2 px-3 py-2.5 text-sm text-foreground placeholder:text-muted focus:outline-none"
          />
        </div>
      </div>
    </div>
  );
}
