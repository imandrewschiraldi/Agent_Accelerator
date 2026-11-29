import { Prisma } from "@prisma/client";
import { textCondition, dateCondition, numericCondition, selectCondition } from "@/lib/filterOperators";

// Book of Business's own Advanced Filters — same flat AND/OR shape as
// Contacts' FilterGroup (lib/contactFilters.ts), just two separate field
// unions since the Lead phase and Client phase filter two different models.
// Kept here (not in components/) for the same reason contactFilters.ts is:
// the API route needs it without reaching into the component tree.
export type BobLeadFilterField =
  | "status"
  | "state"
  | "city"
  | "age"
  | "employer"
  | "mortgageLender"
  | "mortgageAmount"
  | "createdAt"
  | "updatedAt";

export type BobPolicyFilterField =
  | "carrier"
  | "product"
  | "status"
  | "state"
  | "annualPremium"
  | "monthlyPremium"
  | "commissionAmount"
  | "policyNumber"
  | "beneficiaryName"
  | "beneficiaryRelationship"
  | "effectiveDate"
  | "submittedAt"
  | "issuedAt"
  | "followUpAt";

export type BobFilterCondition<F extends string> = {
  id: string;
  field: F;
  operator: string;
  value: string;
  // Only used by "between" operators (date and numeric) — the range's end.
  value2?: string;
};

export type BobFilterGroup<F extends string> = {
  logic: "AND" | "OR";
  conditions: BobFilterCondition<F>[];
};

const LEAD_TEXT_FIELDS: BobLeadFilterField[] = ["state", "city", "employer", "mortgageLender", "mortgageAmount"];
const LEAD_DATE_FIELDS: BobLeadFilterField[] = ["createdAt", "updatedAt"];

function leadConditionToPrisma(condition: BobFilterCondition<BobLeadFilterField>): Prisma.LeadWhereInput | null {
  const { field, operator, value, value2 } = condition;
  if (field === "status") return selectCondition(field, operator, value) as Prisma.LeadWhereInput | null;
  if (LEAD_TEXT_FIELDS.includes(field)) return textCondition(field, operator, value) as Prisma.LeadWhereInput | null;
  if (LEAD_DATE_FIELDS.includes(field))
    return dateCondition(field, operator, value, value2) as Prisma.LeadWhereInput | null;
  if (field === "age") return numericCondition(field, operator, value, value2) as Prisma.LeadWhereInput | null;
  return null;
}

/** Translates a Lead-phase FilterGroup into a Prisma where clause, or null
 *  if it has no usable conditions — callers merge this onto their own base
 *  where (the current pipeline's leadType + assignedAgentId) instead of
 *  replacing it. */
export function leadFilterGroupToWhere(
  group: BobFilterGroup<BobLeadFilterField> | null | undefined,
): Prisma.LeadWhereInput | null {
  if (!group || group.conditions.length === 0) return null;
  const clauses = group.conditions
    .map(leadConditionToPrisma)
    .filter((c): c is Prisma.LeadWhereInput => c !== null);
  if (clauses.length === 0) return null;
  return group.logic === "OR" ? { OR: clauses } : { AND: clauses };
}

const POLICY_TEXT_FIELDS: BobPolicyFilterField[] = [
  "carrier",
  "product",
  "state",
  "policyNumber",
  "beneficiaryName",
  "beneficiaryRelationship",
];
const POLICY_DATE_FIELDS: BobPolicyFilterField[] = ["effectiveDate", "submittedAt", "issuedAt", "followUpAt"];
const POLICY_NUMERIC_FIELDS: BobPolicyFilterField[] = ["annualPremium", "monthlyPremium", "commissionAmount"];

function policyConditionToPrisma(
  condition: BobFilterCondition<BobPolicyFilterField>,
): Prisma.PolicyWhereInput | null {
  const { field, operator, value, value2 } = condition;
  if (field === "status") return selectCondition(field, operator, value) as Prisma.PolicyWhereInput | null;
  if (POLICY_TEXT_FIELDS.includes(field))
    return textCondition(field, operator, value) as Prisma.PolicyWhereInput | null;
  if (POLICY_DATE_FIELDS.includes(field))
    return dateCondition(field, operator, value, value2) as Prisma.PolicyWhereInput | null;
  if (POLICY_NUMERIC_FIELDS.includes(field))
    return numericCondition(field, operator, value, value2) as Prisma.PolicyWhereInput | null;
  return null;
}

/** Same as leadFilterGroupToWhere, for the Client phase's Policy model. */
export function policyFilterGroupToWhere(
  group: BobFilterGroup<BobPolicyFilterField> | null | undefined,
): Prisma.PolicyWhereInput | null {
  if (!group || group.conditions.length === 0) return null;
  const clauses = group.conditions
    .map(policyConditionToPrisma)
    .filter((c): c is Prisma.PolicyWhereInput => c !== null);
  if (clauses.length === 0) return null;
  return group.logic === "OR" ? { OR: clauses } : { AND: clauses };
}
