"use client";

import { useEffect, useState } from "react";
import { Search } from "lucide-react";
import { Button } from "@/components/ui/Button";
import type { LeadForScript } from "./types";

export type ScriptFieldValues = {
  clientFirstName: string;
  clientLastName: string;
  phone: string;
  email: string;
  beneficiary: string;
  beneficiaryRelationship: string;
  state: string;
};

/** The subset of a Lead row the setup screen needs — whether it came in as
 * the `lead` prop (from a `?leadId=` link) or as one row of a contact
 * search result, both are mapped into fields the same way below. */
type ContactSource = {
  id?: string;
  firstName: string;
  lastName: string;
  phone: string;
  email: string | null;
  state: string;
  beneficiary: string | null;
  beneficiaryRelationship: string | null;
};

const EMPTY_VALUES: ScriptFieldValues = {
  clientFirstName: "",
  clientLastName: "",
  phone: "",
  email: "",
  beneficiary: "",
  beneficiaryRelationship: "",
  state: "",
};

export function fieldsFromContact(contact: ContactSource): ScriptFieldValues {
  return {
    clientFirstName: contact.firstName ?? "",
    clientLastName: contact.lastName ?? "",
    phone: contact.phone ?? "",
    email: contact.email ?? "",
    beneficiary: contact.beneficiary ?? "",
    beneficiaryRelationship: contact.beneficiaryRelationship ?? "",
    state: contact.state ?? "",
  };
}

function autoFilledKeysFromContact(contact: ContactSource | null): Set<keyof ScriptFieldValues> {
  if (!contact) return new Set();
  const keys: (keyof ScriptFieldValues)[] = [];
  if (contact.firstName) keys.push("clientFirstName");
  if (contact.lastName) keys.push("clientLastName");
  if (contact.phone) keys.push("phone");
  if (contact.email) keys.push("email");
  if (contact.state) keys.push("state");
  if (contact.beneficiary) keys.push("beneficiary");
  if (contact.beneficiaryRelationship) keys.push("beneficiaryRelationship");
  return new Set(keys);
}

/** An underlined field, not a boxed input — same editorial, low-chrome
 * treatment throughout this screen instead of fields sitting inside a
 * bordered card. "From contact" is a small dot + caption under the field,
 * not a pill badge competing with the label. */
function Field({
  label,
  value,
  onChange,
  autoFilled,
  placeholder,
}: {
  label: string;
  value: string;
  onChange: (v: string) => void;
  autoFilled: boolean;
  placeholder?: string;
}) {
  return (
    <label className="flex flex-col gap-1.5">
      <span className="text-[11px] font-bold tracking-[0.1em] text-muted uppercase">{label}</span>
      <input
        type="text"
        value={value}
        onChange={(e) => onChange(e.target.value)}
        placeholder={placeholder}
        className="border-0 border-b-[1.5px] border-border bg-transparent px-0 py-1.5 text-[15px] text-foreground outline-none transition-colors focus:border-copper-dim-gradient"
      />
      <span
        className={`flex items-center gap-1.5 text-[10px] font-semibold tracking-[0.04em] uppercase transition-opacity ${
          autoFilled ? "text-copper opacity-100" : "opacity-0"
        }`}
      >
        <span className="h-1 w-1 rounded-full bg-copper" />
        From contact
      </span>
    </label>
  );
}

