import { Prisma } from "@prisma/client";
import { textCondition, dateCondition, numericCondition, booleanCondition } from "@/lib/filterOperators";

// Shared between the Contacts page's filter-drawer UI (which builds one of
// these) and the GET /api/agent/leads route (which turns it into a Prisma
// where clause) — kept here rather than in the component tree so the API
// route can import it without reaching into components/. The operator set
// per field mirrors the reference CRM's filter matrix, but conditions stay
// a flat AND/OR list (not nested groups) — a deliberate scope call, not a
// gap: a single agent's own book of leads doesn't need group-of-groups
// boolean logic to be useful.
export type FilterField =
  | "firstName"
  | "lastName"
  | "email"
  | "phone"
  | "state"
  | "source"
  | "city"
  | "createdAt"
  | "updatedAt"
  | "tags"
  | "age"
  | "tobaccoUse"
  | "dndAll"
  | "hasOpenTask"
  | "sourceImportId";

export type FilterCondition = {
  id: string;
  field: FilterField;
  operator: string;
  value: string;
  // Only used by "between" operators (date and numeric) — the range's end.
  value2?: string;
};

export type FilterGroup = {
  logic: "AND" | "OR";
  conditions: FilterCondition[];
};

const TEXT_FIELDS: FilterField[] = ["firstName", "lastName", "email", "state", "source", "city"];
const DATE_FIELDS: FilterField[] = ["createdAt", "updatedAt"];

function conditionToPrisma(condition: FilterCondition): Prisma.LeadWhereInput | null {
  const { field, operator, value, value2 } = condition;

  if (field === "phone") {
    const digits = value.replace(/[^\d]/g, "");
    return digits ? { phone: { contains: digits } } : null;
  }

  if (TEXT_FIELDS.includes(field)) return textCondition(field, operator, value) as Prisma.LeadWhereInput | null;
  if (DATE_FIELDS.includes(field)) return dateCondition(field, operator, value, value2) as Prisma.LeadWhereInput | null;
  if (field === "age") return numericCondition(field, operator, value, value2) as Prisma.LeadWhereInput | null;
  if (field === "tobaccoUse" || field === "dndAll")
    return booleanCondition(field, operator) as Prisma.LeadWhereInput | null;

  if (field === "tags") {
    const tags = value
      .split(",")
      .map((t) => t.trim())
      .filter(Boolean);
    switch (operator) {
      case "is":
        return tags[0] ? { tags: { has: tags[0] } } : null;
      case "isNot":
        return tags[0] ? { NOT: { tags: { has: tags[0] } } } : null;
      case "includesAny":
        return tags.length > 0 ? { tags: { hasSome: tags } } : null;
      case "includesAll":
        return tags.length > 0 ? { AND: tags.map((t) => ({ tags: { has: t } })) } : null;
      case "isEmpty":
        return { tags: { isEmpty: true } };
      case "isNotEmpty":
        return { NOT: { tags: { isEmpty: true } } };
      default:
        return null;
    }
  }

  if (field === "hasOpenTask") {
    return operator === "isTrue"
      ? { tasks: { some: { completed: false } } }
      : { tasks: { none: { completed: false } } };
  }

  // The exact-match batch ID an import's leads all share (see
  // AgentLeadImportForm's "add these to a new smart list" option) — an
  // opaque id, not something to text-search, so just one "is" operator.
  if (field === "sourceImportId") {
    return value.trim() ? { sourceImportId: value.trim() } : null;
  }

  return null;
}

/** Translates a filter-drawer FilterGroup into a Prisma where clause,
 *  or null if it has no usable conditions (e.g. every value field is
 *  still blank) — callers merge this onto their own base where instead of
 *  replacing it. */
export function filterGroupToWhere(group: FilterGroup | null | undefined): Prisma.LeadWhereInput | null {
  if (!group || group.conditions.length === 0) return null;
  const clauses = group.conditions.map(conditionToPrisma).filter((c): c is Prisma.LeadWhereInput => c !== null);
  if (clauses.length === 0) return null;
  return group.logic === "OR" ? { OR: clauses } : { AND: clauses };
}
