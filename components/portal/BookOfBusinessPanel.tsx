"use client";

import { useEffect, useLayoutEffect, useMemo, useRef, useState } from "react";
import { useRouter } from "next/navigation";
import Link from "next/link";
import {
  ArrowUpDown,
  BarChart3,
  CalendarClock,
  CheckSquare,
  ChevronLeft,
  ChevronRight,
  Download,
  Filter,
  FilePlus2,
  LayoutGrid,
  List as ListIcon,
  MessageSquare,
  Phone as PhoneIcon,
  Plus,
  Search,
  SearchX,
  Settings2,
  StickyNote,
  Tag as TagIcon,
  Trash2,
  X,
} from "lucide-react";
import {
  DndContext,
  PointerSensor,
  TouchSensor,
  useDraggable,
  useDroppable,
  useSensor,
  useSensors,
  type DragEndEvent,
} from "@dnd-kit/core";
import { Button } from "@/components/ui/Button";
import { Input, Select } from "@/components/ui/Input";
import { Modal } from "@/components/ui/Modal";
import { cn } from "@/lib/cn";
import { LEAD_TYPES, LEAD_TYPE_LABELS, isLeadType, type LeadType } from "@/lib/leadType";
import { resolveLeadTypeLabel } from "@/lib/agencyOptions";
import {
  FIELD_OPTIONS,
  loadFieldPrefs,
  saveFieldPrefs,
  type BookOfBusinessPhase,
} from "@/lib/bookOfBusinessFieldPrefs";
import { AddOpportunityForm } from "@/components/portal/AddOpportunityForm";
import { BulkTaskModal } from "@/components/agent/contacts/ContactsPage";
import { BookAppointmentForm } from "@/components/portal/BookAppointmentForm";
import {
  PolicySubmitForm,
  type SubmittedPolicy,
  type CarrierWithPlans,
} from "@/components/portal/PolicySubmitForm";
import { PolicyEditForm } from "@/components/portal/PolicyEditForm";
import { CarrierLogo } from "@/components/portal/CarrierLogo";
import { BobFiltersDrawer } from "@/components/portal/bob/BobFiltersDrawer";
import { PipelineAnalyticsPanel } from "@/components/portal/bob/PipelineAnalyticsPanel";
import type { BobFilterGroup, BobLeadFilterField, BobPolicyFilterField } from "@/lib/bobFilters";
import { useClickOutside } from "@/lib/useClickOutside";
import { SUITABILITY_FIELD_VALUES, type SuitabilityFieldSource } from "@/lib/suitabilityFieldValues";
import { Skeleton } from "@/components/ui/Skeleton";

type BobField = BobLeadFilterField | BobPolicyFilterField;
const EMPTY_BOB_FILTER: BobFilterGroup<BobField> = { logic: "AND", conditions: [] };

type BobSmartList = {
  id: string;
  name: string;
  filterConditions: BobFilterGroup<BobField>;
  visibleColumns: string[];
  sortConfig: { key: string; dir: SortDir } | null;
  pageSize: number;
  isOwner: boolean;
  isGlobal: boolean;
};

// Every Lead-phase opportunity carries this flat standard value — leads
// don't have a real dollar amount the way a submitted policy does, but a
// pipeline still needs one to total up per column, same as GoHighLevel's
// own boards always show a Value on every card regardless of stage.
const DEFAULT_LEAD_VALUE = 1200;

type Phase = "LEAD" | "CLIENT";
type ViewMode = "board" | "list" | "analytics";

// Remembers which pipeline (phase + lead type) was last selected, per
// browser — without this, reloading the page always snapped back to the
// first pipeline in the list instead of wherever the viewer actually was.
const PIPELINE_STORAGE_KEY = "bob-last-pipeline";

function loadStoredPipeline(): { phase: Phase; leadType: LeadType } | null {
  if (typeof window === "undefined") return null;
  try {
    const raw = window.localStorage.getItem(PIPELINE_STORAGE_KEY);
    if (!raw) return null;
    const parsed = JSON.parse(raw);
    if (
      (parsed?.phase === "LEAD" || parsed?.phase === "CLIENT") &&
      isLeadType(parsed?.leadType)
    ) {
      return { phase: parsed.phase, leadType: parsed.leadType };
    }
    return null;
  } catch {
    return null;
  }
}

function saveStoredPipeline(phase: Phase, leadType: LeadType) {
  if (typeof window === "undefined") return;
  try {
    window.localStorage.setItem(
      PIPELINE_STORAGE_KEY,
      JSON.stringify({ phase, leadType }),
    );
  } catch {
    // Private browsing / storage blocked — the preference just won't persist.
  }
}

type Stage = {
  id: string;
  phase: Phase;
  name: string;
  order: number;
  systemKey: string | null;
  isLostStage: boolean;
};

type OpportunityLead = SuitabilityFieldSource & {
  id: string;
  firstName: string;
  lastName: string;
  phone: string;
  state: string;
  status: string;
  pipelineStageId: string | null;
  assignedAgent: { name: string } | null;
  dateOfBirth: string | null;
  createdAt: string;
  leadType: LeadType;
  leadTypeOption: { label: string } | null;
  address: string | null;
  city: string | null;
  county: string | null;
  country: string | null;
  zip: string | null;
  age: number | null;
  employer: string | null;
  mortgageLender: string | null;
  mortgageAmount: string | null;
  tags: string[];
  _count: { notes: number; tasks: number };
};

function leadAge(lead: OpportunityLead): string | null {
  if (lead.dateOfBirth) {
    const diffMs = Date.now() - new Date(lead.dateOfBirth).getTime();
    return String(Math.floor(diffMs / (365.25 * 24 * 60 * 60 * 1000)));
  }
  return lead.age != null ? String(lead.age) : null;
}

// One value-getter per toggleable field in FIELD_OPTIONS.LEAD (see
// lib/bookOfBusinessFieldPrefs.ts) — shared by LeadCard's compact line and
// the list view's own columns below, so adding a field only ever means
// adding it in two places (there and here) instead of four.
const LEAD_FIELD_VALUES: Record<
  string,
  (lead: OpportunityLead) => string | null
> = {
  leadType: (lead) => resolveLeadTypeLabel(lead),
  phone: (lead) => lead.phone || null,
  dateOfBirth: (lead) =>
    lead.dateOfBirth ? new Date(lead.dateOfBirth).toLocaleDateString() : null,
  age: leadAge,
  address: (lead) => lead.address,
  city: (lead) => lead.city,
  state: (lead) => lead.state || null,
  zip: (lead) => lead.zip,
  county: (lead) => lead.county,
  country: (lead) => lead.country,
  employer: (lead) => lead.employer,
  mortgageLender: (lead) => lead.mortgageLender,
  mortgageAmount: (lead) => lead.mortgageAmount,
  ...SUITABILITY_FIELD_VALUES,
};

type OpportunityPolicy = SubmittedPolicy & {
  pipelineStageId: string | null;
  leadType: LeadType | null;
  notes?: string | null;
  followUpAt?: string | null;
};

// What "Search Opportunities" actually checks — name plus the other fields
// someone would realistically type into a quick search bar (a phone number
// read off a call log, a policy number off a carrier statement, a street
// address), not just the contact/client name.
function matchesQuickSearch(
  item: OpportunityLead | OpportunityPolicy,
  phase: Phase,
  query: string,
): boolean {
  const haystacks =
    phase === "LEAD"
      ? [
          `${(item as OpportunityLead).firstName} ${(item as OpportunityLead).lastName}`,
          (item as OpportunityLead).phone,
          (item as OpportunityLead).address,
        ]
      : [
          (item as OpportunityPolicy).clientName,
          (item as OpportunityPolicy).clientPhone,
          (item as OpportunityPolicy).policyNumber,
        ];
  return haystacks.some((v) => !!v && v.toLowerCase().includes(query));
}

function formatCurrency(value: string | number) {
  return Number(value).toLocaleString("en-US", {
    style: "currency",
    currency: "USD",
    maximumFractionDigits: 0,
  });
}

function initials(name: string | null | undefined): string {
  if (!name) return "—";
  const parts = name.trim().split(/\s+/);
  return ((parts[0]?.[0] ?? "") + (parts[1]?.[0] ?? "")).toUpperCase() || "—";
}

// The small circular initials badge GoHighLevel shows on every opportunity
// card — the assigned owner, not the contact (every card an agent's own
// Book of Business shows is already their own lead/client, so this reads
// the same way GHL's does: "who's on this").
function OwnerAvatar({ name }: { name: string | null | undefined }) {
  return (
    <span className="flex h-6 w-6 shrink-0 items-center justify-center rounded-full bg-copper-dim text-[10px] font-bold text-black">
      {initials(name)}
    </span>
  );
}

// The bottom icon row on a GHL opportunity card — always the same six
// icons in the same order (call, chat, tags, notes, tasks, calendar), not
// shown-only-when-nonzero. Call/chat/calendar stay disabled placeholders
// (no dialer/SMS/calendar-link integration exists yet, matching the
// Contacts page's own identically-reasoned "coming soon" icons); tags and
// notes carry a live count badge once there's at least one, same as GHL's
// own cards only badge the icons that have something to show.
function CardIconRow({
  tagCount,
  noteCount,
  taskCount,
}: {
  tagCount: number;
  noteCount: number;
  taskCount: number;
}) {
  return (
    <div className="mt-2 flex items-center gap-3 border-t border-border/60 pt-2 text-muted">
      <span title="Call (coming soon)" aria-disabled="true" className="cursor-not-allowed opacity-40">
        <PhoneIcon className="h-3.5 w-3.5" />
      </span>
      <span title="SMS (coming soon)" aria-disabled="true" className="cursor-not-allowed opacity-40">
        <MessageSquare className="h-3.5 w-3.5" />
      </span>
      <span className="flex items-center gap-0.5" title={`${tagCount} tag${tagCount === 1 ? "" : "s"}`}>
        <TagIcon className="h-3.5 w-3.5" />
        {tagCount > 0 && <span className="text-[10px] font-bold">{tagCount}</span>}
      </span>
      <span className="flex items-center gap-0.5" title={`${noteCount} note${noteCount === 1 ? "" : "s"}`}>
        <StickyNote className="h-3.5 w-3.5" />
        {noteCount > 0 && <span className="text-[10px] font-bold">{noteCount}</span>}
      </span>
      <span
        className="flex items-center gap-0.5"
        title={`${taskCount} open task${taskCount === 1 ? "" : "s"}`}
      >
        <CheckSquare className="h-3.5 w-3.5" />
        {taskCount > 0 && <span className="text-[10px] font-bold">{taskCount}</span>}
      </span>
      <span title="Calendar (coming soon)" aria-disabled="true" className="cursor-not-allowed opacity-40">
        <CalendarClock className="h-3.5 w-3.5" />
      </span>
    </div>
  );
}

