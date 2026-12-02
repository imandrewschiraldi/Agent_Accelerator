"use client";

import { useState } from "react";
import { ShieldCheck, Pencil, Landmark, IdCard, User } from "lucide-react";
import {
  routingNumberError,
  accountNumberError,
  ssnError,
  driversLicenseNumberError,
  driversLicenseStateError,
  emailFormatError,
  phoneFormatError,
} from "@/lib/secureIntakeFields";

type ContactValues = {
  firstName: string;
  lastName: string;
  email: string;
  phone: string;
};

type GoldenValues = {
  bankName: string;
  bankRoutingNumber: string;
  bankAccountNumber: string;
  ssn: string;
  driversLicenseNumber: string;
  driversLicenseState: string;
};

type FormValues = ContactValues & GoldenValues;

const EMPTY_GOLDEN: GoldenValues = {
  bankName: "",
  bankRoutingNumber: "",
  bankAccountNumber: "",
  ssn: "",
  driversLicenseNumber: "",
  driversLicenseState: "",
};

const FIELD_LABELS: Record<keyof FormValues, string> = {
  firstName: "First Name",
  lastName: "Last Name",
  email: "Email Address",
  phone: "Phone Number",
  bankName: "Bank Name",
  bankRoutingNumber: "Bank Routing Number",
  bankAccountNumber: "Bank Account Number",
  ssn: "Social Security Number",
  driversLicenseNumber: "Driver's License Number",
  driversLicenseState: "State Issued",
};

// Same format rules the submit API re-checks server-side (lib/secureIntakeFields.ts)
// — checked here too so a typo gets caught before the client ever submits,
// not just rejected afterward.
const FIELD_VALIDATORS: Partial<Record<keyof FormValues, (v: string) => string | null>> = {
  email: emailFormatError,
  phone: phoneFormatError,
  bankRoutingNumber: routingNumberError,
  bankAccountNumber: accountNumberError,
  ssn: ssnError,
  driversLicenseNumber: driversLicenseNumberError,
  driversLicenseState: driversLicenseStateError,
};

// These mask down to stars the moment focus leaves the field — not just on
// the final review screen — so the page visibly "locks" what was just typed
// right away, the way a password field would, rather than leaving sensitive
// digits sitting in plain view on the client's own screen.
const MASKED_ON_BLUR: (keyof FormValues)[] = ["bankRoutingNumber", "bankAccountNumber", "ssn", "driversLicenseNumber"];

function maskValue(value: string) {
  const v = value.trim();
  if (v.length <= 4) return "•".repeat(v.length);
  return "•".repeat(v.length - 4) + v.slice(-4);
}

const inputClass =
  "w-full rounded-lg border border-white/15 bg-white/5 px-3.5 py-2.5 text-[15px] text-white placeholder:text-white/30 focus:border-white/40 focus:outline-none";
const errorInputClass = "border-red-400/60 focus:border-red-400";
const labelClass = "mb-1.5 block text-[11px] font-bold tracking-[0.08em] text-white/60 uppercase";
const sectionLabelClass = "mb-3 flex items-center gap-1.5 text-[11px] font-bold tracking-[0.1em] text-white/40 uppercase";
const stepLabelClass = "mb-3 text-[11px] font-bold tracking-[0.1em] text-white/40 uppercase";

