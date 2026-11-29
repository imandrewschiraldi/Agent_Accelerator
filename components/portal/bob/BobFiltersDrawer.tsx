"use client";

import { useEffect, useState } from "react";
import { X, Plus, Trash2 } from "lucide-react";
import { Button } from "@/components/ui/Button";
import { Input, Select } from "@/components/ui/Input";
import { cn } from "@/lib/cn";
import { LEAD_STATUS_LABELS } from "@/lib/leadStatus";
import type { BobFilterCondition, BobFilterGroup, BobLeadFilterField, BobPolicyFilterField } from "@/lib/bobFilters";

// Book of Business's own Advanced Filters drawer — same UI shape as
// Contacts' FiltersDrawer.tsx (field/operator/value rows, a live "N
// matching" counter, Clear All/Apply), just phase-aware: the Lead phase
// filters Lead columns, the Client phase filters Policy columns, since
// they're two different models under the hood (see lib/bobFilters.ts).
type FieldType = "text" | "numeric" | "date" | "select";
type BobField = BobLeadFilterField | BobPolicyFilterField;

const POLICY_STATUS_LABELS: Record<string, string> = {
  SUBMITTED: "Submitted",
  ISSUED: "Issued",
  CHARGEBACK: "Chargeback",
};

type FieldDef = { value: BobField; label: string; category: string; type: FieldType; options?: { value: string; label: string }[] };

const LEAD_FIELD_DEFS: FieldDef[] = [
  {
    value: "status",
    label: "Status",
    category: "Standard Fields",
    type: "select",
    options: Object.entries(LEAD_STATUS_LABELS).map(([value, label]) => ({ value, label })),
  },
  { value: "state", label: "State", category: "Standard Fields", type: "text" },
  { value: "city", label: "City", category: "Standard Fields", type: "text" },
  { value: "age", label: "Age", category: "Standard Fields", type: "numeric" },
  { value: "employer", label: "Employer", category: "Other", type: "text" },
  { value: "mortgageLender", label: "Mortgage Lender", category: "Other", type: "text" },
  { value: "mortgageAmount", label: "Mortgage Amount", category: "Other", type: "text" },
  { value: "createdAt", label: "Created Date", category: "Dates", type: "date" },
  { value: "updatedAt", label: "Last Activity Date", category: "Dates", type: "date" },
];

const CLIENT_FIELD_DEFS: FieldDef[] = [
  { value: "carrier", label: "Carrier", category: "Standard Fields", type: "text" },
  { value: "product", label: "Product", category: "Standard Fields", type: "text" },
  {
    value: "status",
    label: "Status",
    category: "Standard Fields",
    type: "select",
    options: Object.entries(POLICY_STATUS_LABELS).map(([value, label]) => ({ value, label })),
  },
  { value: "state", label: "State", category: "Standard Fields", type: "text" },
  { value: "annualPremium", label: "Annual Premium", category: "Financials", type: "numeric" },
  { value: "monthlyPremium", label: "Monthly Premium", category: "Financials", type: "numeric" },
  { value: "commissionAmount", label: "Commission", category: "Financials", type: "numeric" },
  { value: "policyNumber", label: "Policy #", category: "Other", type: "text" },
  { value: "beneficiaryName", label: "Beneficiary", category: "Other", type: "text" },
  { value: "beneficiaryRelationship", label: "Beneficiary Relationship", category: "Other", type: "text" },
  { value: "effectiveDate", label: "Effective Date", category: "Dates", type: "date" },
  { value: "submittedAt", label: "Submitted Date", category: "Dates", type: "date" },
  { value: "issuedAt", label: "Issued Date", category: "Dates", type: "date" },
  { value: "followUpAt", label: "Follow-Up Date", category: "Dates", type: "date" },
];

