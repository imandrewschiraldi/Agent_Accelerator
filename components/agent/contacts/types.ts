import { LeadStatus } from "@/lib/leadStatus";
import { LeadType } from "@/lib/leadType";
import type { FilterCondition, FilterField, FilterGroup } from "@/lib/contactFilters";
import type { SuitabilityFieldSource } from "@/lib/suitabilityFieldValues";

export type { FilterCondition, FilterField, FilterGroup };

export type PipelineStage = { id: string; name: string; systemKey: string | null };

// One row of the Contacts table — a subset of Lead plus the two relation
// counts the table needs (tasks/notes), not the full detail-page record.
export type ContactRow = SuitabilityFieldSource & {
  id: string;
  firstName: string;
  lastName: string;
  phone: string;
  email: string | null;
  state: string;
  dateOfBirth: string | null;
  age: number | null;
  leadType: LeadType;
  leadTypeOption: { label: string } | null;
  address: string | null;
  mortgageAmount: string | null;
  mortgageLender: string | null;
  // fieldId -> value, flattened server-side from the Lead's own
  // CustomFieldValue rows — keyed by CustomFieldDefinition.id so a
  // toggled "custom:<fieldId>" column (see CUSTOM_COLUMN_PREFIX below)
  // can read straight off the row.
  customFieldValues: Record<string, string | null>;
  status: LeadStatus;
  pipelineStage: PipelineStage | null;
  source: string | null;
  tags: string[];
  createdAt: string;
  updatedAt: string;
  openTaskCount: number;
  nextTaskDueAt: string | null;
};

export type SortConfig = { key: string; dir: "asc" | "desc" } | null;

export type SmartList = {
  id: string;
  name: string;
  filterConditions: FilterGroup;
  visibleColumns: string[];
  sortConfig: SortConfig;
  pageSize: number;
  order: number;
  isGlobal: boolean;
  // Added client-side-visible by the GET route — true only for lists this
  // agent created themselves; a Global list another agent made is visible
  // but not owned, so rename/duplicate/delete/reorder stay locked to them.
  isOwner: boolean;
};

export const ALL_COLUMNS = [
  { key: "name", label: "Contact Name" },
  { key: "phone", label: "Phone" },
  { key: "email", label: "Email" },
  { key: "product", label: "Product" },
  { key: "source", label: "Source" },
  { key: "age", label: "Age" },
  { key: "status", label: "Status" },
  { key: "created", label: "Created" },
  { key: "lastActivity", label: "Last Activity" },
  { key: "tags", label: "Tags" },
  { key: "nextTask", label: "Next Task" },
  { key: "address", label: "Address" },
  { key: "mortgageAmount", label: "Mortgage Amount" },
  { key: "mortgageLender", label: "Mortgage Lender" },
] as const;

// A custom-field column's key, e.g. "custom:cm123abc" — lets the table
// treat an admin-defined field exactly like any other toggleable column
// without ALL_COLUMNS needing to know about it at compile time (the set
// of custom fields is per-agency data, fetched at runtime). The
// `string & {}` half keeps literal autocomplete for the 11 built-ins
// while still accepting any string.
export const CUSTOM_COLUMN_PREFIX = "custom:";
export type ColumnKey = (typeof ALL_COLUMNS)[number]["key"] | (string & {});

export function customColumnKey(fieldId: string): ColumnKey {
  return `${CUSTOM_COLUMN_PREFIX}${fieldId}`;
}

export function customColumnFieldId(key: ColumnKey): string | null {
  return key.startsWith(CUSTOM_COLUMN_PREFIX) ? key.slice(CUSTOM_COLUMN_PREFIX.length) : null;
}

export const DEFAULT_VISIBLE_COLUMNS: ColumnKey[] = [
  "name",
  "phone",
  "product",
  "source",
  "age",
  "status",
  "created",
  "lastActivity",
  "tags",
];

export const EMPTY_FILTER: FilterGroup = { logic: "AND", conditions: [] };
