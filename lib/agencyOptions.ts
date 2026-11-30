import type { AgencyOptionKind } from "@prisma/client";
import { LEAD_TYPE_LABELS, isLeadType, type LeadType } from "@/lib/leadType";

export const AGENCY_OPTION_KINDS: AgencyOptionKind[] = ["TAG", "LEAD_TYPE", "LEAD_SOURCE"];

export const MAX_LABEL_LENGTH = 60;

/** Stable slug stored as AgencyOption.key — lowercased, non-alphanumerics
 *  collapsed to single hyphens, trimmed. Two labels that only differ by
 *  case/punctuation resolve to the same key, which POST routes use to
 *  reject near-duplicates (see /api/portal/agency-options). */
export function slugify(label: string) {
  return label
    .trim()
    .toLowerCase()
    .replace(/[^a-z0-9]+/g, "-")
    .replace(/^-+|-+$/g, "");
}

/** Every option a given user should see for one kind: every agency-wide
 *  (isGlobal) row, plus that user's own personal ones — an admin/manager
 *  sees every personal row too (same admin-bypass convention as every
 *  other ownership check in this app), since they're the ones who promote
 *  a personal option to global from the admin screen. */
export function visibilityWhere(kind: AgencyOptionKind, userId: string, isAdminOrManager: boolean) {
  return {
    kind,
    ...(isAdminOrManager ? {} : { OR: [{ isGlobal: true }, { ownerId: userId }] }),
  };
}

type LeadTypeLike = { leadType: string | null; leadTypeOption?: { label: string } | null };

/** The label to actually show for a Lead/Policy's product line — prefers
 *  a custom AgencyOption (kind LEAD_TYPE) when leadTypeOptionId is set,
 *  since that's the only place a type beyond the 7 built-in LeadType enum
 *  values can live (see Lead.leadTypeOptionId's own schema doc comment).
 *  Falls back to the legacy enum's label otherwise — the common case,
 *  completely unchanged for every Lead/Policy using a built-in type. */
export function resolveLeadTypeLabel(record: LeadTypeLike): string | null {
  if (record.leadTypeOption) return record.leadTypeOption.label;
  if (record.leadType && isLeadType(record.leadType)) {
    return LEAD_TYPE_LABELS[record.leadType as LeadType];
  }
  return record.leadType;
}
