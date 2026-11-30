"use client";

import { useState } from "react";
import { Input } from "@/components/ui/Input";
import { Card, CardHeader, CardTitle } from "@/components/ui/Card";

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
    <Card className="mb-6">
      <CardHeader>
        <CardTitle>Lead Details</CardTitle>
        {saving && <span className="text-xs text-muted">Saving…</span>}
      </CardHeader>
      <div className="grid grid-cols-1 gap-3 sm:grid-cols-3">
        {field("email", "Email")}
        {field("address", "Address", "Street address")}
        {field("city", "City")}
        {field("zip", "ZIP")}
        {field("county", "County")}
        {field("country", "Country")}
        {field("employer", "Employer")}
        {field("mortgageLender", "Mortgage Lender")}
        {field("mortgageAmount", "Mortgage Amount")}
        {field("gender", "Gender")}
        {field("maritalStatus", "Marital Status")}
        {field("militaryBranch", "Military Branch")}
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
    </Card>
  );
}