// Value-getters for the Client list's newer toggleable columns only —
// Phone/State/Carrier stay the hand-written columns they already were
// (Carrier in particular is always shown, a fixed column like Name/Value,
// not actually gated by its own FIELD_OPTIONS.CLIENT entry — that entry
// only ever drove PolicyCard's board-view summary line). Keeping those
// three as-is avoids touching already-working behavior; this map only
// covers the real Policy fields added to FIELD_OPTIONS.CLIENT this round.
const POLICY_EXTRA_FIELD_VALUES: Record<
  string,
  (p: OpportunityPolicy) => string | null
> = {
  product: (p) => p.product,
  policyNumber: (p) => p.policyNumber ?? null,
  effectiveDate: (p) =>
    p.effectiveDate ? new Date(p.effectiveDate).toLocaleDateString() : null,
  monthlyPremium: (p) =>
    p.monthlyPremium ? formatCurrency(p.monthlyPremium) : null,
  coverageAmount: (p) =>
    p.coverageAmount ? formatCurrency(p.coverageAmount) : null,
  beneficiaryName: (p) => p.beneficiaryName ?? null,
  beneficiaryRelationship: (p) => p.beneficiaryRelationship ?? null,
};

type SortDir = "asc" | "desc";

function policyDate(p: OpportunityPolicy): number {
  return new Date(
    p.status === "ISSUED" && p.issuedAt ? p.issuedAt : p.submittedAt,
  ).getTime();
}

// One sort-value getter per sortable Client-list column — a plain string or
// number so the generic comparator below never needs to know what column
// it's comparing.
const POLICY_SORT_VALUES: Record<
  string,
  (p: OpportunityPolicy) => string | number
> = {
  clientName: (p) => p.clientName.toLowerCase(),
  annualPremium: (p) => Number(p.annualPremium),
  carrier: (p) => p.carrier.toLowerCase(),
  commissionAmount: (p) => Number(p.commissionAmount ?? 0),
  state: (p) => p.state ?? "",
  phone: (p) => p.clientPhone ?? "",
  product: (p) => (p.product ?? "").toLowerCase(),
  policyNumber: (p) => p.policyNumber ?? "",
  effectiveDate: (p) => (p.effectiveDate ? new Date(p.effectiveDate).getTime() : 0),
  monthlyPremium: (p) => Number(p.monthlyPremium ?? 0),
  beneficiaryName: (p) => (p.beneficiaryName ?? "").toLowerCase(),
  beneficiaryRelationship: (p) => (p.beneficiaryRelationship ?? "").toLowerCase(),
  date: policyDate,
};

const LEAD_SORT_VALUES: Record<
  string,
  (lead: OpportunityLead) => string | number
> = {
  name: (lead) => `${lead.firstName} ${lead.lastName}`.toLowerCase(),
  createdAt: (lead) => new Date(lead.createdAt).getTime(),
  ...Object.fromEntries(
    Object.entries(LEAD_FIELD_VALUES).map(([key, getValue]) => [
      key,
      (lead: OpportunityLead) => (getValue(lead) ?? "").toLowerCase(),
    ]),
  ),
};

function sortItems<T>(
  items: T[],
  sortValues: Record<string, (item: T) => string | number>,
  sortKey: string,
  sortDir: SortDir,
): T[] {
  const getValue = sortValues[sortKey];
  if (!getValue) return items;
  const sorted = [...items].sort((a, b) => {
    const va = getValue(a);
    const vb = getValue(b);
    const cmp =
      typeof va === "number" && typeof vb === "number"
        ? va - vb
        : String(va).localeCompare(String(vb));
    return sortDir === "asc" ? cmp : -cmp;
  });
  return sorted;
}

function SortableTh({
  label,
  sortKey,
  activeSortKey,
  sortDir,
  onSort,
}: {
  label: string;
  sortKey: string;
  activeSortKey: string;
  sortDir: SortDir;
  onSort: (key: string) => void;
}) {
  const active = activeSortKey === sortKey;
  return (
    <th className="px-4 py-3">
      <button
        type="button"
        onClick={() => onSort(sortKey)}
        className={cn(
          "flex items-center gap-1 hover:text-foreground",
          active && "text-foreground",
        )}
      >
        {label}
        <span className="text-[9px]">
          {active ? (sortDir === "asc" ? "▲" : "▼") : ""}
        </span>
      </button>
    </th>
  );
}

// Quick-access equivalent of clicking a column header (see SortableTh) —
// just the fixed, always-present columns, not the per-toggled-custom-field
// ones, mirroring how the Contacts page's own Sort popover only lists its
// fixed SORTABLE_COLUMNS too.
const BOB_SORT_OPTIONS: Record<Phase, { key: string; label: string }[]> = {
  LEAD: [
    { key: "name", label: "Name" },
    { key: "createdAt", label: "Created" },
  ],
  CLIENT: [
    { key: "clientName", label: "Client" },
    { key: "annualPremium", label: "Value" },
    { key: "carrier", label: "Carrier" },
    { key: "commissionAmount", label: "Commission" },
    { key: "date", label: "Date" },
  ],
};

function BobSortPopover({
  phase,
  sortKey,
  sortDir,
  onSort,
  onClear,
}: {
  phase: Phase;
  sortKey: string;
  sortDir: SortDir;
  onSort: (key: string) => void;
  onClear: () => void;
}) {
  const options = BOB_SORT_OPTIONS[phase];
  const defaultKey = phase === "LEAD" ? "createdAt" : "date";
  const isDefault = sortKey === defaultKey && sortDir === "desc";
  return (
    <div className="absolute top-full left-0 z-20 mt-1 w-56 space-y-1 rounded-lg border border-border bg-surface p-3 shadow-xl">
      <p className="font-condensed mb-1.5 text-[10px] font-bold tracking-[0.1em] text-muted uppercase">Sort By</p>
      {options.map((opt) => {
        const active = sortKey === opt.key;
        return (
          <button
            key={opt.key}
            type="button"
            onClick={() => onSort(opt.key)}
            className={cn(
              "flex w-full items-center justify-between rounded px-2 py-1.5 text-left text-sm hover:bg-surface2",
              active ? "text-foreground" : "text-muted",
            )}
          >
            {opt.label}
            {active && <span className="metal-copper-text">{sortDir === "asc" ? "↑" : "↓"}</span>}
          </button>
        );
      })}
      {!isDefault && (
        <button
          type="button"
          onClick={onClear}
          className="font-condensed mt-1 w-full rounded px-2 py-1.5 text-left text-[11px] font-bold tracking-wide text-muted uppercase hover:text-foreground"
        >
          Clear Sort
        </button>
      )}
    </div>
  );
}

const PAGE_SIZE_OPTIONS = [20, 50, 100];

// Mirrors the Contacts page's own pagination bar exactly (same layout,
// same page-size buttons) so the two list views feel like one product.
function PaginationBar({
  total,
  page,
  pageSize,
  pageCount,
  onPageChange,
  onPageSizeChange,
  noun,
}: {
  total: number;
  page: number;
  pageSize: number;
  pageCount: number;
  onPageChange: (page: number) => void;
  onPageSizeChange: (size: number) => void;
  noun: string;
}) {
  const rangeStart = total === 0 ? 0 : page * pageSize + 1;
  const rangeEnd = Math.min(total, (page + 1) * pageSize);
  return (
    <div className="mt-3 flex flex-wrap items-center justify-between gap-3 text-sm text-muted">
      <span>
        Showing {rangeStart}–{rangeEnd} of {total.toLocaleString()} {noun}
      </span>
      <div className="flex items-center gap-3">
        <div className="flex items-center gap-1.5">
          Show:
          {PAGE_SIZE_OPTIONS.map((size) => (
            <button
              key={size}
              onClick={() => onPageSizeChange(size)}
              className={cn(
                "rounded px-2 py-1 text-xs font-bold",
                pageSize === size ? "bg-copper text-black" : "text-muted hover:text-foreground",
              )}
            >
              {size}
            </button>
          ))}
        </div>
        <button
          disabled={page === 0}
          onClick={() => onPageChange(Math.max(0, page - 1))}
          className="flex h-7 w-7 items-center justify-center rounded-full border border-border disabled:opacity-30"
        >
          <ChevronLeft className="h-4 w-4" />
        </button>
        <span>
          Page {page + 1} of {pageCount}
        </span>
        <button
          disabled={page >= pageCount - 1}
          onClick={() => onPageChange(Math.min(pageCount - 1, page + 1))}
          className="flex h-7 w-7 items-center justify-center rounded-full border border-border disabled:opacity-30"
        >
          <ChevronRight className="h-4 w-4" />
        </button>
      </div>
    </div>
  );
}

function LeadCard({
  lead,
  fields,
  onOpen,
}: {
  lead: OpportunityLead;
  fields: string[];
  onOpen?: () => void;
}) {
  const { attributes, listeners, setNodeRef, transform, isDragging } =
    useDraggable({ id: lead.id });
  const style = transform
    ? {
        transform: `translate3d(${transform.x}px, ${transform.y}px, 0)`,
        zIndex: 10,
      }
    : undefined;
  const name = `${lead.firstName} ${lead.lastName}`.trim();

  return (
    <div
      ref={setNodeRef}
      style={style}
      {...attributes}
      {...listeners}
      onClick={onOpen}
      className={cn(
        "cursor-grab touch-none rounded-lg border border-border bg-black/15 p-3 shadow-sm transition-shadow hover:shadow-md active:cursor-grabbing",
        isDragging && "opacity-40",
      )}
    >
      <div className="flex items-start justify-between gap-2">
        <p className="truncate text-sm font-bold text-white">{name}</p>
        <span className="flex shrink-0 items-center gap-1.5">
          <PhoneIcon className="h-3.5 w-3.5 text-copper" />
          <OwnerAvatar name={lead.assignedAgent?.name} />
        </span>
      </div>
      <p className="mt-1 text-sm font-semibold text-foreground">
        {formatCurrency(DEFAULT_LEAD_VALUE)}
      </p>
      {(() => {
        const values = FIELD_OPTIONS.LEAD.filter((f) => fields.includes(f.key))
          .map((f) => LEAD_FIELD_VALUES[f.key]?.(lead))
          .filter((v): v is string => !!v);
        return (
          values.length > 0 && (
            <p className="mt-1.5 truncate text-xs text-muted">
              {values.join(" · ")}
            </p>
          )
        );
      })()}
      <CardIconRow
        tagCount={lead.tags?.length ?? 0}
        noteCount={lead._count?.notes ?? 0}
        taskCount={lead._count?.tasks ?? 0}
      />
    </div>
  );
}