const OPERATORS_BY_TYPE: Record<FieldType, { value: string; label: string }[]> = {
  text: [
    { value: "is", label: "is" },
    { value: "isNot", label: "is not" },
    { value: "contains", label: "contains" },
    { value: "doesNotContain", label: "does not contain" },
    { value: "startsWith", label: "starts with" },
    { value: "isEmpty", label: "is empty" },
    { value: "isNotEmpty", label: "is not empty" },
  ],
  select: [
    { value: "is", label: "is" },
    { value: "isNot", label: "is not" },
  ],
  date: [
    { value: "on", label: "on" },
    { value: "before", label: "before" },
    { value: "after", label: "after" },
    { value: "between", label: "between" },
    { value: "today", label: "today" },
    { value: "yesterday", label: "yesterday" },
    { value: "lastNDays", label: "last N days" },
    { value: "nextNDays", label: "next N days" },
    { value: "thisWeek", label: "this week" },
    { value: "thisMonth", label: "this month" },
  ],
  numeric: [
    { value: "equals", label: "equals" },
    { value: "notEquals", label: "not equals" },
    { value: "gt", label: "greater than" },
    { value: "lt", label: "less than" },
    { value: "between", label: "between" },
    { value: "isEmpty", label: "is empty" },
    { value: "isNotEmpty", label: "is not empty" },
  ],
};

const NO_VALUE_OPERATORS = new Set(["isEmpty", "isNotEmpty", "today", "yesterday", "thisWeek", "thisMonth"]);
const RANGE_OPERATORS = new Set(["between"]);
const NUMBER_INPUT_OPERATORS = new Set(["lastNDays", "nextNDays"]);

function newCondition(defaultField: BobField): BobFilterCondition<BobField> {
  return { id: crypto.randomUUID(), field: defaultField, operator: "contains", value: "" };
}

