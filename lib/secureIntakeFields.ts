import { US_STATES } from "@/lib/usStates";

// Shared by the public intake form (inline validation as the client types)
// and the submit API route (never trust client-side checks alone on an
// unauthenticated endpoint) — one set of rules, not two copies that could
// drift apart.

const VALID_STATE_CODES: Set<string> = new Set(US_STATES.map((s) => s.code));

/** Standard ABA routing-number checksum: 3(d1+d4+d7) + 7(d2+d5+d8) +
 *  1(d3+d6+d9) must be a multiple of 10. Catches the overwhelming majority
 *  of typos/transpositions without needing to call out to a bank-lookup
 *  API for a field this low-stakes. */
function passesAbaChecksum(digits: string) {
  const d = digits.split("").map(Number);
  const sum = 3 * (d[0] + d[3] + d[6]) + 7 * (d[1] + d[4] + d[7]) + 1 * (d[2] + d[5] + d[8]);
  return sum % 10 === 0;
}

export function routingNumberError(value: string): string | null {
  if (!value) return null;
  if (!/^\d{9}$/.test(value)) return "Routing numbers are exactly 9 digits.";
  if (!passesAbaChecksum(value)) return "That doesn't look like a valid routing number — please double-check it.";
  return null;
}

export function accountNumberError(value: string): string | null {
  if (!value) return null;
  if (!/^\d{4,17}$/.test(value)) return "Account numbers are 4–17 digits.";
  return null;
}

export function ssnError(value: string): string | null {
  if (!value) return null;
  if (!/^\d{9}$/.test(value)) return "SSN is exactly 9 digits.";
  return null;
}

export function driversLicenseNumberError(value: string): string | null {
  if (!value) return null;
  if (!/^[A-Za-z0-9]{1,20}$/.test(value)) return "That doesn't look like a valid license number.";
  return null;
}

export function driversLicenseStateError(value: string): string | null {
  if (!value) return null;
  if (!VALID_STATE_CODES.has(value.toUpperCase())) return "Enter a valid 2-letter state code.";
  return null;
}

export function emailFormatError(value: string): string | null {
  if (!value) return null;
  if (!/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(value)) return "Enter a valid email address.";
  return null;
}

export function phoneFormatError(value: string): string | null {
  if (!value) return null;
  if (value.replace(/\D/g, "").length < 10) return "Enter a valid 10-digit phone number.";
  return null;
}