export function SecureIntakeForm({
  token,
  agentName,
  contact,
}: {
  token: string;
  agentName: string;
  contact: ContactValues;
}) {
  const [step, setStep] = useState<"confirm" | "enter" | "review" | "done">("confirm");
  const [contactValues, setContactValues] = useState<ContactValues>(contact);
  const [contactConfirmed, setContactConfirmed] = useState(false);
  const [golden, setGolden] = useState<GoldenValues>(EMPTY_GOLDEN);
  const [touched, setTouched] = useState<Partial<Record<keyof FormValues, boolean>>>({});
  const [focusedField, setFocusedField] = useState<keyof FormValues | null>(null);
  const [submitting, setSubmitting] = useState(false);
  const [error, setError] = useState<string | null>(null);

  const values: FormValues = { ...contactValues, ...golden };

  function set<K extends keyof FormValues>(key: K, value: string) {
    if (key in contactValues) {
      setContactValues((prev) => ({ ...prev, [key]: value }));
    } else {
      setGolden((prev) => ({ ...prev, [key]: value }));
    }
  }

  function fieldError(key: keyof FormValues): string | null {
    const validator = FIELD_VALIDATORS[key];
    return validator ? validator(values[key]) : null;
  }

  function textField(key: keyof FormValues, props: React.InputHTMLAttributes<HTMLInputElement> = {}) {
    const err = touched[key] ? fieldError(key) : null;
    const masked = MASKED_ON_BLUR.includes(key) && focusedField !== key && values[key];
    return (
      <div>
        <label className={labelClass}>{FIELD_LABELS[key]}</label>
        <input
          className={`${inputClass} ${err ? errorInputClass : ""} ${masked ? "font-mono tracking-widest" : ""}`}
          value={masked ? maskValue(values[key]) : values[key]}
          onFocus={() => setFocusedField(key)}
          onBlur={() => {
            setFocusedField(null);
            setTouched((t) => ({ ...t, [key]: true }));
          }}
          {...props}
          onChange={(e) => {
            const raw = e.target.value;
            const next = props.inputMode === "numeric" ? raw.replace(/\D/g, "") : raw;
            set(key, key === "driversLicenseState" ? next.toUpperCase() : next);
          }}
        />
        {err && <p className="mt-1 text-xs text-red-300">{err}</p>}
      </div>
    );
  }

  async function handleSubmit() {
    setSubmitting(true);
    setError(null);
    try {
      const res = await fetch(`/api/secure-info/${token}`, {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify(values),
      });
      if (!res.ok) {
        const data = await res.json().catch(() => null);
        throw new Error(data?.error ?? "Something went wrong. Please try again.");
      }
      setStep("done");
    } catch (err) {
      setError(err instanceof Error ? err.message : "Something went wrong. Please try again.");
    } finally {
      setSubmitting(false);
    }
  }

  if (step === "done") {
    return (
      <div className="text-center">
        <ShieldCheck className="mx-auto mb-3 h-10 w-10 text-white" />
        <p className="font-condensed text-lg font-extrabold tracking-wide text-white uppercase">Information Received</p>
        <p className="mt-2 text-sm text-white/60">
          Thank you, {contactValues.firstName}. Your information has been submitted directly to the application as
          encrypted input, in compliance with industry security and privacy standards. You may now close this page.
        </p>
      </div>
    );
  }

  if (step === "review") {
    const goldenKeys = (Object.keys(golden) as (keyof GoldenValues)[]).filter((k) => golden[k].trim());
    return (
      <div>
        <p className={stepLabelClass}>Step 3 of 3</p>
        <p className="font-condensed mb-1 text-lg font-extrabold tracking-wide text-white uppercase">Review &amp; Confirm</p>
        <p className="mb-5 text-sm text-white/60">Please check the following before submitting, {contactValues.firstName}.</p>

        <div className="mb-6 space-y-3">
          {goldenKeys.map((k) => (
            <div key={k} className="flex items-center justify-between gap-3 border-b border-white/10 pb-2">
              <span className="text-xs text-white/50">{FIELD_LABELS[k]}</span>
              <span className="font-mono text-sm text-white">
                {MASKED_ON_BLUR.includes(k) ? maskValue(golden[k]) : golden[k]}
              </span>
            </div>
          ))}
        </div>

        {error && <p className="mb-4 text-sm text-red-300">{error}</p>}

        <div className="flex gap-2.5">
          <button
            type="button"
            onClick={() => setStep("enter")}
            disabled={submitting}
            className="flex flex-1 items-center justify-center gap-1.5 rounded-lg border border-white/20 py-2.5 text-[13px] font-bold tracking-[0.05em] text-white uppercase transition-colors hover:bg-white/5 disabled:opacity-50"
          >
            <Pencil className="h-3.5 w-3.5" />
            Edit
          </button>
          <button
            type="button"
            onClick={handleSubmit}
            disabled={submitting}
            className="flex-1 rounded-lg bg-white py-2.5 text-[13px] font-bold tracking-[0.05em] text-[#0a1a33] uppercase transition-opacity hover:opacity-90 disabled:opacity-50"
          >
            {submitting ? "Submitting…" : "Submit Securely"}
          </button>
        </div>
      </div>
    );
  }

  if (step === "confirm") {
    const blockingError = (["firstName", "lastName", "email", "phone"] as const).some((k) => fieldError(k));
    const hasNames = contactValues.firstName.trim() && contactValues.lastName.trim();
    return (
      <div>
        <p className={stepLabelClass}>Step 1 of 3</p>
        <p className="font-condensed mb-1 text-lg font-extrabold tracking-wide text-white uppercase">Confirm Your Info</p>
        <p className="mb-6 text-sm text-white/60">
          This secure request was issued by {agentName} as part of your policy&apos;s verification process. Please
          confirm your contact information is accurate before proceeding.
        </p>

        <div className="mb-5">
          <p className={sectionLabelClass}>
            <User className="h-3.5 w-3.5" />
            Contact Information
          </p>
          <div className="space-y-4">
            <div className="grid grid-cols-1 gap-3 sm:grid-cols-2">
              {textField("firstName")}
              {textField("lastName")}
            </div>
            {textField("email", { type: "email", placeholder: "you@example.com" })}
            {textField("phone", { type: "tel", placeholder: "(555) 555-5555" })}
          </div>
        </div>

        <label className="mb-6 flex items-start gap-2.5 text-sm text-white/70">
          <input
            type="checkbox"
            checked={contactConfirmed}
            onChange={(e) => setContactConfirmed(e.target.checked)}
            className="mt-0.5 h-4 w-4 shrink-0 rounded border-white/30 bg-white/5"
          />
          I confirm this information is correct.
        </label>

        <button
          type="button"
          onClick={() => setStep("enter")}
          disabled={!contactConfirmed || !hasNames || blockingError}
          className="w-full rounded-lg bg-white py-2.5 text-[13px] font-bold tracking-[0.05em] text-[#0a1a33] uppercase transition-opacity hover:opacity-90 disabled:opacity-40"
        >
          Continue
        </button>
      </div>
    );
  }

  const hasAnyGoldenValue = Object.values(golden).some((v) => v.trim());
  const goldenBlockingError = (Object.keys(golden) as (keyof GoldenValues)[]).some((k) => fieldError(k));

  return (
    <div>
      <p className={stepLabelClass}>Step 2 of 3</p>
      <p className="font-condensed mb-1 text-lg font-extrabold tracking-wide text-white uppercase">
        Hi {contactValues.firstName}
      </p>
      <p className="mb-6 text-sm text-white/60">
        For your security and to meet carrier verification standards, this information must be entered by you
        directly rather than provided verbally. Your submission is transmitted directly to the application as
        encrypted input, in accordance with industry data protection and privacy standards.
      </p>

      <div className="mb-5">
        <p className={sectionLabelClass}>
          <Landmark className="h-3.5 w-3.5" />
          Banking Information
        </p>
        <div className="space-y-4">
          {textField("bankName")}
          <div className="grid grid-cols-1 gap-3 sm:grid-cols-2">
            {textField("bankRoutingNumber", { inputMode: "numeric", maxLength: 9 })}
            {textField("bankAccountNumber", { inputMode: "numeric", maxLength: 17 })}
          </div>
        </div>
      </div>

      <div className="mb-6">
        <p className={sectionLabelClass}>
          <IdCard className="h-3.5 w-3.5" />
          Identity Information
        </p>
        <div className="space-y-4">
          {textField("ssn", { inputMode: "numeric", maxLength: 9, placeholder: "123456789" })}
          <div className="grid grid-cols-1 gap-3 sm:grid-cols-[1fr_auto]">
            {textField("driversLicenseNumber")}
            <div className="sm:w-24">{textField("driversLicenseState", { maxLength: 2, placeholder: "TX" })}</div>
          </div>
        </div>
      </div>

      <button
        type="button"
        onClick={() => setStep("review")}
        disabled={!hasAnyGoldenValue || goldenBlockingError}
        className="w-full rounded-lg bg-white py-2.5 text-[13px] font-bold tracking-[0.05em] text-[#0a1a33] uppercase transition-opacity hover:opacity-90 disabled:opacity-40"
      >
        Review Before Submitting
      </button>
    </div>
  );
}