function PolicyCard({
  policy,
  fields,
  onOpen,
}: {
  policy: OpportunityPolicy;
  fields: string[];
  onOpen: () => void;
}) {
  const { attributes, listeners, setNodeRef, transform, isDragging } =
    useDraggable({ id: policy.id });
  const style = transform
    ? {
        transform: `translate3d(${transform.x}px, ${transform.y}px, 0)`,
        zIndex: 10,
      }
    : undefined;
  const hasFollowUp = Boolean(policy.followUpAt);
  const hasNotes = Boolean(policy.notes?.trim());

  return (
    <div
      ref={setNodeRef}
      style={style}
      {...attributes}
      {...listeners}
      onClick={onOpen}
      className={cn(
        "cursor-grab touch-none rounded-lg border border-border bg-black/15 p-3 shadow-sm transition-shadow hover:shadow-md active:cursor-grabbing",
        isDragging && "opacity-40",
      )}
    >
      <div className="flex items-start justify-between gap-2">
        <p className="truncate text-sm font-bold text-white">{policy.clientName}</p>
        <span className="flex shrink-0 items-center gap-1.5">
          <PhoneIcon className="h-3.5 w-3.5 text-copper" />
          <OwnerAvatar name={policy.agent?.name} />
        </span>
      </div>
      <p className="mt-1 text-sm font-semibold text-foreground">
        {formatCurrency(policy.annualPremium)}
      </p>
      {(fields.includes("phone") ||
        fields.includes("state") ||
        fields.includes("carrier")) && (
        <p className="mt-1.5 truncate text-xs text-muted">
          {[
            fields.includes("carrier") && policy.carrier,
            fields.includes("state") && policy.state,
            fields.includes("phone") && policy.clientPhone,
          ]
            .filter(Boolean)
            .join(" · ")}
        </p>
      )}
      {(hasNotes || hasFollowUp) && (
        <p className="mt-1.5 flex items-center gap-1 text-[11px] font-semibold text-copper">
          {hasFollowUp ? (
            <CalendarClock className="h-3.5 w-3.5" />
          ) : (
            <StickyNote className="h-3.5 w-3.5" />
          )}
          {hasFollowUp
            ? new Date(policy.followUpAt!).toLocaleDateString(undefined, {
                month: "short",
                day: "numeric",
              })
            : "Notes"}
        </p>
      )}
    </div>
  );
}

// GHL renders a trailing number in a stage's own name (e.g. a stage an
// agency literally named "Contact 2") as a separate small badge chip next
// to the text rather than as part of the plain title — this does nothing
// for a stage name with no trailing number (all of ours, today), but keeps
// a renamed stage matching GHL's own rendering the moment an admin names
// one that way.
function splitStageName(name: string): { label: string; badge: string | null } {
  const match = name.match(/^(.*\S)\s+(\d+)$/);
  if (!match) return { label: name, badge: null };
  return { label: match[1], badge: match[2] };
}

function StageTitle({ name }: { name: string }) {
  const { label, badge } = splitStageName(name);
  return (
    <>
      {label}
      {badge && (
        <span className="font-condensed ml-1.5 inline-flex items-center justify-center rounded bg-copper/25 px-1.5 py-0.5 align-middle text-[10px] font-extrabold text-copper normal-case">
          {badge}
        </span>
      )}
    </>
  );
}

const DEFAULT_COLUMN_WIDTH = 288; // px — matches the old fixed w-72
const MIN_COLUMN_WIDTH = 220;
const MAX_COLUMN_WIDTH = 520;
// Remembers a resized board column width per browser, the same way
// PIPELINE_STORAGE_KEY remembers the selected pipeline — without this,
// every reload snapped back to DEFAULT_COLUMN_WIDTH even though dragging
// to resize is otherwise fully persisted-feeling.
const COLUMN_WIDTH_STORAGE_KEY = "bob-column-width";

function loadStoredColumnWidth(): number {
  if (typeof window === "undefined") return DEFAULT_COLUMN_WIDTH;
  try {
    const raw = window.localStorage.getItem(COLUMN_WIDTH_STORAGE_KEY);
    const parsed = raw ? Number(raw) : NaN;
    if (Number.isFinite(parsed) && parsed >= MIN_COLUMN_WIDTH && parsed <= MAX_COLUMN_WIDTH) {
      return parsed;
    }
    return DEFAULT_COLUMN_WIDTH;
  } catch {
    return DEFAULT_COLUMN_WIDTH;
  }
}

function saveStoredColumnWidth(width: number) {
  if (typeof window === "undefined") return;
  try {
    window.localStorage.setItem(COLUMN_WIDTH_STORAGE_KEY, String(width));
  } catch {
    // Private browsing / storage blocked — the preference just won't persist.
  }
}

/** The draggable strip straddling a column's right border — same
 *  affordance GoHighLevel's own board uses ("hover in between stages to
 *  resize"): no visible line or tooltip of its own, just an invisible hit
 *  area centered on the border between the two columns that swaps in the
 *  browser's native col-resize (double-headed arrow) cursor on hover, and
 *  drags that column's own width directly (columns don't share space with
 *  each other — the board just scrolls horizontally — so resizing one
 *  never affects its neighbors). */
function ColumnResizeHandle({
  onResize,
}: {
  onResize: (deltaX: number) => void;
}) {
  function handlePointerDown(e: React.PointerEvent) {
    e.preventDefault();
    e.stopPropagation();
    let lastX = e.clientX;
    document.body.style.cursor = "col-resize";
    document.body.style.userSelect = "none";

    function handleMove(ev: PointerEvent) {
      const delta = ev.clientX - lastX;
      lastX = ev.clientX;
      if (delta !== 0) onResize(delta);
    }
    function handleUp() {
      document.body.style.cursor = "";
      document.body.style.userSelect = "";
      window.removeEventListener("pointermove", handleMove);
      window.removeEventListener("pointerup", handleUp);
    }
    window.addEventListener("pointermove", handleMove);
    window.addEventListener("pointerup", handleUp);
  }

  return (
    <div
      onPointerDown={handlePointerDown}
      className="absolute top-0 -right-1 bottom-0 z-10 w-2 cursor-col-resize touch-none"
    />
  );
}

function BoardColumn({
  stage,
  count,
  totalValue,
  collapsed,
  onToggleCollapsed,
  width,
  onResize,
  children,
}: {
  stage: Stage;
  count: number;
  totalValue: string | null;
  collapsed: boolean;
  onToggleCollapsed: () => void;
  width: number;
  onResize: (deltaX: number) => void;
  children: React.ReactNode;
}) {
  const { setNodeRef, isOver } = useDroppable({ id: stage.id });

  if (collapsed) {
    return (
      <div
        ref={setNodeRef}
        className={cn(
          "flex w-10 shrink-0 snap-start flex-col items-center pt-2.5 transition-colors",
          isOver && "bg-surface2/50",
        )}
      >
        <button
          type="button"
          onClick={onToggleCollapsed}
          aria-label={`Expand ${stage.name}`}
          title={`Expand ${stage.name}`}
          className="text-muted hover:text-foreground"
        >
          <ChevronRight className="h-4 w-4" />
        </button>
        <h3
          className="font-condensed mt-3 truncate text-xs font-extrabold tracking-[0.08em] text-white uppercase [writing-mode:vertical-rl]"
        >
          <StageTitle name={stage.name} />
        </h3>
        <span className="font-condensed mt-2 shrink-0 rounded-full bg-surface2 px-1.5 py-0.5 text-[10px] font-bold text-muted">
          {count}
        </span>
      </div>
    );
  }

  return (
    <div
      ref={setNodeRef}
      style={{ width }}
      className={cn(
        "relative flex shrink-0 snap-start flex-col pr-3 transition-colors",
        isOver && "bg-surface2/50",
      )}
    >
      <ColumnResizeHandle onResize={onResize} />
      <div className="mb-2 flex items-start justify-between gap-2 rounded-lg bg-surface2 px-2.5 py-2.5">
        <div className="min-w-0">
          <h3 className="font-condensed truncate text-xs font-extrabold tracking-[0.08em] text-white uppercase">
            <StageTitle name={stage.name} />
          </h3>
          <p className="mt-0.5 text-[11px] font-semibold text-muted">
            {count} opportunit{count === 1 ? "y" : "ies"}
            {totalValue && <> &nbsp; {totalValue}</>}
          </p>
        </div>
        <button
          type="button"
          onClick={onToggleCollapsed}
          aria-label={`Collapse ${stage.name}`}
          title={`Collapse ${stage.name}`}
          className="mt-0.5 shrink-0 text-muted hover:text-foreground"
        >
          <ChevronLeft className="h-4 w-4" />
        </button>
      </div>
      <div className="flex min-h-[48px] flex-1 flex-col gap-2 rounded-lg bg-surface2 px-2.5 pt-1 pb-2.5">
        {children}
      </div>
    </div>
  );
}

/** Replaces the whole board's columns when nothing currently matches — same
 *  as GoHighLevel's own board, which drops the per-column card areas for one
 *  centered "nothing here" panel the moment every stage comes up empty,
 *  whether that's because filters/search exclude everything or because the
 *  pipeline genuinely has nothing in it yet. The stage header row above it
 *  still renders normally (see the board view below), each one correctly
 *  showing "0 opportunities" — this just replaces what would otherwise be a
 *  wall of empty card areas underneath. */
function BoardEmptyState({
  onUpdateFilters,
  onClearFilters,
}: {
  onUpdateFilters: () => void;
  onClearFilters: () => void;
}) {
  return (
    <div className="flex flex-col items-center gap-3 py-20 text-center">
      <div className="flex h-16 w-16 items-center justify-center rounded-full bg-surface2">
        <SearchX className="h-7 w-7 text-muted" />
      </div>
      <div>
        <p className="font-condensed text-sm font-extrabold text-white uppercase">
          No opportunities match the current filters
        </p>
        <p className="mt-1 text-sm text-muted">
          Try updating or clearing your filters to find opportunities.
        </p>
      </div>
      <div className="mt-1 flex items-center gap-2">
        <Button variant="primary" onClick={onUpdateFilters}>
          <Filter className="h-3.5 w-3.5" />
          Update filters
        </Button>
        <Button variant="ghost" onClick={onClearFilters}>
          <X className="h-3.5 w-3.5" />
          Clear filters
        </Button>
      </div>
    </div>
  );
}

