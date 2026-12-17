"use client";

import { useState } from "react";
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

function initialValues(lead: LeadForScript): ScriptFieldValues {
  return {
    clientFirstName: lead?.firstName ?? "",
    clientLastName: lead?.lastName ?? "",
    phone: lead?.phone ?? "",
    email: lead?.email ?? "",
    beneficiary: lead?.beneficiary ?? "",
    beneficiaryRelationship: lead?.beneficiaryRelationship ?? "",
    state: lead?.state ?? "",
  };
}

function initials(name: string) {
  const parts = name.trim().split(/\s+/);
  if (parts.length === 1) return parts[0].charAt(0).toUpperCase();
  return (parts[0].charAt(0) + parts[parts.length - 1].charAt(0)).toUpperCase();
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
  agentName,
  lead,
  onContinue,
  onSkip,
}: {
  agentName: string;
  lead: LeadForScript;
  onContinue: (values: ScriptFieldValues) => void;
  onSkip: () => void;
}) {
  const [values, setValues] = useState<ScriptFieldValues>(() => initialValues(lead));

  function set<K extends keyof ScriptFieldValues>(key: K, v: string) {
    setValues((prev) => ({ ...prev, [key]: v }));
  }

  return (
    <div className="mx-auto flex max-w-2xl flex-col gap-10 py-12">
      <div className="flex flex-col gap-2">
        <h1 className="text-[28px] font-bold tracking-tight text-foreground">Set up this call</h1>
        <p className="text-[15px] text-muted">
          {lead
            ? "Pulled in from this contact — check it over and fill in anything missing."
            : "No contact linked — type in what you've got, or skip straight to the script."}
        </p>
      </div>

      <div className="flex items-center gap-3 border-b border-border pb-8">
        <div className="flex h-11 w-11 shrink-0 items-center justify-center rounded-full bg-copper/15 text-sm font-bold text-copper">
          {initials(agentName)}
        </div>
        <div>
          <p className="text-[11px] font-bold tracking-[0.1em] text-muted uppercase">
            Calling as
          </p>
          <p className="text-[15px] font-bold text-foreground">{agentName}</p>
        </div>
      </div>

      <div className="flex flex-col gap-7">
        <h2 className="text-[11px] font-bold tracking-[0.14em] text-copper uppercase">
          Client details
        </h2>
        <div className="grid grid-cols-1 gap-x-10 gap-y-7 sm:grid-cols-2">
          <Field
            label="Client first name"
            value={values.clientFirstName}
            onChange={(v) => set("clientFirstName", v)}
            autoFilled={!!lead?.firstName}
            placeholder="Client's first name"
          />
          <Field
            label="Client last name"
            value={values.clientLastName}
            onChange={(v) => set("clientLastName", v)}
            autoFilled={!!lead?.lastName}
            placeholder="Client's last name"
          />
          <Field
            label="Phone"
            value={values.phone}
            onChange={(v) => set("phone", v)}
            autoFilled={!!lead?.phone}
            placeholder="(555) 555-5555"
          />
          <Field
            label="Email"
            value={values.email}
            onChange={(v) => set("email", v)}
            autoFilled={!!lead?.email}
            placeholder="client@email.com"
          />
          <Field
            label="State"
            value={values.state}
            onChange={(v) => set("state", v)}
            autoFilled={!!lead?.state}
          />
          <Field
            label="Beneficiary"
            value={values.beneficiary}
            onChange={(v) => set("beneficiary", v)}
            autoFilled={!!lead?.beneficiary}
            placeholder="Beneficiary's name"
          />
          <Field
            label="Beneficiary relationship"
            value={values.beneficiaryRelationship}
            onChange={(v) => set("beneficiaryRelationship", v)}
            autoFilled={!!lead?.beneficiaryRelationship}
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
