"use client";

import { useEffect, useState } from "react";
import { Select, Input } from "@/components/ui/Input";
import type { AgencyOptionKind } from "@prisma/client";

export type AgencyOptionRow = { id: string; label: string; key: string };

/** A single-select dropdown backed by AgencyOption (admin + personal
 *  extensible, see lib/agencyOptions.ts) — the Lead Type and Lead Source
 *  pickers on the Contacts page both use this. Lists every option the
 *  signed-in user can see, plus an inline "+ Add my own" that creates a
 *  new personal option (AgencyOption.isGlobal: false) without leaving the
 *  form, the same way TagCombobox lets an agent add a new tag on the fly.
 *  Returns the whole selected AgencyOption row (or null) rather than a
 *  plain string, since the two callers need different things from it:
 *  AddContactModal checks `option.key` against the built-in LeadType enum
 *  to decide whether to write the legacy `leadType` column or the new
 *  `leadTypeOptionId`, while the Source picker just uses `option.label`. */
export function OptionSelect({
  kind,
  value,
  onChange,
  placeholder = "Select…",
  disabled,
}: {
  kind: AgencyOptionKind;
  value: AgencyOptionRow | null;
  onChange: (option: AgencyOptionRow | null) => void;
  placeholder?: string;
  disabled?: boolean;
}) {
  const [options, setOptions] = useState<AgencyOptionRow[]>([]);
  const [adding, setAdding] = useState(false);
  const [newLabel, setNewLabel] = useState("");

  useEffect(() => {
    fetch(`/api/portal/agency-options?kind=${kind}`)
      .then((res) => res.json())
      .then((data) => setOptions(data.options ?? []))
      .catch(() => {});
  }, [kind]);

  async function createOption() {
    const label = newLabel.trim();
    if (!label) return;
    const res = await fetch("/api/portal/agency-options", {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({ kind, label }),
    });
    if (res.ok) {
      const data = await res.json();
      setOptions((prev) => [...prev, data.option]);
      onChange(data.option);
    }
    setAdding(false);
    setNewLabel("");
  }

  if (adding) {
    return (
      <div className="flex items-center gap-2">
        <Input
          autoFocus
          value={newLabel}
          onChange={(e) => setNewLabel(e.target.value)}
          onKeyDown={(e) => {
            if (e.key === "Enter") {
              e.preventDefault();
              createOption();
            }
            if (e.key === "Escape") setAdding(false);
          }}
          placeholder="New option name"
          className="flex-1"
        />
        <button
          type="button"
          onClick={createOption}
          className="font-condensed shrink-0 text-[11px] font-bold tracking-wide text-teal-light uppercase hover:underline"
        >
          Add
        </button>
        <button
          type="button"
          onClick={() => setAdding(false)}
          className="font-condensed shrink-0 text-[11px] font-bold tracking-wide text-muted uppercase hover:underline"
        >
          Cancel
        </button>
      </div>
    );
  }

  // A caller may pass an initial value whose id isn't a real AgencyOption
  // id yet (e.g. ContactDrawer synthesizing one from a Lead's legacy
  // leadType enum, or from its own free-text `source` column, before this
  // component's own fetch has resolved the matching seeded row) — fall
  // back to matching on `key` (works for LEAD_TYPE, whose built-in keys
  // are the raw enum string) and then on `label` case-insensitively
  // (LEAD_SOURCE's key is a slug, e.g. "facebook-ad", but a Lead's
  // `source` column stores the display label itself, e.g. "Facebook Ad" —
  // key would never match there) — so the select still shows the right
  // option once `options` loads, without the caller needing to know this
  // component's own fetch timing or kind-specific key shape.
  const selectedId =
    value &&
    (options.some((o) => o.id === value.id)
      ? value.id
      : (options.find((o) => o.key === value.key)?.id ??
        options.find((o) => o.label.toLowerCase() === value.label.toLowerCase())?.id ??
        ""));

  return (
    <Select
      value={selectedId ?? ""}
      disabled={disabled}
      onChange={(e) => {
        if (e.target.value === "__add_new__") {
          setAdding(true);
          return;
        }
        onChange(options.find((o) => o.id === e.target.value) ?? null);
      }}
    >
      <option value="">{placeholder}</option>
      {options.map((o) => (
        <option key={o.id} value={o.id}>
          {o.label}
        </option>
      ))}
      <option value="__add_new__">+ Add my own…</option>
    </Select>
  );
}
