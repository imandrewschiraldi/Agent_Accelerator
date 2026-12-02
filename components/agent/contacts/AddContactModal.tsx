"use client";

import { useState } from "react";
import Link from "next/link";
import { X } from "lucide-react";
import { Drawer } from "@/components/ui/Drawer";
import { Button } from "@/components/ui/Button";
import { Input, Select } from "@/components/ui/Input";
import { isLeadType, type LeadType } from "@/lib/leadType";
import { TagCombobox } from "./TagCombobox";
import { OptionSelect, type AgencyOptionRow } from "./OptionSelect";

const PHONE_TYPES = ["MOBILE", "HOME", "WORK", "OTHER"] as const;

type DuplicateMatch = { id: string; firstName: string; lastName: string; email: string | null; phone: string } | null;

export function AddContactModal({
  onClose,
  onCreated,
}: {
  onClose: () => void;
  onCreated: () => void;
}) {
  const [form, setForm] = useState({
    firstName: "",
    lastName: "",
    phone: "",
    email: "",
    address: "",
    city: "",
    state: "",
    zip: "",
    county: "",
    country: "",
    employer: "",
    mortgageAmount: "",
    mortgageLender: "",
    gender: "",
    maritalStatus: "",
    militaryBranch: "",
    vendorNotes: "",
    dndAll: false,
  });
  const [leadTypeOption, setLeadTypeOption] = useState<AgencyOptionRow | null>(null);
  const [sourceOption, setSourceOption] = useState<AgencyOptionRow | null>(null);
  const [tags, setTags] = useState<string[]>([]);
  const [secondaryEmails, setSecondaryEmails] = useState<string[]>([]);
  const [secondaryPhones, setSecondaryPhones] = useState<{ value: string; type: string }[]>([]);
  const [duplicate, setDuplicate] = useState<DuplicateMatch>(null);
  const [saving, setSaving] = useState(false);
  const [error, setError] = useState<string | null>(null);

  async function checkDuplicate() {
    if (!form.email.trim() && form.phone.replace(/\D/g, "").length < 10) {
      setDuplicate(null);
      return;
    }
    const params = new URLSearchParams();
    if (form.email.trim()) params.set("email", form.email.trim());
    if (form.phone.trim()) params.set("phone", form.phone.trim());
    const res = await fetch(`/api/agent/leads/check-duplicate?${params.toString()}`);
    if (res.ok) {
      const data = await res.json();
      setDuplicate(data.match);
    }
  }

  async function save(addAnother: boolean) {
    setError(null);
    if (!form.firstName.trim()) return setError("Name is required.");
    if (!form.phone.trim()) return setError("Phone is required.");
    if (!leadTypeOption) return setError("Lead type is required.");
    setSaving(true);
    try {
      // A built-in type (one of the 7 LeadType enum values, seeded with
      // its exact enum value as `key` — see the seed route's own comment)
      // writes the legacy `leadType` column; a custom one (e.g. "Truckers")
      // has no enum slot for it and writes leadTypeOptionId instead. See
      // Lead.leadTypeOptionId's own schema doc comment.
      const leadTypePayload = isLeadType(leadTypeOption.key)
        ? { leadType: leadTypeOption.key as LeadType }
        : { leadTypeOptionId: leadTypeOption.id };
      const res = await fetch("/api/agent/leads", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          ...form,
          ...leadTypePayload,
          source: sourceOption?.label ?? "",
          tags,
          secondaryEmails,
          secondaryPhones,
        }),
      });
      const data = await res.json().catch(() => ({}));
      if (!res.ok) {
        setError(data.error ?? "Failed to save contact.");
        return;
      }
      onCreated();
      if (addAnother) {
        setForm({ ...form, firstName: "", lastName: "", phone: "", email: "", dndAll: false });
        setTags([]);
        setSecondaryEmails([]);
        setSecondaryPhones([]);
        setDuplicate(null);
      } else {
        onClose();
      }
    } finally {
      setSaving(false);
    }
  }

  return (
    <Drawer
      open
      onClose={onClose}
      title="Add Contact"
      footer={
        <div className="flex items-center justify-between gap-2">
          <button
            type="button"
            onClick={() => save(true)}
            disabled={saving}
            className="font-condensed text-[11px] font-bold tracking-[0.1em] text-teal-light uppercase hover:underline disabled:opacity-50"
          >
            Save and add another
          </button>
          <div className="flex gap-2">
            <Button variant="ghost" onClick={onClose} disabled={saving}>
              Cancel
            </Button>
            <Button onClick={() => save(false)} disabled={saving}>
              {saving ? "Saving…" : "Save"}
            </Button>
          </div>
        </div>
      }
    >
      <div className="space-y-4">
        <p className="text-sm text-muted">Goes straight into your book, ready to work.</p>

        <div className="grid grid-cols-2 gap-3">
          <div>
            <label className="font-condensed mb-1 block text-[11px] font-bold tracking-[0.1em] text-muted uppercase">
              First name <span className="text-red-light">*</span>
            </label>
            <Input
              value={form.firstName}
              onChange={(e) => setForm({ ...form, firstName: e.target.value })}
              required
            />
          </div>
          <div>
            <label className="font-condensed mb-1 block text-[11px] font-bold tracking-[0.1em] text-muted uppercase">
              Last name
            </label>
            <Input value={form.lastName} onChange={(e) => setForm({ ...form, lastName: e.target.value })} />
          </div>
        </div>

        <div>
          <label className="font-condensed mb-1 block text-[11px] font-bold tracking-[0.1em] text-muted uppercase">
            Phone <span className="text-red-light">*</span>
          </label>
          <Input
            value={form.phone}
            onChange={(e) => setForm({ ...form, phone: e.target.value })}
            onBlur={checkDuplicate}
            required
          />
          {secondaryPhones.map((p, i) => (
            <div key={i} className="mt-2 flex items-center gap-2">
              <Input
                value={p.value}
                onChange={(e) =>
                  setSecondaryPhones((prev) => prev.map((row, idx) => (idx === i ? { ...row, value: e.target.value } : row)))
                }
                className="flex-1"
                placeholder="Additional phone"
              />
              <Select
                value={p.type}
                onChange={(e) =>
                  setSecondaryPhones((prev) => prev.map((row, idx) => (idx === i ? { ...row, type: e.target.value } : row)))
                }
                className="!w-28"
              >
                {PHONE_TYPES.map((t) => (
                  <option key={t} value={t}>
                    {t.charAt(0) + t.slice(1).toLowerCase()}
                  </option>
                ))}
              </Select>
              <button
                type="button"
                onClick={() => setSecondaryPhones((prev) => prev.filter((_, idx) => idx !== i))}
                className="shrink-0 text-muted hover:text-red-light"
                aria-label="Remove phone"
              >
                <X className="h-4 w-4" />
              </button>
            </div>
          ))}
          <button
            type="button"
            onClick={() => setSecondaryPhones((prev) => [...prev, { value: "", type: "MOBILE" }])}
            className="font-condensed mt-1.5 text-[11px] font-bold tracking-[0.1em] text-teal-light uppercase hover:underline"
          >
            + Add phone
          </button>
        </div>

        <div>
          <label className="font-condensed mb-1 block text-[11px] font-bold tracking-[0.1em] text-muted uppercase">
            Email
          </label>
          <Input type="email" value={form.email} onChange={(e) => setForm({ ...form, email: e.target.value })} onBlur={checkDuplicate} />
          {secondaryEmails.map((v, i) => (
            <div key={i} className="mt-2 flex items-center gap-2">
              <Input
                type="email"
                value={v}
                onChange={(e) => setSecondaryEmails((prev) => prev.map((row, idx) => (idx === i ? e.target.value : row)))}
                className="flex-1"
                placeholder="Additional email"
              />
              <button
                type="button"
                onClick={() => setSecondaryEmails((prev) => prev.filter((_, idx) => idx !== i))}
                className="shrink-0 text-muted hover:text-red-light"
                aria-label="Remove email"
              >
                <X className="h-4 w-4" />
              </button>
            </div>
          ))}
          <button
            type="button"
            onClick={() => setSecondaryEmails((prev) => [...prev, ""])}
            className="font-condensed mt-1.5 text-[11px] font-bold tracking-[0.1em] text-teal-light uppercase hover:underline"
          >
            + Add email
          </button>
        </div>

        {duplicate && (
          <div className="rounded-lg border border-amber/40 bg-amber/10 p-3 text-sm">
            <p className="text-amber">
              Duplicate found: <span className="font-semibold">{duplicate.firstName} {duplicate.lastName}</span> already uses this
              email/phone.
            </p>
            <Link
              href={`/agent/leads/${duplicate.id}`}
              target="_blank"
              className="font-condensed mt-1 inline-block text-[11px] font-bold tracking-wide text-teal-light uppercase hover:underline"
            >
              View Existing Contact →
            </Link>
          </div>
        )}

        <div>
          <label className="font-condensed mb-1 block text-[11px] font-bold tracking-[0.1em] text-muted uppercase">
            Lead type <span className="text-red-light">*</span>
          </label>
          <OptionSelect
            kind="LEAD_TYPE"
            value={leadTypeOption}
            onChange={setLeadTypeOption}
            placeholder="Select lead type…"
          />
        </div>

        <div>
          <label className="font-condensed mb-1 block text-[11px] font-bold tracking-[0.1em] text-muted uppercase">
            Source
          </label>
          <OptionSelect
            kind="LEAD_SOURCE"
            value={sourceOption}
            onChange={setSourceOption}
            placeholder="Select source…"
          />
        </div>

        <div>
          <label className="font-condensed mb-1 block text-[11px] font-bold tracking-[0.1em] text-muted uppercase">
            Tags
          </label>
          <TagCombobox
            tags={tags}
            onAdd={(tag) => setTags((prev) => [...prev, tag])}
            onRemove={(tag) => setTags((prev) => prev.filter((t) => t !== tag))}
          />
        </div>

        <div>
          <label className="font-condensed mb-1 block text-[11px] font-bold tracking-[0.1em] text-muted uppercase">
            Address
          </label>
          <Input
            value={form.address}
            onChange={(e) => setForm({ ...form, address: e.target.value })}
            placeholder="Street address"
          />
        </div>

        <div className="grid grid-cols-3 gap-3">
          <div>
            <label className="font-condensed mb-1 block text-[11px] font-bold tracking-[0.1em] text-muted uppercase">
              City
            </label>
            <Input value={form.city} onChange={(e) => setForm({ ...form, city: e.target.value })} />
          </div>
          <div>
            <label className="font-condensed mb-1 block text-[11px] font-bold tracking-[0.1em] text-muted uppercase">
              State <span className="text-red-light">*</span>
            </label>
            <Input
              value={form.state}
              maxLength={2}
              onChange={(e) => setForm({ ...form, state: e.target.value.toUpperCase() })}
              placeholder="Your state"
            />
          </div>
          <div>
            <label className="font-condensed mb-1 block text-[11px] font-bold tracking-[0.1em] text-muted uppercase">
              Zip
            </label>
            <Input value={form.zip} onChange={(e) => setForm({ ...form, zip: e.target.value })} />
          </div>
        </div>

        <div className="grid grid-cols-2 gap-3">
          <div>
            <label className="font-condensed mb-1 block text-[11px] font-bold tracking-[0.1em] text-muted uppercase">
              County
            </label>
            <Input value={form.county} onChange={(e) => setForm({ ...form, county: e.target.value })} />
          </div>
          <div>
            <label className="font-condensed mb-1 block text-[11px] font-bold tracking-[0.1em] text-muted uppercase">
              Country
            </label>
            <Input value={form.country} onChange={(e) => setForm({ ...form, country: e.target.value })} />
          </div>
        </div>

        <div className="grid grid-cols-2 gap-3">
          <div>
            <label className="font-condensed mb-1 block text-[11px] font-bold tracking-[0.1em] text-muted uppercase">
              Mortgage amount
            </label>
            <Input
              value={form.mortgageAmount}
              onChange={(e) => setForm({ ...form, mortgageAmount: e.target.value })}
            />
          </div>
          <div>
            <label className="font-condensed mb-1 block text-[11px] font-bold tracking-[0.1em] text-muted uppercase">
              Lender
            </label>
            <Input
              value={form.mortgageLender}
              onChange={(e) => setForm({ ...form, mortgageLender: e.target.value })}
            />
          </div>
        </div>

        <div className="grid grid-cols-2 gap-3">
          <div>
            <label className="font-condensed mb-1 block text-[11px] font-bold tracking-[0.1em] text-muted uppercase">
              Employer
            </label>
            <Input value={form.employer} onChange={(e) => setForm({ ...form, employer: e.target.value })} />
          </div>
          <div>
            <label className="font-condensed mb-1 block text-[11px] font-bold tracking-[0.1em] text-muted uppercase">
              Gender
            </label>
            <Input value={form.gender} onChange={(e) => setForm({ ...form, gender: e.target.value })} />
          </div>
        </div>

        <div className="grid grid-cols-2 gap-3">
          <div>
            <label className="font-condensed mb-1 block text-[11px] font-bold tracking-[0.1em] text-muted uppercase">
              Marital Status
            </label>
            <Input
              value={form.maritalStatus}
              onChange={(e) => setForm({ ...form, maritalStatus: e.target.value })}
            />
          </div>
          <div>
            <label className="font-condensed mb-1 block text-[11px] font-bold tracking-[0.1em] text-muted uppercase">
              Military Branch
            </label>
            <Input
              value={form.militaryBranch}
              onChange={(e) => setForm({ ...form, militaryBranch: e.target.value })}
            />
          </div>
        </div>

        <div>
          <label className="font-condensed mb-1 block text-[11px] font-bold tracking-[0.1em] text-muted uppercase">
            Source Notes
          </label>
          <textarea
            value={form.vendorNotes}
            rows={2}
            onChange={(e) => setForm({ ...form, vendorNotes: e.target.value })}
            className="w-full resize-none rounded-lg border-copper-focus-gradient bg-surface2 px-3 py-2.5 text-sm text-foreground placeholder:text-muted focus:outline-none"
          />
        </div>

        <label className="flex items-center gap-2 text-sm text-foreground">
          <input
            type="checkbox"
            checked={form.dndAll}
            onChange={(e) => setForm({ ...form, dndAll: e.target.checked })}
            className="h-4 w-4"
          />
          DND all channels
        </label>

        {error && <p className="text-sm text-red-light">{error}</p>}
      </div>
    </Drawer>
  );
}
