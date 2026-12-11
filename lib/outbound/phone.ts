// US-centric E.164 normalization — every real-world number this app's
// sheets/CSVs carry is a US/Canada number (NANP), so this doesn't attempt
// general international parsing (no libphonenumber dependency for it).
// Returns null for anything that isn't a plausible 10-digit NANP number
// after stripping formatting, rather than guessing.
export function normalizeToE164(raw: string): string | null {
  const digits = raw.replace(/\D/g, "");
  if (digits.length === 10) return `+1${digits}`;
  if (digits.length === 11 && digits.startsWith("1")) return `+${digits}`;
  return null;
}

/** Normalizes and dedupes a row's own Phone 1/2/3 values, dropping blanks
 *  and invalid numbers and collapsing exact duplicates within the row
 *  (keeping the first occurrence's priority) — a sheet with the same
 *  number copy-pasted into Phone 2 as Phone 1 shouldn't text it twice. */
export function normalizeRowPhones(
  raw: (string | null | undefined)[],
): { phoneE164: string; priority: number }[] {
  const seen = new Set<string>();
  const result: { phoneE164: string; priority: number }[] = [];
  raw.forEach((value, i) => {
    if (!value) return;
    const normalized = normalizeToE164(value);
    if (!normalized || seen.has(normalized)) return;
    seen.add(normalized);
    result.push({ phoneE164: normalized, priority: i + 1 });
  });
  return result;
}