export function ScriptSetupScreen({
  lead,
  onContinue,
  onSkip,
}: {
  lead: LeadForScript;
  onContinue: (values: ScriptFieldValues) => void;
  onSkip: () => void;
}) {
  const [values, setValues] = useState<ScriptFieldValues>(() => (lead ? fieldsFromContact(lead) : EMPTY_VALUES));
  const [autoFilledFields, setAutoFilledFields] = useState<Set<keyof ScriptFieldValues>>(() =>
    autoFilledKeysFromContact(lead),
  );

  const [query, setQuery] = useState("");
  const [results, setResults] = useState<(ContactSource & { id: string })[]>([]);
  const [searching, setSearching] = useState(false);
  const [showResults, setShowResults] = useState(false);

  useEffect(() => {
    const trimmed = query.trim();
    if (trimmed.length < 2) {
      return;
    }
    let cancelled = false;
    const handle = setTimeout(async () => {
      setSearching(true);
      try {
        const res = await fetch(`/api/agent/leads?q=${encodeURIComponent(trimmed)}`);
        if (cancelled) return;
        if (res.ok) {
          const data = await res.json();
          setResults(data.leads ?? []);
        }
      } finally {
        if (!cancelled) setSearching(false);
      }
    }, 300);
    return () => {
      cancelled = true;
      clearTimeout(handle);
    };
  }, [query]);

  function set<K extends keyof ScriptFieldValues>(key: K, v: string) {
    setValues((prev) => ({ ...prev, [key]: v }));
  }

  function selectContact(contact: ContactSource & { id: string }) {
    setValues(fieldsFromContact(contact));
    setAutoFilledFields(autoFilledKeysFromContact(contact));
    setQuery("");
    setResults([]);
    setShowResults(false);
  }

  const hasAutoFill = autoFilledFields.size > 0;

  return (
    <div className="mx-auto flex max-w-2xl flex-col gap-10 py-12">
      <div className="flex flex-col gap-2">
        <h1 className="text-[28px] font-bold tracking-tight text-foreground">Set up this call</h1>
        <p className="text-[15px] text-muted">
          {hasAutoFill
            ? "Pulled in from this contact — check it over and fill in anything missing."
            : "No contact linked — type in what you've got, search for one, or skip straight to the script."}
        </p>
      </div>

      <div className="flex flex-col gap-7">
        <div className="flex items-center justify-between gap-4">
          <h2 className="text-[11px] font-bold tracking-[0.14em] text-copper uppercase">
            Client details
          </h2>
          <div className="relative w-72">
            <div className="flex items-center gap-2 border-b-[1.5px] border-border pb-1.5 transition-colors focus-within:border-copper-dim-gradient">
              <Search className="h-3.5 w-3.5 shrink-0 text-muted" />
              <input
                type="text"
                value={query}
                onChange={(e) => {
                  setQuery(e.target.value);
                  setShowResults(true);
                }}
                onFocus={() => setShowResults(true)}
                onBlur={() => setTimeout(() => setShowResults(false), 150)}
                placeholder="Search contacts…"
                className="w-full bg-transparent text-[13px] text-foreground outline-none placeholder:text-muted"
              />
            </div>
            {showResults && query.trim().length >= 2 && (
              <div className="absolute top-full right-0 z-10 mt-2 max-h-72 w-80 overflow-y-auto rounded-lg border border-border bg-surface shadow-[0_16px_40px_-12px_rgba(0,0,0,0.6)]">
                {searching && <p className="px-3 py-2.5 text-[13px] text-muted">Searching…</p>}
                {!searching && results.length === 0 && (
                  <p className="px-3 py-2.5 text-[13px] text-muted">No contacts match.</p>
                )}
                {!searching &&
                  results.map((contact) => (
                    <button
                      key={contact.id}
                      type="button"
                      // onMouseDown fires before the input's onBlur, so the
                      // click registers before the dropdown closes itself.
                      onMouseDown={(e) => e.preventDefault()}
                      onClick={() => selectContact(contact)}
                      className="flex w-full flex-col items-start gap-0.5 px-3 py-2.5 text-left transition-colors hover:bg-surface2"
                    >
                      <span className="text-[13px] font-semibold text-foreground">
                        {contact.firstName} {contact.lastName}
                      </span>
                      <span className="text-[11px] text-muted">
                        {contact.phone}
                        {contact.state ? ` · ${contact.state}` : ""}
                      </span>
                    </button>
                  ))}
              </div>
            )}
          </div>
        </div>
        <div className="grid grid-cols-1 gap-x-10 gap-y-7 sm:grid-cols-2">
          <Field
            label="Client first name"
            value={values.clientFirstName}
            onChange={(v) => set("clientFirstName", v)}
            autoFilled={autoFilledFields.has("clientFirstName")}
            placeholder="Client's first name"
          />
          <Field
            label="Client last name"
            value={values.clientLastName}
            onChange={(v) => set("clientLastName", v)}
            autoFilled={autoFilledFields.has("clientLastName")}
            placeholder="Client's last name"
          />
          <Field
            label="Phone"
            value={values.phone}
            onChange={(v) => set("phone", v)}
            autoFilled={autoFilledFields.has("phone")}
            placeholder="(555) 555-5555"
          />
          <Field
            label="Email"
            value={values.email}
            onChange={(v) => set("email", v)}
            autoFilled={autoFilledFields.has("email")}
            placeholder="client@email.com"
          />
          <Field
            label="State"
            value={values.state}
            onChange={(v) => set("state", v)}
            autoFilled={autoFilledFields.has("state")}
          />
          <Field
            label="Beneficiary"
            value={values.beneficiary}
            onChange={(v) => set("beneficiary", v)}
            autoFilled={autoFilledFields.has("beneficiary")}
            placeholder="Beneficiary's name"
          />
          <Field
            label="Beneficiary relationship"
            value={values.beneficiaryRelationship}
            onChange={(v) => set("beneficiaryRelationship", v)}
            autoFilled={autoFilledFields.has("beneficiaryRelationship")}
            placeholder="Spouse, child, etc."
          />
        </div>
      </div>

      <div className="flex items-center justify-end gap-5 border-t border-border pt-7">
        <button
          type="button"
          onClick={onSkip}
          className="font-condensed text-[13px] font-bold tracking-[0.08em] text-muted uppercase transition-colors hover:text-foreground"
        >
          Skip
        </button>
        <Button onClick={() => onContinue(values)}>Continue &rarr;</Button>
      </div>
    </div>
  );
}
