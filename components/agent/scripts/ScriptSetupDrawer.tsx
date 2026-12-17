"use client";

import { useEffect, useState } from "react";
import { Search, X } from "lucide-react";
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

/** The subset of a Lead row this drawer needs — whether it's the `lead`
 * prop GuidedScriptPage already resolved from a `?leadId=` link (which
 * skips this drawer entirely, see GuidedScriptPage), or one row of a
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

/** The "set up this call" drawer — a right-side slide-in panel, same
 * chrome as ContactDrawer's (backdrop + sliding panel), not a separate
 * page the agent has to click through before ever seeing the script. It
 * opens over the script view, which is already visible underneath.
 *
 * The caller mounts this only while open (`{setupOpen && <ScriptSetupDrawer
 * .../>}`), the same way ContactDrawer is used — so each open is a fresh
 * mount with a blank form, no reset-on-prop-change effect needed. */
export function ScriptSetupDrawer({
  onClose,
  onContinue,
}: {
  onClose: () => void;
  onContinue: (values: ScriptFieldValues) => void;
}) {
  const [values, setValues] = useState<ScriptFieldValues>(EMPTY_VALUES);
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

  function selectContact(contact: ContactSource) {
    setValues(fieldsFromContact(contact));
    setQuery("");
    setResults([]);
    setShowResults(false);
  }

  return (
    // `absolute`, not `fixed` — the portal page renders inside the main
    // content card (see AppShell's rounded "overlay card" panel), and this
    // should stay confined to that card instead of covering the sidebar
    // and the whole browser viewport. The card's own `overflow-y-auto` +
    // border-radius clips this to match its rounded shape automatically.
    <div className="absolute inset-0 z-50 flex justify-end">
      <div className="absolute inset-0 bg-black/70 backdrop-blur-sm" onClick={onClose} />
      <div className="relative flex h-full w-full max-w-md flex-col overflow-y-auto border-l border-border bg-surface shadow-[0_0_60px_rgba(0,0,0,0.6)]">
        <div className="sticky top-0 z-10 flex items-center justify-between border-b border-border bg-surface px-6 py-4">
          <h2 className="font-condensed text-lg font-extrabold tracking-wide text-white uppercase">Set Up Call</h2>
          <button
            type="button"
            onClick={onClose}
            aria-label="Close"
            className="flex h-8 w-8 items-center justify-center rounded-full text-muted transition-colors hover:bg-surface2 hover:text-white"
          >
            <X className="h-4.5 w-4.5" />
          </button>
        </div>

        <div className="flex flex-1 flex-col gap-7 p-6">
          <div className="relative">
            <div className="flex items-center gap-3 rounded-sm border-[1.5px] border-border bg-surface2/60 px-3 py-2.5 transition-colors focus-within:border-copper-dim-gradient">
              <Search className="h-4 w-4 shrink-0 text-muted" />
              <input
                type="text"
                value={query}
                onChange={(e) => {
                  setQuery(e.target.value);
                  setShowResults(true);
                }}
                onFocus={() => setShowResults(true)}
                onBlur={() => setTimeout(() => setShowResults(false), 150)}
                placeholder="Search by name or phone"
                className="w-full bg-transparent text-[14px] text-foreground outline-none placeholder:text-muted"
                autoFocus
              />
            </div>
            {showResults && query.trim().length >= 2 && (
              <div className="absolute top-full right-0 left-0 z-10 mt-2 max-h-72 overflow-y-auto rounded-sm border border-border bg-background shadow-[0_20px_50px_-12px_rgba(0,0,0,0.7)]">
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

          <div className="flex items-center gap-3 text-[11px] font-bold tracking-[0.1em] text-muted uppercase">
            <span className="h-px flex-1 bg-border" />
            or enter manually
            <span className="h-px flex-1 bg-border" />
          </div>

          <div className="flex flex-col gap-6">
            <div className="grid grid-cols-2 gap-x-6 gap-y-6">
              <Field
                label="First name"
                value={values.clientFirstName}
                onChange={(v) => set("clientFirstName", v)}
                placeholder="Client's first name"
              />
              <Field
                label="Last name"
                value={values.clientLastName}
                onChange={(v) => set("clientLastName", v)}
                placeholder="Client's last name"
              />
            </div>
            <Field label="Phone" value={values.phone} onChange={(v) => set("phone", v)} placeholder="(555) 555-5555" />
            <Field label="Email" value={values.email} onChange={(v) => set("email", v)} placeholder="client@email.com" />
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
        </div>

        <div className="sticky bottom-0 flex items-center justify-between gap-4 border-t border-border bg-surface px-6 py-4">
          <button
            type="button"
            onClick={onClose}
            className="font-condensed text-[13px] font-bold tracking-[0.08em] text-muted uppercase transition-colors hover:text-foreground"
          >
            Skip
          </button>
          <Button onClick={() => onContinue(values)}>Continue &rarr;</Button>
        </div>
      </div>
    </div>
  );
}
