"use client";

import { useState } from "react";
import { ShieldCheck, Pencil } from "lucide-react";

type FormValues = {
  bankName: string;
  bankRoutingNumber: string;
  bankAccountNumber: string;
  ssn: string;
  driversLicenseNumber: string;
  driversLicenseState: string;
};

const EMPTY: FormValues = {
  bankName: "",
  bankRoutingNumber: "",
  bankAccountNumber: "",
  ssn: "",
  driversLicenseNumber: "",
  driversLicenseState: "",
};

const FIELD_LABELS: Record<keyof FormValues, string> = {
  bankName: "Bank Name",
  bankRoutingNumber: "Bank Routing Number",
  bankAccountNumber: "Bank Account Number",
  ssn: "Social Security Number",
  driversLicenseNumber: "Driver's License Number",
  driversLicenseState: "State Issued",
};

// Bank name / DL state read fine as plain text on the review screen; the
// rest get masked down to their last 4 characters — the familiar "we got
// it, here's proof" convention from real banking/insurance sites — so the
// values the client just typed aren't sitting in full view on their own
// screen once they've had the chance to check them for typos.
const MASKED_FIELDS: (keyof FormValues)[] = ["bankRoutingNumber", "bankAccountNumber", "ssn", "driversLicenseNumber"];

function maskValue(value: string) {
  const digits = value.trim();
  if (digits.length <= 4) return "•".repeat(digits.length);
  return "•".repeat(digits.length - 4) + digits.slice(-4);
}

const inputClass =
  "w-full rounded-lg border border-white/15 bg-white/5 px-3.5 py-2.5 text-[15px] text-white placeholder:text-white/30 focus:border-white/40 focus:outline-none";
const labelClass = "mb-1.5 block text-[11px] font-bold tracking-[0.08em] text-white/60 uppercase";

export function SecureIntakeForm({ token, firstName }: { token: string; firstName: string }) {
  const [step, setStep] = useState<"enter" | "review" | "done">("enter");
  const [values, setValues] = useState<FormValues>(EMPTY);
  const [submitting, setSubmitting] = useState(false);
  const [error, setError] = useState<string | null>(null);

  function set<K extends keyof FormValues>(key: K, value: string) {
    setValues((prev) => ({ ...prev, [key]: value }));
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
          Thanks, {firstName} — your information has been sent directly to your agent. You can close this page.
        </p>
      </div>
    );
  }

  if (step === "review") {
    return (
      <div>
        <p className="font-condensed mb-1 text-lg font-extrabold tracking-wide text-white uppercase">Review &amp; Confirm</p>
        <p className="mb-5 text-sm text-white/60">Please check the following before submitting, {firstName}.</p>

        <div className="mb-6 space-y-3">
          {(Object.keys(values) as (keyof FormValues)[])
            .filter((k) => values[k].trim())
            .map((k) => (
              <div key={k} className="flex items-center justify-between gap-3 border-b border-white/10 pb-2">
                <span className="text-xs text-white/50">{FIELD_LABELS[k]}</span>
                <span className="font-mono text-sm text-white">{MASKED_FIELDS.includes(k) ? maskValue(values[k]) : values[k]}</span>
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

  return (
    <div>
      <p className="font-condensed mb-1 text-lg font-extrabold tracking-wide text-white uppercase">Hi {firstName}</p>
      <p className="mb-5 text-sm text-white/60">
        Your agent asked you to fill this in yourself, rather than read it aloud — it goes directly to them.
      </p>

      <div className="mb-5 space-y-4">
        <div>
          <label className={labelClass}>{FIELD_LABELS.bankName}</label>
          <input className={inputClass} value={values.bankName} onChange={(e) => set("bankName", e.target.value)} />
        </div>
        <div className="grid grid-cols-2 gap-3">
          <div>
            <label className={labelClass}>{FIELD_LABELS.bankRoutingNumber}</label>
            <input
              className={inputClass}
              inputMode="numeric"
              maxLength={9}
              value={values.bankRoutingNumber}
              onChange={(e) => set("bankRoutingNumber", e.target.value.replace(/\D/g, ""))}
            />
          </div>
          <div>
            <label className={labelClass}>{FIELD_LABELS.bankAccountNumber}</label>
            <input
              className={inputClass}
              inputMode="numeric"
              value={values.bankAccountNumber}
              onChange={(e) => set("bankAccountNumber", e.target.value.replace(/\D/g, ""))}
            />
          </div>
        </div>
        <div>
          <label className={labelClass}>{FIELD_LABELS.ssn}</label>
          <input
            className={inputClass}
            inputMode="numeric"
            maxLength={9}
            placeholder="123456789"
            value={values.ssn}
            onChange={(e) => set("ssn", e.target.value.replace(/\D/g, ""))}
          />
        </div>
        <div className="grid grid-cols-[1fr_auto] gap-3">
          <div>
            <label className={labelClass}>{FIELD_LABELS.driversLicenseNumber}</label>
            <input
              className={inputClass}
              value={values.driversLicenseNumber}
              onChange={(e) => set("driversLicenseNumber", e.target.value)}
            />
          </div>
          <div className="w-20">
            <label className={labelClass}>{FIELD_LABELS.driversLicenseState}</label>
            <input
              className={inputClass}
              maxLength={2}
              placeholder="TX"
              value={values.driversLicenseState}
              onChange={(e) => set("driversLicenseState", e.target.value.toUpperCase())}
            />
          </div>
        </div>
      </div>

      <button
        type="button"
        onClick={() => setStep("review")}
        disabled={Object.values(values).every((v) => !v.trim())}
        className="w-full rounded-lg bg-white py-2.5 text-[13px] font-bold tracking-[0.05em] text-[#0a1a33] uppercase transition-opacity hover:opacity-90 disabled:opacity-40"
      >
        Review Before Submitting
      </button>
    </div>
  );
}
