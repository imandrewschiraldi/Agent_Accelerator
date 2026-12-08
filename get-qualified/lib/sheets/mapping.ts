// Maps a lead sheet's headers onto Get Qualified's contact fields.

export const MAPPED_FIELDS = [
  "business_name",
  "owner_name",
  "first_name",
  "last_name",
  "phone_1",
  "phone_2",
  "phone_3",
  "monthly_revenue",
  "time_in_business",
  "state",
  "notes",
  "consent",
] as const;
export type MappedField = (typeof MAPPED_FIELDS)[number];
export type ColumnMap = Partial<Record<MappedField, string>>;

export const FIELD_LABELS: Record<MappedField, string> = {
  business_name: "Business name",
  owner_name: "Owner name (full)",
  first_name: "Owner first name",
  last_name: "Owner last name",
  phone_1: "Phone 1",
  phone_2: "Phone 2",
  phone_3: "Phone 3",
  monthly_revenue: "Monthly revenue",
  time_in_business: "Time in business",
  state: "State",
  notes: "Notes",
  consent: "Consent / opted in",
};

const SYNONYMS: Record<MappedField, RegExp[]> = {
  business_name: [/^(business|company|dba|legal)\s*(name)?$/, /business\s*name/, /company/, /^dba$/, /merchant/],
  owner_name: [/^(owner|contact|merchant|full)\s*name$/, /^owner$/, /^name$/, /^contact$/],
  first_name: [/^first(\s*name)?$/, /owner\s*first/, /^fname$/],
  last_name: [/^last(\s*name)?$/, /owner\s*last/, /^lname$/],
  phone_1: [/^phone\s*(1|one|#1)?$/, /^(cell|mobile|primary\s*phone|phone\s*number)$/, /phone\s*1/],
  phone_2: [/phone\s*(2|two|#2)/, /^(alt|secondary|business|work|office)\s*phone$/],
  phone_3: [/phone\s*(3|three|#3)/, /^(home|other)\s*phone$/],
  monthly_revenue: [/revenue/, /monthly\s*(sales|deposits|gross)/, /deposits/],
  time_in_business: [/time\s*in\s*business/, /^tib$/, /years?\s*in\s*business/, /start\s*date/, /business\s*age/],
  state: [/^state$/, /^st$/, /province/],
  notes: [/^notes?$/, /comments?/, /remarks?/],
  consent: [/consent/, /opt(ed)?[\s-]*in/, /tcpa/, /permission/],
};

export function normalizeHeader(h: string) {
  return h.toLowerCase().replace(/[_\-.]+/g, " ").replace(/\s+/g, " ").trim();
}

/** Best-guess column map from header names. Agents can override it under Manage. */
export function guessColumnMap(headers: string[]): ColumnMap {
  const map: ColumnMap = {};
  const used = new Set<string>();
  for (const field of MAPPED_FIELDS) {
    for (const pattern of SYNONYMS[field]) {
      const hit = headers.find((h) => !used.has(h) && pattern.test(normalizeHeader(h)));
      if (hit) {
        map[field] = hit;
        used.add(hit);
        break;
      }
    }
  }
  return map;
}

export function isTruthyConsent(value: string | undefined): boolean | null {
  if (value === undefined) return null;
  const v = value.trim().toLowerCase();
  if (!v) return false;
  if (["y", "yes", "true", "1", "x", "opted in", "opt in", "optin", "consented", "granted"].includes(v)) return true;
  if (["n", "no", "false", "0", "opted out", "declined", "dnc"].includes(v)) return false;
  // Anything else (e.g. a timestamp or consent URL) counts as consent recorded.
  return true;
}

export function parseRevenue(value: string | undefined): number | null {
  if (!value) return null;
  const v = value.toLowerCase().replace(/[,$\s]/g, "");
  const m = /^(\d+(?:\.\d+)?)(k|m)?/.exec(v);
  if (!m) return null;
  const n = Number(m[1]) * (m[2] === "k" ? 1_000 : m[2] === "m" ? 1_000_000 : 1);
  return Number.isFinite(n) ? n : null;
}