export function BobFiltersDrawer({
  phase,
  leadType,
  initial,
  onClose,
  onApply,
}: {
  phase: "LEAD" | "CLIENT";
  leadType: string;
  initial: BobFilterGroup<BobField>;
  onClose: () => void;
  onApply: (group: BobFilterGroup<BobField>) => void;
}) {
  const fieldDefs = phase === "LEAD" ? LEAD_FIELD_DEFS : CLIENT_FIELD_DEFS;
  const categories = Array.from(new Set(fieldDefs.map((f) => f.category)));
  function fieldDef(field: BobField) {
    return fieldDefs.find((f) => f.value === field) ?? fieldDefs[0];
  }

  const [logic, setLogic] = useState<"AND" | "OR">(initial.logic);
  const [conditions, setConditions] = useState<BobFilterCondition<BobField>[]>(initial.conditions);
  const [count, setCount] = useState<number | null>(null);
  const [counting, setCounting] = useState(false);

  useEffect(() => {
    const t = setTimeout(() => {
      setCounting(true);
      const params = new URLSearchParams({ phase, leadType, countOnly: "true" });
      if (conditions.length > 0) params.set("filters", JSON.stringify({ logic, conditions }));
      fetch(`/api/portal/opportunities?${params.toString()}`)
        .then((res) => res.json())
        .then((data) => setCount(data.total ?? null))
        .finally(() => setCounting(false));
    }, 300);
    return () => clearTimeout(t);
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [phase, leadType, logic, JSON.stringify(conditions)]);

  function updateCondition(id: string, patch: Partial<BobFilterCondition<BobField>>) {
    setConditions((prev) => prev.map((c) => (c.id === id ? { ...c, ...patch } : c)));
  }

  function removeCondition(id: string) {
    setConditions((prev) => prev.filter((c) => c.id !== id));
  }

  return (
    <div className="fixed inset-0 z-50 flex justify-end">
      <div className="absolute inset-0 bg-black/70 backdrop-blur-sm" onClick={onClose} />
      <div className="relative flex h-full w-full max-w-md flex-col border-l border-border bg-surface shadow-[0_0_60px_rgba(0,0,0,0.6)]">
        <div className="flex items-center justify-between border-b border-border px-6 py-4">
          <h2 className="font-condensed text-lg font-extrabold tracking-wide text-white uppercase">More Filters</h2>
          <button
            type="button"
            onClick={onClose}
            aria-label="Close"
            className="flex h-8 w-8 items-center justify-center rounded-full text-muted transition-colors hover:bg-surface2 hover:text-white"
          >
            <X className="h-4.5 w-4.5" />
          </button>
        </div>

        <div className="flex-1 space-y-3 overflow-y-auto p-6">
          {conditions.length > 1 && (
            <div className="flex items-center gap-2 text-sm text-muted">
              Match
              <Select value={logic} onChange={(e) => setLogic(e.target.value as "AND" | "OR")} className="!w-24">
                <option value="AND">ALL</option>
                <option value="OR">ANY</option>
              </Select>
              of the following:
            </div>
          )}

          {conditions.map((condition) => {
            const def = fieldDef(condition.field);
            const operators = OPERATORS_BY_TYPE[def.type];
            const needsRange = RANGE_OPERATORS.has(condition.operator);
            const needsNumber = NUMBER_INPUT_OPERATORS.has(condition.operator);
            const noValue = NO_VALUE_OPERATORS.has(condition.operator);
            const valueInputType = def.type === "date" && !needsNumber ? "date" : needsNumber ? "number" : "text";

            return (
              <div key={condition.id} className="space-y-2 rounded-lg border border-border bg-surface2 p-3">
                <div className="flex items-center gap-2">
                  <Select
                    value={condition.field}
                    onChange={(e) => {
                      const field = e.target.value as BobField;
                      const nextDef = fieldDef(field);
                      updateCondition(condition.id, {
                        field,
                        operator: OPERATORS_BY_TYPE[nextDef.type][0].value,
                        value: "",
                        value2: undefined,
                      });
                    }}
                    className="flex-1"
                  >
                    {categories.map((cat) => (
                      <optgroup key={cat} label={cat}>
                        {fieldDefs
                          .filter((f) => f.category === cat)
                          .map((f) => (
                            <option key={f.value} value={f.value}>
                              {f.label}
                            </option>
                          ))}
                      </optgroup>
                    ))}
                  </Select>
                  <button
                    type="button"
                    onClick={() => removeCondition(condition.id)}
                    className="shrink-0 text-muted hover:text-red-light"
                    aria-label="Remove condition"
                  >
                    <Trash2 className="h-4 w-4" />
                  </button>
                </div>
                <Select
                  value={condition.operator}
                  onChange={(e) => updateCondition(condition.id, { operator: e.target.value, value: "", value2: undefined })}
                >
                  {operators.map((op) => (
                    <option key={op.value} value={op.value}>
                      {op.label}
                    </option>
                  ))}
                </Select>
                {!noValue && !needsRange && def.type === "select" && (
                  <Select value={condition.value} onChange={(e) => updateCondition(condition.id, { value: e.target.value })}>
                    <option value="">Select…</option>
                    {def.options?.map((o) => (
                      <option key={o.value} value={o.value}>
                        {o.label}
                      </option>
                    ))}
                  </Select>
                )}
                {!noValue && !needsRange && def.type !== "select" && (
                  <Input
                    type={valueInputType}
                    value={condition.value}
                    onChange={(e) => updateCondition(condition.id, { value: e.target.value })}
                    placeholder={needsNumber ? "Number of days" : "Value"}
                  />
                )}
                {!noValue && needsRange && (
                  <div className="flex items-center gap-2">
                    <Input
                      type={def.type === "date" ? "date" : "number"}
                      value={condition.value}
                      onChange={(e) => updateCondition(condition.id, { value: e.target.value })}
                      className="flex-1"
                      placeholder="From"
                    />
                    <span className="text-xs text-muted">and</span>
                    <Input
                      type={def.type === "date" ? "date" : "number"}
                      value={condition.value2 ?? ""}
                      onChange={(e) => updateCondition(condition.id, { value2: e.target.value })}
                      className="flex-1"
                      placeholder="To"
                    />
                  </div>
                )}
              </div>
            );
          })}

          <Button
            variant="secondary"
            onClick={() => setConditions((prev) => [...prev, newCondition(fieldDefs[0].value)])}
            className="text-xs"
          >
            <Plus className="mr-1 h-3.5 w-3.5" />
            Add Condition
          </Button>
        </div>

        <div className={cn("space-y-2 border-t border-border p-4")}>
          <p className="text-center text-xs text-muted">
            {counting ? "Counting…" : count !== null ? `Showing ${count.toLocaleString()} matching ${phase === "LEAD" ? "leads" : "clients"}` : ""}
          </p>
          <div className="flex items-center justify-between gap-2">
            <button
              type="button"
              onClick={() => {
                setConditions([]);
                onApply({ logic: "AND", conditions: [] });
              }}
              className="font-condensed text-[11px] font-bold tracking-[0.1em] text-muted uppercase hover:text-foreground"
            >
              Clear All
            </button>
            <Button onClick={() => onApply({ logic, conditions })}>Apply Filters</Button>
          </div>
        </div>
      </div>
    </div>
  );
}
