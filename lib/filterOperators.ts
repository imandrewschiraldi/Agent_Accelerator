import { startOfDay, endOfDay, subDays, addDays, startOfWeek, endOfWeek, startOfMonth, endOfMonth } from "date-fns";

// The actual per-operator condition-building logic behind every filter
// drawer in the app (Contacts' lib/contactFilters.ts, Book of Business's
// lib/bobFilters.ts) — split out here because it's genuinely model-agnostic:
// each function just builds a `{ [field]: ... }` shaped Prisma where clause
// fragment, which is structurally valid for any model that actually has a
// column of that name and type, whether that's Lead, Policy, or anything
// else a future filter drawer gets built for. Callers own the field-name-to-
// field-type dispatch (which fields on THEIR model are text/date/numeric/
// boolean) and cast the return value to their own model's WhereInput type.
export type WhereFragment = Record<string, unknown>;

export function textCondition(field: string, operator: string, value: string): WhereFragment | null {
  const trimmed = value.trim();
  switch (operator) {
    case "is":
      return trimmed ? { [field]: { equals: trimmed, mode: "insensitive" } } : null;
    case "isNot":
      return trimmed ? { NOT: { [field]: { equals: trimmed, mode: "insensitive" } } } : null;
    case "contains":
      return trimmed ? { [field]: { contains: trimmed, mode: "insensitive" } } : null;
    case "doesNotContain":
      return trimmed ? { NOT: { [field]: { contains: trimmed, mode: "insensitive" } } } : null;
    case "startsWith":
      return trimmed ? { [field]: { startsWith: trimmed, mode: "insensitive" } } : null;
    case "isEmpty":
      return { OR: [{ [field]: null }, { [field]: "" }] };
    case "isNotEmpty":
      return { AND: [{ [field]: { not: null } }, { [field]: { not: "" } }] };
    default:
      return null;
  }
}

export function relativeDateRange(operator: string, value: string): { gte?: Date; lte?: Date } | null {
  const now = new Date();
  switch (operator) {
    case "today":
      return { gte: startOfDay(now), lte: endOfDay(now) };
    case "yesterday": {
      const y = subDays(now, 1);
      return { gte: startOfDay(y), lte: endOfDay(y) };
    }
    case "lastNDays": {
      const n = Number(value);
      if (!Number.isFinite(n) || n <= 0) return null;
      return { gte: startOfDay(subDays(now, n)), lte: endOfDay(now) };
    }
    case "nextNDays": {
      const n = Number(value);
      if (!Number.isFinite(n) || n <= 0) return null;
      return { gte: startOfDay(now), lte: endOfDay(addDays(now, n)) };
    }
    case "thisWeek":
      return { gte: startOfWeek(now), lte: endOfWeek(now) };
    case "thisMonth":
      return { gte: startOfMonth(now), lte: endOfMonth(now) };
    default:
      return null;
  }
}

export function dateCondition(field: string, operator: string, value: string, value2?: string): WhereFragment | null {
  const relative = relativeDateRange(operator, value);
  if (relative) return { [field]: relative };

  switch (operator) {
    case "on": {
      const d = new Date(value);
      if (!value || Number.isNaN(d.getTime())) return null;
      return { [field]: { gte: startOfDay(d), lte: endOfDay(d) } };
    }
    case "before": {
      const d = new Date(value);
      if (!value || Number.isNaN(d.getTime())) return null;
      return { [field]: { lt: startOfDay(d) } };
    }
    case "after": {
      const d = new Date(value);
      if (!value || Number.isNaN(d.getTime())) return null;
      return { [field]: { gt: endOfDay(d) } };
    }
    case "between": {
      const start = new Date(value);
      const end = new Date(value2 ?? "");
      if (!value || !value2 || Number.isNaN(start.getTime()) || Number.isNaN(end.getTime())) return null;
      return { [field]: { gte: startOfDay(start), lte: endOfDay(end) } };
    }
    default:
      return null;
  }
}

export function numericCondition(field: string, operator: string, value: string, value2?: string): WhereFragment | null {
  switch (operator) {
    case "isEmpty":
      return { [field]: null };
    case "isNotEmpty":
      return { [field]: { not: null } };
    default: {
      const n = Number(value);
      if (!value || Number.isNaN(n)) return null;
      switch (operator) {
        case "equals":
          return { [field]: n };
        case "notEquals":
          return { NOT: { [field]: n } };
        case "gt":
          return { [field]: { gt: n } };
        case "lt":
          return { [field]: { lt: n } };
        case "between": {
          const n2 = Number(value2);
          if (!value2 || Number.isNaN(n2)) return null;
          return { [field]: { gte: Math.min(n, n2), lte: Math.max(n, n2) } };
        }
        default:
          return null;
      }
    }
  }
}

export function booleanCondition(field: string, operator: string): WhereFragment | null {
  if (operator === "isTrue") return { [field]: true };
  if (operator === "isFalse") return { OR: [{ [field]: false }, { [field]: null }] };
  return null;
}

// For an enum column (Lead.status, Policy.status, ...) — Prisma enums only
// support exact equality/negation, never contains/startsWith/insensitive
// mode the way a plain text column does, so this is deliberately its own
// condition type rather than reusing textCondition against one of these.
export function selectCondition(field: string, operator: string, value: string): WhereFragment | null {
  if (!value) return null;
  if (operator === "is") return { [field]: value };
  if (operator === "isNot") return { NOT: { [field]: value } };
  return null;
}
