"use client";

import { useEffect, useRef, useState } from "react";
import { ArrowRight, Search } from "lucide-react";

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

/** One row of the Call Details side panel — label above a bare underline
 * input, stacked. This reads fine here because it's a secondary metadata
 * panel next to the real content, the same role a CRM's side rail plays,
 * not the page's main act. */
function DetailRow({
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
      <span className="text-[10px] font-bold tracking-[0.12em] text-muted uppercase">{label}</span>
      <input
        type="text"
        value={value}
        onChange={(e) => onChange(e.target.value)}
        placeholder={placeholder ?? "—"}
        className="border-0 border-b border-border bg-transparent px-0 py-1 text-[14px] text-foreground outline-none transition-colors focus:border-copper-dim-gradient"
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
  const [fullName, setFullName] = useState("");
  const [editingName, setEditingName] = useState(true);

  const [query, setQuery] = useState("");
  const [results, setResults] = useState<(ContactSource & { id: string })[]>([]);
  const [searching, setSearching] = useState(false);
  const [showResults, setShowResults] = useState(false);
  const searchRef = useRef<HTMLInputElement>(null);
  const nameRef = useRef<HTMLInputElement>(null);

  useEffect(() => {
    searchRef.current?.focus();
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

  function selectContact(contact: ContactSource) {
    const filled = fieldsFromContact(contact);
    setValues(filled);
    setFullName([filled.clientFirstName, filled.clientLastName].filter(Boolean).join(" "));
    setEditingName(false);
    setQuery("");
    setResults([]);
    setShowResults(false);
  }

  function handleContinue() {
    const trimmed = fullName.trim();
    const [first, ...rest] = trimmed.split(/\s+/).filter(Boolean);
    onContinue({
      ...values,
      clientFirstName: first ?? "",
      clientLastName: rest.join(" "),
    });
  }

  const hasName = fullName.trim().length > 0;

  return (
    <div className="mx-auto flex min-h-[calc(100vh-7rem)] max-w-5xl flex-col py-10">
      <h1 className="font-condensed text-[26px] leading-none font-extrabold tracking-tight text-foreground uppercase">
        New call
      </h1>

      <div className="mt-8 flex flex-1 items-stretch divide-x divide-border">
        <div className="flex flex-1 flex-col pr-12">
          <div className="relative">
            <div className="flex items-center gap-3 rounded-sm border-[1.5px] border-border bg-surface/50 px-4 py-3 transition-colors focus-within:border-copper-dim-gradient">
              <Search className="h-4 w-4 shrink-0 text-muted" />
              <input
                ref={searchRef}
                type="text"
                value={query}
                onChange={(e) => {
                  setQuery(e.target.value);
                  setShowResults(true);
                }}
                onFocus={() => setShowResults(true)}
                onBlur={() => setTimeout(() => setShowResults(false), 150)}
                placeholder="Search contacts by name or phone"
                className="w-full bg-transparent text-[15px] text-foreground outline-none placeholder:text-muted"
              />
            </div>
            {showResults && query.trim().length >= 2 && (
              <div className="absolute top-full right-0 left-0 z-10 mt-2 max-h-80 overflow-y-auto rounded-sm border border-border bg-surface shadow-[0_20px_50px_-12px_rgba(0,0,0,0.7)]">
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

          <div className="mt-16 flex flex-1 flex-col justify-start">
            {editingName ? (
              <input
                ref={nameRef}
                type="text"
                value={fullName}
                onChange={(e) => setFullName(e.target.value)}
                onBlur={() => fullName.trim() && setEditingName(false)}
                placeholder="Type the client's name"
                className="w-full border-0 bg-transparent text-[42px] leading-none font-bold text-foreground outline-none placeholder:text-muted/50"
              />
            ) : (
              <button
                type="button"
                onClick={() => {
                  setEditingName(true);
                  requestAnimationFrame(() => nameRef.current?.focus());
                }}
                className="group flex items-center gap-5 text-left"
              >
                <span className="flex h-16 w-16 shrink-0 items-center justify-center rounded-full bg-copper/15 text-xl font-bold text-copper">
                  {initials(values.clientFirstName, values.clientLastName)}
                </span>
                <span>
                  <span className="block text-[42px] leading-none font-bold text-foreground transition-colors group-hover:text-copper">
                    {fullName}
                  </span>
                  {values.phone && <span className="mt-1 block text-[14px] text-muted">{values.phone}</span>}
                </span>
              </button>
            )}
          </div>

          <div className="mt-10 flex flex-col gap-3">
            <button
              type="button"
              onClick={onSkip}
              className="font-condensed self-end text-[12px] font-bold tracking-[0.08em] text-muted uppercase transition-colors hover:text-foreground"
            >
              Skip — I&apos;ll grab it during the call
            </button>
            <button
              type="button"
              onClick={handleContinue}
              disabled={!hasName && !values.phone}
              className="btn-metal-copper font-condensed flex w-full items-center justify-center gap-2 rounded-sm py-5 text-[16px] font-extrabold tracking-[0.1em] uppercase disabled:cursor-not-allowed disabled:opacity-40"
            >
              Continue
              <ArrowRight className="h-4.5 w-4.5" />
            </button>
          </div>
        </div>

        <div className="flex w-72 shrink-0 flex-col gap-6 pl-12">
          <h2 className="text-[11px] font-bold tracking-[0.14em] text-copper uppercase">Call details</h2>
          <DetailRow label="Phone" value={values.phone} onChange={(v) => set("phone", v)} placeholder="(555) 555-5555" />
          <DetailRow label="Email" value={values.email} onChange={(v) => set("email", v)} placeholder="client@email.com" />
          <DetailRow label="State" value={values.state} onChange={(v) => set("state", v)} />
          <DetailRow label="Beneficiary" value={values.beneficiary} onChange={(v) => set("beneficiary", v)} placeholder="Name" />
          <DetailRow
            label="Relationship"
            value={values.beneficiaryRelationship}
            onChange={(v) => set("beneficiaryRelationship", v)}
            placeholder="Spouse, child…"
          />
        </div>
      </div>
    </div>
  );
}
