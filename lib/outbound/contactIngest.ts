import { createHash } from "crypto";
import { normalizeRowPhones } from "@/lib/outbound/phone";

/** The fixed set of fields Manage's column-mapping UI can point a sheet/
 *  CSV header at — everything else stays in Contact.extra. "phone1"/
 *  "phone2"/"phone3" map to priority 1/2/3 in ContactPhone, not a single
 *  Contact column. */
export const MAPPABLE_FIELDS = [
  "firstName",
  "lastName",
  "phone1",
  "phone2",
  "phone3",
  "dob",
  "age",
  "state",
  "city",
  "zip",
  "address",
  "email",
  "productInterest",
  "coverageAmount",
  "beneficiary",
  "leadSource",
  "leadDate",
  "consent",
] as const;
export type MappableField = (typeof MAPPABLE_FIELDS)[number];

export type ColumnMap = Record<string, MappableField>;

export type IngestedContact = {
  firstName: string;
  lastName: string;
  dob: Date | null;
  age: number | null;
  state: string | null;
  city: string | null;
  zip: string | null;
  address: string | null;
  email: string | null;
  productInterest: string | null;
  coverageAmount: number | null;
  beneficiary: string | null;
  leadSource: string | null;
  leadDate: Date | null;
  consent: string | null;
  extra: Record<string, string>;
  phones: { phoneE164: string; priority: number }[];
  /** Hash of the row's own mapped+extra values — Contact.sheetRowHash,
   *  how re-imports tell "unchanged" from "edited" without a per-column
   *  diff. Not set for a CSV/manual contact (those don't re-sync). */
  rowHash: string;
};

export type IngestResult =
  | { ok: true; contact: IngestedContact }
  | { ok: false; reason: "no_valid_phone" };

function parseDate(raw: string): Date | null {
  if (!raw.trim()) return null;
  const parsed = new Date(raw);
  return Number.isNaN(parsed.getTime()) ? null : parsed;
}

function computeAge(dob: Date | null): number | null {
  if (!dob) return null;
  const now = new Date();
  let age = now.getFullYear() - dob.getFullYear();
  const hasHadBirthdayThisYear =
    now.getMonth() > dob.getMonth() ||
    (now.getMonth() === dob.getMonth() && now.getDate() >= dob.getDate());
  if (!hasHadBirthdayThisYear) age -= 1;
  return age;
}

/** Maps one raw sheet/CSV row into Contact + ContactPhone shape, per the
 *  agent's own column map — the inverse mapping (fieldName -> header) is
 *  built once per call rather than stored, since the map is small and
 *  this only runs per-row during a sync, not per-field. Skips (returns
 *  `ok: false`) a row with no valid phone across all three slots, exactly
 *  per the spec — the caller is the one that counts/logs the skip. */
export function ingestRow(
  rawRow: Record<string, string>,
  columnMap: ColumnMap,
): IngestResult {
  const byField = new Map<MappableField, string>();
  for (const [header, field] of Object.entries(columnMap)) {
    const value = rawRow[header];
    if (value !== undefined) byField.set(field, value);
  }

  const phones = normalizeRowPhones([
    byField.get("phone1"),
    byField.get("phone2"),
    byField.get("phone3"),
  ]);
  if (phones.length === 0) return { ok: false, reason: "no_valid_phone" };

  const dob = byField.has("dob") ? parseDate(byField.get("dob")!) : null;
  const explicitAge = byField.has("age") ? Number(byField.get("age")) : null;
  const age = Number.isFinite(explicitAge) && explicitAge !== null ? explicitAge : computeAge(dob);

  const coverageRaw = byField.get("coverageAmount");
  const coverageAmount = coverageRaw
    ? Number(coverageRaw.replace(/[^0-9.]/g, "")) || null
    : null;

  const mappedHeaders = new Set(Object.keys(columnMap));
  const extra: Record<string, string> = {};
  for (const [header, value] of Object.entries(rawRow)) {
    if (!mappedHeaders.has(header)) extra[header] = value;
  }

  // Hash every raw value (mapped + extra), not just the mapped fields —
  // an edit to a column that only lives in `extra` still needs to count
  // as "changed since last sync."
  const rowHash = createHash("sha256")
    .update(JSON.stringify(rawRow, Object.keys(rawRow).sort()))
    .digest("hex");

  return {
    ok: true,
    contact: {
      firstName: byField.get("firstName")?.trim() || "",
      lastName: byField.get("lastName")?.trim() || "",
      dob,
      age,
      state: byField.get("state")?.trim() || null,
      city: byField.get("city")?.trim() || null,
      zip: byField.get("zip")?.trim() || null,
      address: byField.get("address")?.trim() || null,
      email: byField.get("email")?.trim() || null,
      productInterest: byField.get("productInterest")?.trim() || null,
      coverageAmount,
      beneficiary: byField.get("beneficiary")?.trim() || null,
      leadSource: byField.get("leadSource")?.trim() || null,
      leadDate: byField.has("leadDate") ? parseDate(byField.get("leadDate")!) : null,
      consent: byField.get("consent") ?? null,
      extra,
      phones,
      rowHash,
    },
  };
}

/** Best-effort guess at a column map from the sheet/CSV's own header row —
 *  shown as the Manage page's starting point, always editable after. Not
 *  case/whitespace-sensitive; first match wins for an ambiguous header set. */
export function guessColumnMap(headers: string[]): ColumnMap {
  const guesses: Record<MappableField, string[]> = {
    firstName: ["first name", "firstname", "first"],
    lastName: ["last name", "lastname", "last"],
    phone1: ["phone 1", "phone1", "phone", "cell", "mobile"],
    phone2: ["phone 2", "phone2", "cell 2", "alt phone"],
    phone3: ["phone 3", "phone3"],
    dob: ["dob", "date of birth", "birthdate", "birth date"],
    age: ["age"],
    state: ["state", "st"],
    city: ["city"],
    zip: ["zip", "zip code", "postal code"],
    address: ["address", "street address"],
    email: ["email", "e-mail"],
    productInterest: ["product", "product interest", "line", "lead type"],
    coverageAmount: ["coverage", "coverage amount", "face amount"],
    beneficiary: ["beneficiary"],
    leadSource: ["source", "lead source", "vendor"],
    leadDate: ["lead date", "date received", "received"],
    consent: ["consent", "tcpa consent", "opt in"],
  };
  const map: ColumnMap = {};
  const normalizedHeaders = headers.map((h) => ({ raw: h, norm: h.trim().toLowerCase() }));
  for (const field of MAPPABLE_FIELDS) {
    const candidates = guesses[field];
    const match = normalizedHeaders.find((h) => candidates.includes(h.norm));
    if (match) map[match.raw] = field;
  }
  return map;
}