export function BookOfBusinessPanel({ isAgent }: { isAgent: boolean }) {
  const [phase, setPhase] = useState<Phase>(
    () => loadStoredPipeline()?.phase ?? "LEAD",
  );
  const [leadType, setLeadType] = useState<LeadType>(
    () => loadStoredPipeline()?.leadType ?? LEAD_TYPES[0],
  );
  const [view, setView] = useState<ViewMode>("board");
  const [collapsedStages, setCollapsedStages] = useState<Set<string>>(new Set());
  // One shared width for every stage column on this board — dragging any
  // one column's resize handle widens or narrows all of them together
  // (matching GoHighLevel, which doesn't let individual columns drift to
  // different widths), not just the column being dragged.
  const [columnWidth, setColumnWidth] = useState(loadStoredColumnWidth);
  function resizeColumns(deltaX: number) {
    setColumnWidth((current) => {
      const next = Math.min(MAX_COLUMN_WIDTH, Math.max(MIN_COLUMN_WIDTH, current + deltaX));
      saveStoredColumnWidth(next);
      return next;
    });
  }
  // Stretches the board's columns (and the empty-state panel) down to the
  // bottom of the page instead of stopping as soon as their content ends —
  // measured rather than a fixed CSS height, since how much vertical space
  // is actually left depends on the sidebar/toolbar chrome above it, which
  // itself shifts with view/selection state (e.g. the bulk-action banner).
  const boardRowRef = useRef<HTMLDivElement>(null);
  const [boardMinHeight, setBoardMinHeight] = useState<number>();
  useLayoutEffect(() => {
    function measure() {
      if (!boardRowRef.current) return;
      const top = boardRowRef.current.getBoundingClientRect().top;
      setBoardMinHeight(Math.max(240, window.innerHeight - top - 24));
    }
    measure();
    window.addEventListener("resize", measure);
    return () => window.removeEventListener("resize", measure);
  });
  const [stages, setStages] = useState<Stage[]>([]);
  const [leads, setLeads] = useState<OpportunityLead[]>([]);
  const [policies, setPolicies] = useState<OpportunityPolicy[]>([]);
  const [counts, setCounts] = useState<
    Record<string, { LEAD: number; CLIENT: number }>
  >({});
  const [loading, setLoading] = useState(true);
  const [loadError, setLoadError] = useState<string | null>(null);
  // Set when the pipeline has more matching records than the server will
  // return in one response (see LIST_CAP in opportunities/route.ts) — a
  // book that's grown into the tens of thousands, so the board/list only
  // shows the most recently updated slice rather than everything.
  const [truncatedTotal, setTruncatedTotal] = useState<number | null>(null);
  const [showAddForm, setShowAddForm] = useState(false);
  const [editingPolicy, setEditingPolicy] = useState<OpportunityPolicy | null>(
    null,
  );
  const [showManageFields, setShowManageFields] = useState(false);
  const [fields, setFields] = useState<string[]>([]);
  const [carriers, setCarriers] = useState<CarrierWithPlans[]>([]);
  const [updatingId, setUpdatingId] = useState<string | null>(null);
  const [deletingId, setDeletingId] = useState<string | null>(null);
  const [search, setSearch] = useState("");
  // List-view-only — the board view still shows every item across its
  // columns (pagination doesn't make sense for a Kanban board, which needs
  // the full set to group into columns), so these only affect the table
  // rendered when view === "list".
  const [sortKey, setSortKey] = useState("date");
  const [sortDir, setSortDir] = useState<SortDir>("desc");
  const [page, setPage] = useState(0);
  const [pageSize, setPageSize] = useState(20);
  // Advanced Filters + Smart Lists — server-side (unlike search above),
  // since the filter conditions need an actual Prisma where clause (see
  // lib/bobFilters.ts), not just a name-contains check over what's already
  // loaded.
  const [filterGroup, setFilterGroup] = useState<BobFilterGroup<BobField>>(EMPTY_BOB_FILTER);
  const [showFilters, setShowFilters] = useState(false);
  const [showSort, setShowSort] = useState(false);
  const sortPopoverRef = useRef<HTMLDivElement>(null);
  useClickOutside(sortPopoverRef, showSort, () => setShowSort(false));
  const [smartLists, setSmartLists] = useState<BobSmartList[]>([]);
  const [activeSmartListId, setActiveSmartListId] = useState<string | null>(null);
  const [showAddSmartList, setShowAddSmartList] = useState(false);
  const [newSmartListName, setNewSmartListName] = useState("");
  const [savingSmartList, setSavingSmartList] = useState(false);
  // List-view checkbox selection, for the bulk action bar + CSV export.
  // Unlike the Contacts page, there's no server-side "select all N
  // matching" mode — the full filtered set is already loaded client-side
  // (see loadOpportunities above), so "select everything matching" just
  // selects every id already in sortedLeads/sortedPolicies below.
  const [selectedIds, setSelectedIds] = useState<Set<string>>(new Set());
  const [bulkActing, setBulkActing] = useState(false);
  const [bulkTaskPrompt, setBulkTaskPrompt] = useState(false);
  // Set instead of ever patching a Lead straight to a "Sold" stage — see
  // isSoldStage below.
  const [soldLeadPrompt, setSoldLeadPrompt] = useState<OpportunityLead | null>(
    null,
  );
  // Set instead of ever patching a Lead straight to the Appointment Booked
  // stage — see isAppointmentStage above.
  const [appointmentPrompt, setAppointmentPrompt] = useState<{
    lead: OpportunityLead;
    targetStageId: string;
  } | null>(null);
  const [bookingAppointment, setBookingAppointment] = useState(false);
  const [appointmentError, setAppointmentError] = useState<string | null>(null);
  // Set instead of ever patching straight onto an admin-marked "Lost" stage
  // — see isLostStage above. `ids` covers both the single-record (board
  // drag, list dropdown) and bulk-move cases with one shape.
  const [lostReasonPrompt, setLostReasonPrompt] = useState<{
    kind: "lead" | "policy" | "bulk";
    ids: string[];
    targetStageId: string;
  } | null>(null);
  const [lostReason, setLostReason] = useState("");
  const [savingLostReason, setSavingLostReason] = useState(false);

  const router = useRouter();
  const sensors = useSensors(
    useSensor(PointerSensor, { activationConstraint: { distance: 6 } }),
    useSensor(TouchSensor),
  );

  function loadCounts() {
    fetch("/api/portal/opportunities/counts")
      .then((res) => (res.ok ? res.json() : { counts: {} }))
      .then((data) => setCounts(data.counts ?? {}))
      .catch(() => setCounts({}));
  }

  // Every one of these takes an optional override for the phase/leadType/
  // filters it'd otherwise read off current state — not needed by the
  // "refresh after some mutation" call sites sprinkled through this file
  // (they just want the current view reloaded, so they call these bare),
  // but needed by onPipelineChange below, which calls them in the same tick
  // it calls setPhase/setLeadType — React hasn't re-rendered with the new
  // values yet at that point, so reading `phase`/`leadType` state directly
  // would still see the OLD pipeline for this one fetch.
  function loadStages(overridePhase?: Phase) {
    fetch(`/api/portal/pipeline-stages?phase=${overridePhase ?? phase}`)
      .then((res) => res.json())
      .then((data) => setStages(data.stages ?? []));
  }

  function loadOpportunities(overrides?: { phase?: Phase; leadType?: LeadType; filters?: BobFilterGroup<BobField> }) {
    const p = overrides?.phase ?? phase;
    const lt = overrides?.leadType ?? leadType;
    const filters = overrides?.filters ?? filterGroup;
    setLoading(true);
    setLoadError(null);
    const params = new URLSearchParams({ phase: p, leadType: lt });
    if (filters.conditions.length > 0) params.set("filters", JSON.stringify(filters));
    fetch(`/api/portal/opportunities?${params.toString()}`)
      .then((res) => (res.ok ? res.json() : Promise.reject(res)))
      .then((data) => {
        if (p === "LEAD") setLeads(data.leads ?? []);
        else setPolicies(data.policies ?? []);
        setTruncatedTotal(data.truncated ? data.total : null);
      })
      .catch(() => {
        setLeads([]);
        setPolicies([]);
        setLoadError("Failed to load this pipeline — try again in a moment.");
      })
      .finally(() => setLoading(false));
  }

  function loadSmartLists(overridePhase?: Phase) {
    const scope = (overridePhase ?? phase) === "LEAD" ? "BOB_LEAD" : "BOB_CLIENT";
    fetch(`/api/agent/smart-lists?scope=${scope}`)
      .then((res) => (res.ok ? res.json() : { smartLists: [] }))
      .then((data) => setSmartLists(data.smartLists ?? []))
      .catch(() => setSmartLists([]));
  }

  // Mount-only — every later transition (switching pipelines, applying
  // filters, switching smart lists) is a plain event handler that calls
  // these loaders directly with the values it already has in hand, not
  // something effects need to watch for.
  useEffect(() => {
    function init() {
      loadCounts();
      fetch("/api/portal/carrier-plans")
        .then((res) => (res.ok ? res.json() : { carriers: [] }))
        .then((data) => setCarriers(data.carriers ?? []))
        .catch(() => setCarriers([]));
      loadStages();
      loadOpportunities();
      loadSmartLists();
      setFields(loadFieldPrefs(phase as BookOfBusinessPhase));
    }
    init();
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, []);

  const stagesById = useMemo(
    () => new Map(stages.map((s) => [s.id, s])),
    [stages],
  );
  // Moving a Lead onto a "Sold" stage — by drag or by the list dropdown —
  // doesn't patch the stage directly. It pops the Submit Policy form open
  // instead (prefilled from the lead), same as the user described: filling
  // out and submitting that form is what actually moves the opportunity
  // from the Lead pipeline to the matching Client pipeline (see
  // /api/portal/policies' leadId handling). Closing the form without
  // submitting leaves the lead exactly where it was.
  function isSoldStage(stageId: string) {
    return stagesById.get(stageId)?.systemKey === "SOLD";
  }
  // Moving a Lead onto "Appointment Booked" needs an actual date/time
  // before it can go on the agent's calendar, which a bare stage change
  // doesn't carry — see appointmentPrompt below.
  function isAppointmentStage(stageId: string) {
    return stagesById.get(stageId)?.systemKey === "APPOINTMENT_BOOKING";
  }
  // Moving onto any admin-marked "Lost" stage (see PipelineStage.isLostStage)
  // pauses for a reason first — one modal for all three entry points (board
  // drag, list dropdown, bulk move), see lostReasonPrompt below.
  function isLostStage(stageId: string) {
    return stagesById.get(stageId)?.isLostStage ?? false;
  }
  // "Search Opportunities" matches name, phone, and address/policy # —
  // opportunity here means the same thing GoHighLevel means by it: a lead
  // (unsold) or a client (sold), so this one search box covers both phases.
  const query = search.trim().toLowerCase();
  const allItems: (OpportunityLead | OpportunityPolicy)[] =
    phase === "LEAD" ? leads : policies;
  const items = query
    ? allItems.filter((item) => matchesQuickSearch(item, phase, query))
    : allItems;
  const visibleLeads = phase === "LEAD" ? (items as OpportunityLead[]) : [];
  const visiblePolicies =
    phase === "CLIENT" ? (items as OpportunityPolicy[]) : [];
  // Which of the LEAD field toggles are on, in their canonical order — the
  // list view's own set of optional columns (see LEAD_FIELD_VALUES above).
  const leadListFields = FIELD_OPTIONS.LEAD.filter((f) =>
    fields.includes(f.key),
  );
  // Only the newer Policy fields (product/policyNumber/etc.) — Phone/State/
  // Carrier stay the hand-written columns they already were (see
  // POLICY_EXTRA_FIELD_VALUES's own comment).
  const clientExtraListFields = FIELD_OPTIONS.CLIENT.filter(
    (f) => fields.includes(f.key) && f.key in POLICY_EXTRA_FIELD_VALUES,
  );

  function handleSort(key: string) {
    if (key === sortKey) {
      setSortDir((d) => (d === "asc" ? "desc" : "asc"));
    } else {
      setSortKey(key);
      setSortDir("asc");
    }
    setPage(0);
  }

  // Only the list view actually sorts/paginates — the board view needs its
  // full, unsorted-by-the-user set to group correctly into stage columns.
  const sortedLeads = sortItems(visibleLeads, LEAD_SORT_VALUES, sortKey, sortDir);
  const sortedPolicies = sortItems(
    visiblePolicies,
    POLICY_SORT_VALUES,
    sortKey,
    sortDir,
  );
  const pageCount = Math.max(
    1,
    Math.ceil((phase === "LEAD" ? sortedLeads.length : sortedPolicies.length) / pageSize),
  );
  const currentPage = Math.min(page, pageCount - 1);
  const pageStart = currentPage * pageSize;
  const pagedLeads = sortedLeads.slice(pageStart, pageStart + pageSize);
  const pagedPolicies = sortedPolicies.slice(pageStart, pageStart + pageSize);

  const columns = useMemo(() => {
    const grouped = new Map<string, (OpportunityLead | OpportunityPolicy)[]>();
    for (const stage of stages) grouped.set(stage.id, []);
    for (const item of items) {
      const stageId = item.pipelineStageId;
      if (stageId && grouped.has(stageId)) grouped.get(stageId)!.push(item);
    }
    return grouped;
  }, [stages, items]);

  async function handleDragEnd(event: DragEndEvent) {
    const { active, over } = event;
    if (!over) return;
    const targetStageId = String(over.id);
    const itemId = String(active.id);
    const current = items.find((i) => i.id === itemId);
    if (
      !current ||
      current.pipelineStageId === targetStageId ||
      !stagesById.has(targetStageId)
    )
      return;

    if (isLostStage(targetStageId)) {
      setLostReasonPrompt({
        kind: phase === "LEAD" ? "lead" : "policy",
        ids: [itemId],
        targetStageId,
      });
      return;
    }

    if (phase === "LEAD") {
      if (isSoldStage(targetStageId)) {
        setSoldLeadPrompt(current as OpportunityLead);
        return;
      }
      if (isAppointmentStage(targetStageId)) {
        setAppointmentPrompt({
          lead: current as OpportunityLead,
          targetStageId,
        });
        return;
      }
      setLeads((prev) =>
        prev.map((l) =>
          l.id === itemId ? { ...l, pipelineStageId: targetStageId } : l,
        ),
      );
      const res = await fetch(`/api/agent/leads/${itemId}`, {
        method: "PATCH",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ pipelineStageId: targetStageId }),
      });
      if (res.ok) {
        const data = await res.json();
        setLeads((prev) =>
          prev.map((l) => (l.id === itemId ? { ...l, ...data.lead } : l)),
        );
      } else {
        loadOpportunities();
      }
    } else {
      setPolicies((prev) =>
        prev.map((p) =>
          p.id === itemId ? { ...p, pipelineStageId: targetStageId } : p,
        ),
      );
      const res = await fetch(`/api/portal/policies/${itemId}`, {
        method: "PATCH",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ pipelineStageId: targetStageId }),
      });
      if (res.ok) {
        const data = await res.json();
        setPolicies((prev) =>
          prev.map((p) => (p.id === itemId ? { ...p, ...data.policy } : p)),
        );
      } else {
        loadOpportunities();
      }
      loadCounts();
    }
  }

  async function changeLeadStage(
    lead: OpportunityLead,
    pipelineStageId: string,
  ) {
    if (isLostStage(pipelineStageId)) {
      setLostReasonPrompt({ kind: "lead", ids: [lead.id], targetStageId: pipelineStageId });
      return;
    }
    if (isSoldStage(pipelineStageId)) {
      setSoldLeadPrompt(lead);
      return;
    }
    if (isAppointmentStage(pipelineStageId)) {
      setAppointmentPrompt({ lead, targetStageId: pipelineStageId });
      return;
    }
    setUpdatingId(lead.id);
    const res = await fetch(`/api/agent/leads/${lead.id}`, {
      method: "PATCH",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({ pipelineStageId }),
    });
    setUpdatingId(null);
    if (res.ok) {
      const data = await res.json();
      setLeads((prev) =>
        prev.map((l) => (l.id === lead.id ? { ...l, ...data.lead } : l)),
      );
    }
  }

  async function bookAppointment(startAt: string, endAt: string) {
    if (!appointmentPrompt) return;
    const { lead, targetStageId } = appointmentPrompt;
    setAppointmentError(null);
    setBookingAppointment(true);
    const stageRes = await fetch(`/api/agent/leads/${lead.id}`, {
      method: "PATCH",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({ pipelineStageId: targetStageId }),
    });
    if (!stageRes.ok) {
      setBookingAppointment(false);
      const data = await stageRes.json().catch(() => null);
      setAppointmentError(data?.error ?? "Failed to update the lead's stage.");
      return;
    }
    const apptRes = await fetch(`/api/agent/leads/${lead.id}/appointment`, {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({ startAt, endAt }),
    });
    setBookingAppointment(false);
    if (!apptRes.ok) {
      const data = await apptRes.json().catch(() => null);
      setAppointmentError(data?.error ?? "Failed to book the appointment.");
      return;
    }
    setAppointmentPrompt(null);
    loadOpportunities();
  }

  async function confirmLostReason() {
    if (!lostReasonPrompt) return;
    const { kind, ids, targetStageId } = lostReasonPrompt;
    setSavingLostReason(true);
    if (kind === "bulk") {
      await fetch("/api/portal/opportunities/bulk", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          phase,
          ids,
          action: "setStage",
          pipelineStageId: targetStageId,
          lostReason,
        }),
      });
      clearSelection();
    } else {
      const url =
        kind === "lead"
          ? `/api/agent/leads/${ids[0]}`
          : `/api/portal/policies/${ids[0]}`;
      await fetch(url, {
        method: "PATCH",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ pipelineStageId: targetStageId, lostReason }),
      });
    }
    setSavingLostReason(false);
    setLostReasonPrompt(null);
    setLostReason("");
    loadOpportunities();
    loadCounts();
  }

  async function changePolicyStage(
    policy: OpportunityPolicy,
    pipelineStageId: string,
  ) {
    if (isLostStage(pipelineStageId)) {
      setLostReasonPrompt({ kind: "policy", ids: [policy.id], targetStageId: pipelineStageId });
      return;
    }
    setUpdatingId(policy.id);
    const res = await fetch(`/api/portal/policies/${policy.id}`, {
      method: "PATCH",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({ pipelineStageId }),
    });
    setUpdatingId(null);
    if (res.ok) {
      const data = await res.json();
      setPolicies((prev) =>
        prev.map((p) => (p.id === policy.id ? { ...p, ...data.policy } : p)),
      );
      loadCounts();
    }
  }

  async function deletePolicy(policy: OpportunityPolicy) {
    if (
      !window.confirm(
        `Permanently delete the policy for ${policy.clientName}? This can't be undone.`,
      )
    )
      return;
    setDeletingId(policy.id);
    const res = await fetch(`/api/portal/policies/${policy.id}`, {
      method: "DELETE",
    });
    setDeletingId(null);
    if (res.ok) {
      setPolicies((prev) => prev.filter((p) => p.id !== policy.id));
      loadCounts();
    }
  }

  const currentIds = phase === "LEAD" ? sortedLeads.map((l) => l.id) : sortedPolicies.map((p) => p.id);
  const pagedIds = phase === "LEAD" ? pagedLeads.map((l) => l.id) : pagedPolicies.map((p) => p.id);
  const selectedCount = selectedIds.size;

  function isRowSelected(id: string) {
    return selectedIds.has(id);
  }

  function toggleSelect(id: string) {
    setSelectedIds((prev) => {
      const next = new Set(prev);
      if (next.has(id)) next.delete(id);
      else next.add(id);
      return next;
    });
  }

  function toggleSelectPage() {
    const allOnPageSelected = pagedIds.length > 0 && pagedIds.every((id) => selectedIds.has(id));
    setSelectedIds((prev) => {
      const next = new Set(prev);
      if (allOnPageSelected) {
        pagedIds.forEach((id) => next.delete(id));
      } else {
        pagedIds.forEach((id) => next.add(id));
      }
      return next;
    });
  }

  function selectAllMatching() {
    setSelectedIds(new Set(currentIds));
  }

  function clearSelection() {
    setSelectedIds(new Set());
  }

  async function bulkAction(action: Record<string, unknown>) {
    setBulkActing(true);
    await fetch("/api/portal/opportunities/bulk", {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({ phase, ids: Array.from(selectedIds), ...action }),
    });
    setBulkActing(false);
    clearSelection();
    loadOpportunities();
    loadCounts();
  }

  function exportCsv() {
    const params = new URLSearchParams({ phase, leadType });
    if (selectedCount > 0) {
      params.set("ids", Array.from(selectedIds).join(","));
    } else if (query) {
      params.set("ids", items.map((item) => item.id).join(","));
    } else if (filterGroup.conditions.length > 0) {
      params.set("filters", JSON.stringify(filterGroup));
    }
    window.location.href = `/api/portal/opportunities/export?${params.toString()}`;
  }

  function onPipelineChange(value: string) {
    const [nextPhase, nextLeadType] = value.split(":") as [Phase, LeadType];
    setPhase(nextPhase);
    setLeadType(nextLeadType);
    saveStoredPipeline(nextPhase, nextLeadType);
    setActiveSmartListId(null);
    setFields(loadFieldPrefs(nextPhase as BookOfBusinessPhase));
    setSortKey(nextPhase === "LEAD" ? "createdAt" : "date");
    setSortDir("desc");
    setPageSize(20);
    setPage(0);
    setFilterGroup(EMPTY_BOB_FILTER);
    setSelectedIds(new Set());
    loadStages(nextPhase);
    loadSmartLists(nextPhase);
    loadOpportunities({ phase: nextPhase, leadType: nextLeadType, filters: EMPTY_BOB_FILTER });
  }

  function applyFilters(group: BobFilterGroup<BobField>) {
    setFilterGroup(group);
    setShowFilters(false);
    setPage(0);
    setSelectedIds(new Set());
    loadOpportunities({ filters: group });
  }

  // Passing null switches back to "All" — used by both the All tab and
  // after a delete that removed the currently-active list.
  function switchSmartList(list: BobSmartList | null) {
    const filters = list?.filterConditions ?? EMPTY_BOB_FILTER;
    setActiveSmartListId(list?.id ?? null);
    setFilterGroup(filters);
    setFields(list?.visibleColumns ?? loadFieldPrefs(phase as BookOfBusinessPhase));
    setSortKey(list?.sortConfig?.key ?? (phase === "LEAD" ? "createdAt" : "date"));
    setSortDir(list?.sortConfig?.dir ?? "desc");
    setPageSize(list?.pageSize ?? 20);
    setPage(0);
    setSelectedIds(new Set());
    loadOpportunities({ filters });
  }

  const activeSmartList = smartLists.find((s) => s.id === activeSmartListId) ?? null;
  const isSmartListDirty = activeSmartList
    ? JSON.stringify(activeSmartList.filterConditions) !== JSON.stringify(filterGroup) ||
      JSON.stringify(activeSmartList.visibleColumns) !== JSON.stringify(fields) ||
      activeSmartList.sortConfig?.key !== sortKey ||
      activeSmartList.sortConfig?.dir !== sortDir ||
      activeSmartList.pageSize !== pageSize
    : false;

  async function createSmartList() {
    const name = newSmartListName.trim();
    if (!name) return;
    setSavingSmartList(true);
    try {
      const res = await fetch("/api/agent/smart-lists", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          name,
          scope: phase === "LEAD" ? "BOB_LEAD" : "BOB_CLIENT",
          filterConditions: filterGroup,
          visibleColumns: fields,
          sortConfig: { key: sortKey, dir: sortDir },
          pageSize,
        }),
      });
      if (res.ok) {
        const data = await res.json();
        const created: BobSmartList = { ...data.smartList, isOwner: true };
        setSmartLists((prev) => [...prev, created]);
        setActiveSmartListId(created.id);
        setShowAddSmartList(false);
        setNewSmartListName("");
      }
    } finally {
      setSavingSmartList(false);
    }
  }

  async function saveActiveSmartList() {
    if (!activeSmartList) return;
    setSavingSmartList(true);
    try {
      const res = await fetch(`/api/agent/smart-lists/${activeSmartList.id}`, {
        method: "PATCH",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          filterConditions: filterGroup,
          visibleColumns: fields,
          sortConfig: { key: sortKey, dir: sortDir },
          pageSize,
        }),
      });
      if (res.ok) {
        const data = await res.json();
        setSmartLists((prev) =>
          prev.map((s) => (s.id === activeSmartList.id ? { ...data.smartList, isOwner: s.isOwner } : s)),
        );
      }
    } finally {
      setSavingSmartList(false);
    }
  }

  async function deleteSmartList(list: BobSmartList) {
    if (!window.confirm(`Delete "${list.name}"?`)) return;
    const res = await fetch(`/api/agent/smart-lists/${list.id}`, { method: "DELETE" });
    if (res.ok) {
      setSmartLists((prev) => prev.filter((s) => s.id !== list.id));
      if (activeSmartListId === list.id) switchSmartList(null);
    }
  }

  return (
    <div className="space-y-4">
      <div className="flex flex-wrap items-center justify-between gap-3">
        <div className="flex flex-nowrap items-center gap-2">
          <Select
            value={`${phase}:${leadType}`}
            onChange={(e) => onPipelineChange(e.target.value)}
            className="!w-auto min-w-[180px] shrink"
          >
            <optgroup label="Leads">
              {LEAD_TYPES.map((lt) => (
                <option key={`LEAD:${lt}`} value={`LEAD:${lt}`}>
                  {LEAD_TYPE_LABELS[lt]} Leads ({counts[lt]?.LEAD ?? 0})
                </option>
              ))}
            </optgroup>
            <optgroup label="Clients">
              {LEAD_TYPES.map((lt) => (
                <option key={`CLIENT:${lt}`} value={`CLIENT:${lt}`}>
                  {LEAD_TYPE_LABELS[lt]} Clients ({counts[lt]?.CLIENT ?? 0})
                </option>
              ))}
            </optgroup>
          </Select>
          <span className="font-condensed rounded-full bg-copper px-3 py-1 text-xs font-bold text-black">
            {items.length.toLocaleString()} {items.length === 1 ? "opportunity" : "opportunities"}
          </span>
        </div>

        <div className="flex items-center gap-2">
          <div className="flex items-center rounded-lg border border-border p-0.5">
            <button
              type="button"
              onClick={() => setView("board")}
              aria-label="Board view"
              title="Board view"
              className={cn(
                "rounded-md p-1.5 transition-colors",
                view === "board"
                  ? "bg-copper/20 text-copper"
                  : "text-muted hover:text-foreground",
              )}
            >
              <LayoutGrid className="h-4 w-4" />
            </button>
            <button
              type="button"
              onClick={() => setView("list")}
              aria-label="List view"
              title="List view"
              className={cn(
                "rounded-md p-1.5 transition-colors",
                view === "list"
                  ? "bg-copper/20 text-copper"
                  : "text-muted hover:text-foreground",
              )}
            >
              <ListIcon className="h-4 w-4" />
            </button>
            <button
              type="button"
              onClick={() => setView("analytics")}
              aria-label="Analytics view"
              title="Analytics view"
              className={cn(
                "rounded-md p-1.5 transition-colors",
                view === "analytics"
                  ? "bg-copper/20 text-copper"
                  : "text-muted hover:text-foreground",
              )}
            >
              <BarChart3 className="h-4 w-4" />
            </button>
          </div>
          <Button variant="primary" onClick={() => setShowAddForm(true)}>
            <Plus className="size-4" />
            Add Opportunity
          </Button>
          {/* A real policy (carrier, premium, line of business) rather than
              AddOpportunityForm's plain leadType move above — the only path
              to that today was Overview's own button, so add a matching
              one here too, same pill styling as Overview's. */}
          <Link
            href="/submit-policy?from=book-of-business"
            className="font-condensed inline-flex shrink-0 items-center gap-2 rounded-full bg-white px-4 py-2 text-[13px] font-bold tracking-[0.08em] text-background uppercase transition-opacity hover:opacity-90"
          >
            <FilePlus2 className="h-4 w-4" />
            Submit Policy
          </Link>
        </div>
      </div>

      {loadError && <p className="text-sm text-red-light">{loadError}</p>}
      {!loadError && truncatedTotal !== null && (
        <p className="text-sm text-muted">
          Showing the {items.length.toLocaleString()} most recently updated of {truncatedTotal.toLocaleString()} —
          narrow with Filters or Search to find a specific one.
        </p>
      )}

      <div className="flex flex-wrap items-center gap-5 border-b border-border/60">
        <button
          type="button"
          onClick={() => switchSmartList(null)}
          className={cn(
            "font-condensed -mb-px shrink-0 border-b-2 pb-2 text-[13px] font-bold tracking-wide uppercase transition-colors",
            !activeSmartListId
              ? "border-copper text-copper"
              : "border-transparent text-muted hover:text-foreground",
          )}
        >
          All {phase === "LEAD" ? "Leads" : "Clients"}
        </button>
        {smartLists.map((list) => (
          <div key={list.id} className="group relative -mb-px shrink-0 pr-4">
            <button
              type="button"
              onClick={() => switchSmartList(list)}
              className={cn(
                "font-condensed border-b-2 pb-2 text-[13px] font-bold tracking-wide uppercase transition-colors",
                activeSmartListId === list.id
                  ? "border-copper text-copper"
                  : "border-transparent text-muted hover:text-foreground",
              )}
            >
              {list.name}
            </button>
            {list.isOwner && (
              <button
                type="button"
                onClick={(e) => {
                  e.stopPropagation();
                  deleteSmartList(list);
                }}
                aria-label={`Delete ${list.name}`}
                className="absolute top-0 right-0 text-muted opacity-0 transition-opacity group-hover:opacity-100 hover:text-red-light"
              >
                <X className="h-3 w-3" />
              </button>
            )}
          </div>
        ))}
        <button
          type="button"
          onClick={() => {
            setNewSmartListName(phase === "LEAD" ? "New lead list" : "New client list");
            setShowAddSmartList(true);
          }}
          className="font-condensed -mb-px shrink-0 border-b-2 border-transparent pb-2 text-[13px] font-bold tracking-wide text-muted uppercase hover:text-foreground"
        >
          <Plus className="mr-1 inline h-3 w-3" />
          List
        </button>
        {isSmartListDirty && activeSmartList?.isOwner && (
          <button
            type="button"
            onClick={saveActiveSmartList}
            disabled={savingSmartList}
            className="font-condensed -mb-px ml-auto shrink-0 pb-2 text-[13px] font-bold tracking-wide text-teal-light uppercase hover:underline disabled:opacity-50"
          >
            {savingSmartList ? "Saving…" : "Save Changes"}
          </button>
        )}
      </div>

      <div className="flex flex-wrap items-center justify-between gap-3">
        <div className="flex items-center gap-2">
          <button
            type="button"
            onClick={() => setShowFilters(true)}
            className="font-condensed flex items-center gap-1 rounded-full border border-border px-3 py-1 text-[13px] font-bold tracking-wide text-copper uppercase hover:bg-copper/10"
          >
            <Filter className="h-3.5 w-3.5" />
            Filters
            {filterGroup.conditions.length > 0 && (
              <span className="ml-0.5 rounded-full bg-copper px-1.5 text-[10px] font-extrabold text-black">
                {filterGroup.conditions.length}
              </span>
            )}
          </button>
          <span className="h-4 w-px bg-border" />
          <div className="relative" ref={sortPopoverRef}>
            <button
              type="button"
              onClick={() => setShowSort((s) => !s)}
              className="font-condensed flex items-center gap-1 rounded-full border border-border px-3 py-1 text-[13px] font-bold tracking-wide text-copper uppercase hover:bg-copper/10"
            >
              <ArrowUpDown className="h-3.5 w-3.5" />
              Sort
            </button>
            {showSort && (
              <BobSortPopover
                phase={phase}
                sortKey={sortKey}
                sortDir={sortDir}
                onSort={handleSort}
                onClear={() => {
                  setSortKey(phase === "LEAD" ? "createdAt" : "date");
                  setSortDir("desc");
                }}
              />
            )}
          </div>
        </div>

        <div className="flex w-full flex-wrap items-center gap-3 sm:w-auto sm:shrink-0 sm:flex-nowrap">
          <div className="relative w-full shrink-0 sm:w-56 lg:w-64">
            <Search className="pointer-events-none absolute left-3 top-1/2 h-4 w-4 -translate-y-1/2 text-muted" />
            <Input
              value={search}
              onChange={(e) => {
                setSearch(e.target.value);
                setPage(0);
              }}
              placeholder="Search Opportunities"
              className="pl-9"
            />
          </div>
          <button
            type="button"
            onClick={() => setShowManageFields(true)}
            className="flex shrink-0 items-center gap-1.5 text-sm font-semibold whitespace-nowrap text-muted hover:text-foreground"
          >
            <Settings2 className="h-4 w-4" />
            Manage Fields
          </button>
          <button
            type="button"
            onClick={exportCsv}
            className="flex shrink-0 items-center gap-1.5 text-sm font-semibold whitespace-nowrap text-muted hover:text-foreground"
          >
            <Download className="h-4 w-4" />
            Export{selectedCount > 0 ? ` (${selectedCount.toLocaleString()})` : ""}
          </button>
        </div>
      </div>

      {/* Bulk action bar — only shown once something's selected (no
          dedicated "Bulk Actions" tab like Contacts has, since Book of
          Business's board view has nowhere sensible to put one). */}
      {selectedCount > 0 && (
        <div className="mb-3 flex flex-wrap items-center gap-2 rounded-lg border border-copper-dim-gradient bg-surface2 px-4 py-2.5">
          <span className="text-sm text-foreground">{selectedCount.toLocaleString()} selected</span>
          <Select
            value=""
            disabled={bulkActing || stages.length === 0}
            onChange={(e) => {
              if (!e.target.value) return;
              if (isLostStage(e.target.value)) {
                setLostReasonPrompt({
                  kind: "bulk",
                  ids: Array.from(selectedIds),
                  targetStageId: e.target.value,
                });
                return;
              }
              bulkAction({ action: "setStage", pipelineStageId: e.target.value });
            }}
            className="w-auto py-1 text-xs"
          >
            <option value="">Move to stage...</option>
            {stages.map((s) => (
              <option key={s.id} value={s.id}>
                {s.name}
              </option>
            ))}
          </Select>
          {phase === "CLIENT" && (
            <Button
              variant="ghost"
              className="text-xs"
              disabled={bulkActing}
              onClick={() => {
                const value = window.prompt("Follow-up date (YYYY-MM-DD), or leave blank to clear:");
                if (value === null) return;
                bulkAction({ action: "setFollowUpAt", followUpAt: value.trim() || null });
              }}
            >
              Set Follow-Up Date
            </Button>
          )}
          {/* Tags and tasks only exist on Lead, not Policy (see the bulk
              route's own comment) — same phase split as Set Follow-Up Date
              above, just the other phase. Matches Contacts' own bulk bar
              exactly, including reusing its BulkTaskModal. */}
          {phase === "LEAD" && (
            <>
              <Button
                variant="ghost"
                className="text-xs"
                disabled={bulkActing}
                onClick={() => {
                  const tag = window.prompt("Tag to add:");
                  if (tag) bulkAction({ action: "addTag", tag });
                }}
              >
                Add Tag
              </Button>
              <Button
                variant="ghost"
                className="text-xs"
                disabled={bulkActing}
                onClick={() => {
                  const tag = window.prompt("Tag to remove:");
                  if (tag) bulkAction({ action: "removeTag", tag });
                }}
              >
                Remove Tag
              </Button>
              <Button
                variant="ghost"
                className="text-xs"
                disabled={bulkActing}
                onClick={() => setBulkTaskPrompt(true)}
              >
                Create Bulk Task
              </Button>
            </>
          )}
          <Button
            variant="ghost"
            className="!text-red-light text-xs"
            disabled={bulkActing}
            onClick={() => {
              const noun = phase === "LEAD" ? "lead(s)" : "policy/policies";
              if (window.confirm(`Delete ${selectedCount.toLocaleString()} ${noun}? This can't be undone.`)) {
                bulkAction({ action: "delete" });
              }
            }}
          >
            <Trash2 className="h-3.5 w-3.5" />
            Delete
          </Button>
          {selectedCount < currentIds.length && (
            <button
              type="button"
              onClick={selectAllMatching}
              className="font-condensed ml-auto text-[11px] font-bold tracking-wide text-teal-light uppercase hover:underline"
            >
              Select all {currentIds.length.toLocaleString()} matching this filter
            </button>
          )}
          <button
            type="button"
            onClick={clearSelection}
            className={cn(
              "font-condensed text-[11px] font-bold tracking-wide text-muted uppercase hover:underline",
              selectedCount < currentIds.length ? "" : "ml-auto",
            )}
          >
            Clear selection
          </button>
        </div>
      )}

      {loading ? (
        <Skeleton rows={6} />
      ) : view === "board" ? (
        items.length === 0 ? (
          <div
            ref={boardRowRef}
            style={{ minHeight: boardMinHeight }}
            className="flex flex-col"
          >
            <div className="flex snap-x snap-mandatory overflow-x-auto">
              {stages.map((stage) => (
                <div
                  key={stage.id}
                  style={{ width: columnWidth }}
                  className="shrink-0 snap-start pr-3"
                >
                  <div className="rounded-lg bg-surface2 px-2.5 py-2.5">
                    <h3 className="font-condensed truncate text-xs font-extrabold tracking-[0.08em] text-white uppercase">
                      <StageTitle name={stage.name} />
                    </h3>
                    <p className="mt-0.5 text-[11px] font-semibold text-muted">
                      0 opportunities
                    </p>
                  </div>
                </div>
              ))}
            </div>
            <div className="flex flex-1 items-center justify-center">
              <BoardEmptyState
                onUpdateFilters={() => setShowFilters(true)}
                onClearFilters={() => {
                  setSearch("");
                  setFilterGroup(EMPTY_BOB_FILTER);
                  loadOpportunities({ filters: EMPTY_BOB_FILTER });
                }}
              />
            </div>
          </div>
        ) : (
          <DndContext sensors={sensors} onDragEnd={handleDragEnd}>
            <div
              ref={boardRowRef}
              style={{ minHeight: boardMinHeight }}
              className="flex snap-x snap-mandatory overflow-x-auto pb-2"
            >
              {stages.map((stage) => {
                const stageItems = columns.get(stage.id) ?? [];
                const totalValue =
                  stageItems.length === 0
                    ? null
                    : formatCurrency(
                        phase === "CLIENT"
                          ? (stageItems as OpportunityPolicy[]).reduce(
                              (sum, p) => sum + Number(p.annualPremium),
                              0,
                            )
                          : stageItems.length * DEFAULT_LEAD_VALUE,
                      );
                return (
                  <BoardColumn
                    key={stage.id}
                    stage={stage}
                    count={stageItems.length}
                    totalValue={totalValue}
                    collapsed={collapsedStages.has(stage.id)}
                    onToggleCollapsed={() =>
                      setCollapsedStages((prev) => {
                        const next = new Set(prev);
                        if (next.has(stage.id)) next.delete(stage.id);
                        else next.add(stage.id);
                        return next;
                      })
                    }
                    width={columnWidth}
                    onResize={resizeColumns}
                  >
                    {stageItems.map((item) =>
                      phase === "LEAD" ? (
                        <LeadCard
                          key={item.id}
                          lead={item as OpportunityLead}
                          fields={fields}
                          onOpen={() => router.push(`/agent/leads/${item.id}`)}
                        />
                      ) : (
                        <PolicyCard
                          key={item.id}
                          policy={item as OpportunityPolicy}
                          fields={fields}
                          onOpen={() =>
                            setEditingPolicy(item as OpportunityPolicy)
                          }
                        />
                      ),
                    )}
                  </BoardColumn>
                );
              })}
            </div>
          </DndContext>
        )
      ) : view === "analytics" ? (
        <PipelineAnalyticsPanel phase={phase} leadType={leadType} filterGroup={filterGroup} />
      ) : phase === "LEAD" ? (
        <div>
          <div className="overflow-x-auto rounded-[10px] border border-border bg-surface">
            <table className="w-full text-left text-sm">
              <thead>
                <tr className="font-condensed border-b border-border text-[11px] font-bold tracking-[0.1em] text-muted uppercase">
                  <th className="w-10 px-4 py-3">
                    <input
                      type="checkbox"
                      checked={pagedLeads.length > 0 && pagedLeads.every((l) => isRowSelected(l.id))}
                      onChange={toggleSelectPage}
                    />
                  </th>
                  <SortableTh label="Name" sortKey="name" activeSortKey={sortKey} sortDir={sortDir} onSort={handleSort} />
                  <th className="px-4 py-3">Stage</th>
                  <th className="px-4 py-3">Value</th>
                  {leadListFields.map((f) => (
                    <SortableTh
                      key={f.key}
                      label={f.label}
                      sortKey={f.key}
                      activeSortKey={sortKey}
                      sortDir={sortDir}
                      onSort={handleSort}
                    />
                  ))}
                  <SortableTh label="Created" sortKey="createdAt" activeSortKey={sortKey} sortDir={sortDir} onSort={handleSort} />
                </tr>
              </thead>
              <tbody>
                {pagedLeads.length === 0 && (
                  <tr>
                    <td
                      colSpan={5 + leadListFields.length}
                      className="px-4 py-6 text-center text-muted"
                    >
                      No opportunities in this pipeline yet.
                    </td>
                  </tr>
                )}
                {pagedLeads.map((lead) => (
                  <tr
                    key={lead.id}
                    className="border-b border-border/60 hover:bg-surface2"
                  >
                    <td className="px-4 py-3">
                      <input
                        type="checkbox"
                        checked={isRowSelected(lead.id)}
                        onChange={() => toggleSelect(lead.id)}
                      />
                    </td>
                    <td className="px-4 py-3">
                      <button
                        type="button"
                        onClick={() => router.push(`/agent/leads/${lead.id}`)}
                        className="font-semibold text-white hover:metal-copper-text hover:underline"
                      >
                        {lead.firstName} {lead.lastName}
                      </button>
                    </td>
                    <td className="px-4 py-3">
                      <div className="flex items-center gap-2">
                        <Select
                          value={lead.pipelineStageId ?? ""}
                          disabled={updatingId === lead.id}
                          onChange={(e) => changeLeadStage(lead, e.target.value)}
                          className="min-w-[160px] py-1 text-xs"
                        >
                          {stages.map((s) => (
                            <option key={s.id} value={s.id}>
                              {s.name}
                            </option>
                          ))}
                        </Select>
                      </div>
                    </td>
                    <td className="px-4 py-3 text-foreground">
                      {formatCurrency(DEFAULT_LEAD_VALUE)}
                    </td>
                    {leadListFields.map((f) => (
                      <td key={f.key} className="px-4 py-3 text-muted">
                        {LEAD_FIELD_VALUES[f.key]?.(lead) ?? "—"}
                      </td>
                    ))}
                    <td className="px-4 py-3 text-muted">
                      {new Date(lead.createdAt).toLocaleDateString()}
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
          <PaginationBar
            total={sortedLeads.length}
            page={currentPage}
            pageSize={pageSize}
            pageCount={pageCount}
            onPageChange={setPage}
            onPageSizeChange={(size) => {
              setPageSize(size);
              setPage(0);
            }}
            noun="opportunities"
          />
        </div>
      ) : (
        <div>
          <div className="overflow-x-auto rounded-[10px] border border-border bg-surface">
            <table className="w-full text-left text-sm">
              <thead>
                <tr className="font-condensed border-b border-border text-[11px] font-bold tracking-[0.1em] text-muted uppercase">
                  <th className="w-10 px-4 py-3">
                    <input
                      type="checkbox"
                      checked={pagedPolicies.length > 0 && pagedPolicies.every((p) => isRowSelected(p.id))}
                      onChange={toggleSelectPage}
                    />
                  </th>
                  <SortableTh label="Client" sortKey="clientName" activeSortKey={sortKey} sortDir={sortDir} onSort={handleSort} />
                  <th className="px-4 py-3">Stage</th>
                  <SortableTh label="Value" sortKey="annualPremium" activeSortKey={sortKey} sortDir={sortDir} onSort={handleSort} />
                  <SortableTh label="Carrier" sortKey="carrier" activeSortKey={sortKey} sortDir={sortDir} onSort={handleSort} />
                  <SortableTh label="Commission" sortKey="commissionAmount" activeSortKey={sortKey} sortDir={sortDir} onSort={handleSort} />
                  {fields.includes("state") && (
                    <SortableTh label="State" sortKey="state" activeSortKey={sortKey} sortDir={sortDir} onSort={handleSort} />
                  )}
                  {fields.includes("phone") && (
                    <SortableTh label="Phone" sortKey="phone" activeSortKey={sortKey} sortDir={sortDir} onSort={handleSort} />
                  )}
                  {clientExtraListFields.map((f) => (
                    <SortableTh
                      key={f.key}
                      label={f.label}
                      sortKey={f.key}
                      activeSortKey={sortKey}
                      sortDir={sortDir}
                      onSort={handleSort}
                    />
                  ))}
                  <SortableTh label="Date" sortKey="date" activeSortKey={sortKey} sortDir={sortDir} onSort={handleSort} />
                  <th className="px-4 py-3">Notes</th>
                  <th className="px-4 py-3"></th>
                </tr>
              </thead>
              <tbody>
                {pagedPolicies.length === 0 && (
                  <tr>
                    <td
                      colSpan={11 + clientExtraListFields.length}
                      className="px-4 py-6 text-center text-muted"
                    >
                      No opportunities in this pipeline yet.
                    </td>
                  </tr>
                )}
                {pagedPolicies.map((p) => {
                  const isDemo = p.id.startsWith("demo-");
                  return (
                    <tr
                      key={p.id}
                      className="border-b border-border/60 hover:bg-surface2"
                    >
                      <td className="px-4 py-3">
                        <input
                          type="checkbox"
                          disabled={isDemo}
                          checked={isRowSelected(p.id)}
                          onChange={() => toggleSelect(p.id)}
                        />
                      </td>
                      <td className="px-4 py-3">
                        <button
                          type="button"
                          onClick={() => setEditingPolicy(p)}
                          className="font-semibold text-white hover:metal-copper-text hover:underline"
                        >
                          {p.clientName}
                        </button>
                      </td>
                      <td className="px-4 py-3">
                        <div className="flex items-center gap-2">
                          <Select
                            value={p.pipelineStageId ?? ""}
                            disabled={updatingId === p.id}
                            onChange={(e) => changePolicyStage(p, e.target.value)}
                            className="min-w-[160px] py-1 text-xs"
                          >
                            {stages.map((s) => (
                              <option key={s.id} value={s.id}>
                                {s.name}
                              </option>
                            ))}
                          </Select>
                        </div>
                      </td>
                      <td className="px-4 py-3 text-foreground">
                        {formatCurrency(p.annualPremium)}
                      </td>
                      <td className="px-4 py-3 text-muted">
                        <CarrierLogo
                          name={p.carrier}
                          className="h-5 w-auto object-contain"
                        />
                      </td>
                      <td className="px-4 py-3 text-muted">
                        {p.commissionAmount
                          ? formatCurrency(p.commissionAmount)
                          : "—"}
                      </td>
                      {fields.includes("state") && (
                        <td className="px-4 py-3 text-muted">{p.state ?? "—"}</td>
                      )}
                      {fields.includes("phone") && (
                        <td className="px-4 py-3 text-muted">
                          {p.clientPhone ?? "—"}
                        </td>
                      )}
                      {clientExtraListFields.map((f) => (
                        <td key={f.key} className="px-4 py-3 text-muted">
                          {POLICY_EXTRA_FIELD_VALUES[f.key]?.(p) ?? "—"}
                        </td>
                      ))}
                      <td className="px-4 py-3 text-muted">
                        {new Date(
                          p.status === "ISSUED" && p.issuedAt
                            ? p.issuedAt
                            : p.submittedAt,
                        ).toLocaleDateString()}
                      </td>
                      <td className="px-4 py-3">
                        <button
                          type="button"
                          onClick={() => setEditingPolicy(p)}
                          className={cn(
                            "flex items-center gap-1 text-xs font-semibold",
                            p.notes?.trim() || p.followUpAt
                              ? "text-copper hover:text-copper"
                              : "text-muted hover:text-foreground",
                          )}
                        >
                          {p.followUpAt ? (
                            <CalendarClock className="h-3.5 w-3.5" />
                          ) : (
                            <StickyNote className="h-3.5 w-3.5" />
                          )}
                          {p.followUpAt
                            ? new Date(p.followUpAt).toLocaleDateString(
                                undefined,
                                { month: "short", day: "numeric" },
                              )
                            : p.notes?.trim()
                              ? "Notes"
                              : "Add"}
                        </button>
                      </td>
                      <td className="px-4 py-3">
                        {!isDemo && (
                          <button
                            type="button"
                            onClick={() => deletePolicy(p)}
                            disabled={deletingId === p.id}
                            className="text-muted hover:text-red-light disabled:opacity-40"
                            aria-label={`Delete policy for ${p.clientName}`}
                          >
                            <Trash2 className="h-3.5 w-3.5" />
                          </button>
                        )}
                      </td>
                    </tr>
                  );
                })}
              </tbody>
            </table>
          </div>
          <PaginationBar
            total={sortedPolicies.length}
            page={currentPage}
            pageSize={pageSize}
            pageCount={pageCount}
            onPageChange={setPage}
            onPageSizeChange={(size) => {
              setPageSize(size);
              setPage(0);
            }}
            noun="clients"
          />
        </div>
      )}

      {showAddForm && phase === "CLIENT" && (
        <Modal
          open
          onClose={() => setShowAddForm(false)}
          title="Submit Policy"
          maxWidthClassName="max-w-lg"
        >
          <PolicySubmitForm
            isAgent={isAgent}
            defaultLeadType={leadType}
            onSubmitted={(policy) => {
              setPolicies((prev) => [
                { ...policy, pipelineStageId: null, leadType },
                ...prev,
              ]);
              setShowAddForm(false);
              loadOpportunities();
              loadCounts();
            }}
          />
        </Modal>
      )}
      {showAddForm && phase === "LEAD" && (
        <Modal
          open
          onClose={() => setShowAddForm(false)}
          title="Add Opportunity"
          maxWidthClassName="max-w-lg"
        >
          <AddOpportunityForm
            defaultLeadType={leadType}
            onAdded={() => {
              setShowAddForm(false);
              loadOpportunities();
              loadCounts();
            }}
          />
        </Modal>
      )}

      {editingPolicy && (
        <Modal
          open
          onClose={() => setEditingPolicy(null)}
          title={editingPolicy.clientName}
          maxWidthClassName="max-w-lg"
        >
          <PolicyEditForm
            policy={editingPolicy}
            carriers={carriers}
            onSaved={(updated) => {
              setPolicies((prev) =>
                prev.map((p) =>
                  p.id === editingPolicy.id ? { ...p, ...updated } : p,
                ),
              );
              loadCounts();
              setEditingPolicy(null);
            }}
          />
        </Modal>
      )}

      {soldLeadPrompt && (
        <Modal
          open
          onClose={() => setSoldLeadPrompt(null)}
          title="Submit Policy"
          maxWidthClassName="max-w-lg"
        >
          <PolicySubmitForm
            isAgent={isAgent}
            defaultLeadType={leadType}
            prefillLead={soldLeadPrompt}
            onSubmitted={() => {
              // The lead stays in this Lead pipeline (now sitting in its
              // Sold stage) as well as showing up in the Client pipeline
              // as its own new Policy — refetch rather than removing it
              // locally, since the server just moved its stage/status.
              setSoldLeadPrompt(null);
              loadOpportunities();
              loadCounts();
            }}
          />
        </Modal>
      )}

      {appointmentPrompt && (
        <Modal
          open
          onClose={() => setAppointmentPrompt(null)}
          title="Book Appointment"
          maxWidthClassName="max-w-md"
        >
          <BookAppointmentForm
            contactName={`${appointmentPrompt.lead.firstName} ${appointmentPrompt.lead.lastName}`.trim()}
            onCancel={() => setAppointmentPrompt(null)}
            onBook={bookAppointment}
            saving={bookingAppointment}
            error={appointmentError}
          />
        </Modal>
      )}

      {lostReasonPrompt && (
        <Modal
          open
          onClose={() => {
            setLostReasonPrompt(null);
            setLostReason("");
          }}
          title="Why was this lost?"
          maxWidthClassName="max-w-md"
        >
          <div className="space-y-3">
            <p className="text-sm text-muted">
              {lostReasonPrompt.ids.length > 1
                ? `A reason for all ${lostReasonPrompt.ids.length} selected records.`
                : "Optional, but helps spot patterns later."}
            </p>
            <textarea
              autoFocus
              value={lostReason}
              onChange={(e) => setLostReason(e.target.value)}
              placeholder="e.g. Went with a competitor, price too high, unresponsive..."
              rows={3}
              className="w-full rounded-lg border border-copper-focus-gradient bg-surface px-3 py-2 text-sm text-foreground placeholder:text-muted focus:outline-none"
            />
            <div className="flex gap-2">
              <Button onClick={confirmLostReason} disabled={savingLostReason} className="flex-1">
                {savingLostReason ? "Saving..." : "Move to Stage"}
              </Button>
              <Button
                variant="ghost"
                onClick={() => {
                  setLostReasonPrompt(null);
                  setLostReason("");
                }}
                disabled={savingLostReason}
              >
                Cancel
              </Button>
            </div>
          </div>
        </Modal>
      )}

      {bulkTaskPrompt && (
        <BulkTaskModal
          onClose={() => setBulkTaskPrompt(false)}
          onCreate={(title, dueAt, description) => {
            bulkAction({ action: "createTask", title, dueAt, description });
            setBulkTaskPrompt(false);
          }}
        />
      )}

      {showManageFields && (
        <Modal
          open
          onClose={() => setShowManageFields(false)}
          title="Manage Fields"
          maxWidthClassName="max-w-sm"
        >
          <div className="space-y-3">
            <p className="text-sm text-muted">
              Choose which extra fields show on cards and in the list.
            </p>
            {FIELD_OPTIONS[phase].map((opt) => (
              <label
                key={opt.key}
                className="flex items-center gap-2 text-sm text-foreground"
              >
                <input
                  type="checkbox"
                  checked={fields.includes(opt.key)}
                  onChange={(e) => {
                    const next = e.target.checked
                      ? [...fields, opt.key]
                      : fields.filter((f) => f !== opt.key);
                    setFields(next);
                    saveFieldPrefs(phase, next);
                  }}
                  className="h-4 w-4"
                />
                {opt.label}
              </label>
            ))}
          </div>
        </Modal>
      )}

      {showFilters && (
        <BobFiltersDrawer
          phase={phase}
          leadType={leadType}
          initial={filterGroup}
          onClose={() => setShowFilters(false)}
          onApply={applyFilters}
        />
      )}

      {showAddSmartList && (
        <Modal
          open
          onClose={() => setShowAddSmartList(false)}
          title="Add Smart List"
          maxWidthClassName="max-w-sm"
        >
          <div className="space-y-4">
            <p className="text-sm text-muted">
              Saves the current filters, sort, and visible fields as a list you can switch back to.
            </p>
            <Input
              value={newSmartListName}
              onChange={(e) => setNewSmartListName(e.target.value)}
              onFocus={(e) => e.target.select()}
              autoFocus
            />
            <div className="flex justify-end gap-2">
              <Button variant="ghost" onClick={() => setShowAddSmartList(false)}>
                Cancel
              </Button>
              <Button onClick={createSmartList} disabled={!newSmartListName.trim() || savingSmartList}>
                {savingSmartList ? "Creating…" : "Create"}
              </Button>
            </div>
          </div>
        </Modal>
      )}
    </div>
  );
}
