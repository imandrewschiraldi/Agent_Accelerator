"use client";

import { useEffect, useRef, useState } from "react";
import { Search } from "lucide-react";
import { Button } from "@/components/ui/Button";

export type ScriptFieldValues = {
  clientFirstName: string;
  clientLastName: string;
  phone: string;
  email: string;
  beneficiary: string;
  beneficiaryRelationship: string;
  state: string;
};

/** The subset of a Lead row this screen needs — whether it's the `lead`
 * prop GuidedScriptPage already resolved from a `?leadId=` link (which
 * skips this screen entirely, see GuidedScriptPage), or one row of a
 * contact search result below, both map into fields the same way. */
type ContactSource = {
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

function initials(first: string, last: string) {
  return `${first.charAt(0)}${last.charAt(0)}`.toUpperCase() || "?";
}

/** An underlined field, not a boxed input — reserved for the manual-entry
 * fallback below the search, which stays tucked out of sight until an
 * agent actually needs it. */
function Field({
  label,
  value,
  onChange,
  placeholder,
}: {
  label: string;
  value: string;
  onChange: (v: string) => void;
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
    </label>
  );
}

export function ScriptSetupScreen({
  onContinue,
  onSkip,
}: {
  onContinue: (values: ScriptFieldValues) => void;
  onSkip: () => void;
}) {
  const [values, setValues] = useState<ScriptFieldValues>(EMPTY_VALUES);
  const [manualOpen, setManualOpen] = useState(false);

  const [query, setQuery] = useState("");
  const [results, setResults] = useState<(ContactSource & { id: string })[]>([]);
  const [searching, setSearching] = useState(false);
  const [showResults, setShowResults] = useState(false);
  const inputRef = useRef<HTMLInputElement>(null);

  useEffect(() => {
    inputRef.current?.focus();
  }, []);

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

  // A picked contact already has everything this screen would otherwise
  // ask for — go straight into the script with it, the same way landing
  // here from a contact's own "Open Script" link does.
  function selectContact(contact: ContactSource) {
    onContinue(fieldsFromContact(contact));
  }

  return (
    <div className="mx-auto flex max-w-xl flex-col gap-10 py-20">
      <div className="flex flex-col gap-2">
        <h1 className="font-condensed text-[32px] leading-none font-extrabold tracking-tight text-foreground uppercase">
          Who are you calling?
        </h1>
        <p className="text-[15px] text-muted">Search your contacts, or jump straight into a blank script.</p>
      </div>

      <div className="relative">
        <div className="flex items-center gap-3 rounded-lg border-[1.5px] border-border bg-surface/50 px-4 py-3.5 transition-colors focus-within:border-copper-dim-gradient">
          <Search className="h-4.5 w-4.5 shrink-0 text-muted" />
          <input
            ref={inputRef}
            type="text"
            value={query}
            onChange={(e) => {
              setQuery(e.target.value);
              setShowResults(true);
            }}
            onFocus={() => setShowResults(true)}
            onBlur={() => setTimeout(() => setShowResults(false), 150)}
            placeholder="Search by name or phone"
            className="w-full bg-transparent text-[16px] text-foreground outline-none placeholder:text-muted"
          />
        </div>
        {showResults && query.trim().length >= 2 && (
          <div className="absolute top-full right-0 left-0 z-10 mt-2 max-h-80 overflow-y-auto rounded-lg border border-border bg-surface shadow-[0_20px_50px_-12px_rgba(0,0,0,0.7)]">
            {searching && <p className="px-4 py-3 text-[13px] text-muted">Searching…</p>}
            {!searching && results.length === 0 && (
              <p className="px-4 py-3 text-[13px] text-muted">No contacts match “{query.trim()}”.</p>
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
                  className="flex w-full items-center gap-3 px-4 py-3 text-left transition-colors hover:bg-surface2"
                >
                  <span className="flex h-8 w-8 shrink-0 items-center justify-center rounded-full bg-copper/15 text-[11px] font-bold text-copper">
                    {initials(contact.firstName, contact.lastName)}
                  </span>
                  <span className="min-w-0 flex-1">
                    <span className="block truncate text-[14px] font-semibold text-foreground">
                      {contact.firstName} {contact.lastName}
                    </span>
                    <span className="block truncate text-[12px] text-muted">
                      {contact.phone}
                      {contact.state ? ` · ${contact.state}` : ""}
                    </span>
                  </span>
                </button>
              ))}
          </div>
        )}
      </div>

      {!manualOpen && (
        <div className="flex items-center gap-6">
          <button
            type="button"
            onClick={() => setManualOpen(true)}
            className="font-condensed text-[13px] font-bold tracking-[0.08em] text-muted uppercase transition-colors hover:text-foreground"
          >
            Enter details manually
          </button>
          <button
            type="button"
            onClick={onSkip}
            className="font-condensed text-[13px] font-bold tracking-[0.08em] text-muted uppercase transition-colors hover:text-foreground"
          >
            Skip
          </button>
        </div>
      )}

      {manualOpen && (
        <div className="flex flex-col gap-7 border-t border-border pt-8">
          <h2 className="text-[11px] font-bold tracking-[0.14em] text-copper uppercase">Client details</h2>
          <div className="grid grid-cols-1 gap-x-10 gap-y-7 sm:grid-cols-2">
            <Field
              label="Client first name"
              value={values.clientFirstName}
              onChange={(v) => set("clientFirstName", v)}
              placeholder="Client's first name"
            />
            <Field
              label="Client last name"
              value={values.clientLastName}
              onChange={(v) => set("clientLastName", v)}
              placeholder="Client's last name"
            />
            <Field
              label="Phone"
              value={values.phone}
              onChange={(v) => set("phone", v)}
              placeholder="(555) 555-5555"
            />
            <Field
              label="Email"
              value={values.email}
              onChange={(v) => set("email", v)}
              placeholder="client@email.com"
            />
            <Field label="State" value={values.state} onChange={(v) => set("state", v)} />
            <Field
              label="Beneficiary"
              value={values.beneficiary}
              onChange={(v) => set("beneficiary", v)}
              placeholder="Beneficiary's name"
            />
            <Field
              label="Beneficiary relationship"
              value={values.beneficiaryRelationship}
              onChange={(v) => set("beneficiaryRelationship", v)}
              placeholder="Spouse, child, etc."
            />
          </div>
          <div className="flex items-center justify-end gap-5">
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
      )}
    </div>
  );
}
