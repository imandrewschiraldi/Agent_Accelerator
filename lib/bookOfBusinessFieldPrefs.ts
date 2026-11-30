// Which extra contact fields show on an opportunity's card/row in Book of
// Business — an agent picks these via "Manage Fields", mirroring
// GoHighLevel's own per-board field picker. Name and Value always show and
// aren't part of this list. Stored per-browser (not per account) since
// it's a display preference, not business data.
import { SUITABILITY_FIELD_OPTIONS } from "./suitabilityFieldValues";

export type BookOfBusinessPhase = "LEAD" | "CLIENT";

export const FIELD_OPTIONS: Record<
  BookOfBusinessPhase,
  { key: string; label: string }[]
> = {
  LEAD: [
    { key: "leadType", label: "Lead Type" },
    { key: "phone", label: "Phone" },
    { key: "dateOfBirth", label: "Date of Birth" },
    { key: "age", label: "Age" },
    { key: "address", label: "Address" },
    { key: "city", label: "City" },
    { key: "state", label: "State" },
    { key: "zip", label: "ZIP Code" },
    { key: "county", label: "County" },
    { key: "country", label: "Country" },
    { key: "employer", label: "Employer" },
    { key: "mortgageLender", label: "Mortgage Lender" },
    { key: "mortgageAmount", label: "Mortgage Amount" },
    ...SUITABILITY_FIELD_OPTIONS,
  ],
  CLIENT: [
    { key: "phone", label: "Phone" },
    { key: "state", label: "State" },
    { key: "carrier", label: "Carrier" },
    { key: "product", label: "Product" },
    { key: "policyNumber", label: "Policy #" },
    { key: "effectiveDate", label: "Effective Date" },
    { key: "monthlyPremium", label: "Monthly Premium" },
    { key: "coverageAmount", label: "Coverage Amount" },
    { key: "beneficiaryName", label: "Beneficiary" },
    { key: "beneficiaryRelationship", label: "Beneficiary Relationship" },
  ],
};

const DEFAULTS: Record<BookOfBusinessPhase, string[]> = {
  LEAD: ["state"],
  CLIENT: ["carrier"],
};

function storageKey(phase: BookOfBusinessPhase) {
  return `bob-card-fields-${phase}`;
}

export function loadFieldPrefs(phase: BookOfBusinessPhase): string[] {
  if (typeof window === "undefined") return DEFAULTS[phase];
  try {
    const raw = window.localStorage.getItem(storageKey(phase));
    if (!raw) return DEFAULTS[phase];
    const parsed = JSON.parse(raw);
    const valid = new Set(FIELD_OPTIONS[phase].map((f) => f.key));
    return Array.isArray(parsed)
      ? parsed.filter((f) => valid.has(f))
      : DEFAULTS[phase];
  } catch {
    return DEFAULTS[phase];
  }
}

export function saveFieldPrefs(phase: BookOfBusinessPhase, fields: string[]) {
  if (typeof window === "undefined") return;
  try {
    window.localStorage.setItem(storageKey(phase), JSON.stringify(fields));
  } catch {
    // Private browsing / storage blocked — the preference just won't persist.
  }
}
