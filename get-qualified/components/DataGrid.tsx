"use client";

import { parseRevenue } from "@/lib/sheets/mapping";
import { useCallback, useEffect, useMemo, useRef, useState } from "react";
import Link from "next/link";
import {
  createColumnHelper,
  flexRender,
  getCoreRowModel,
  getFilteredRowModel,
  getPaginationRowModel,
  useReactTable,
  type FilterFn,
} from "@tanstack/react-table";
import { Button, Input, Pill } from "@/components/ui";

interface GridRow {
  index: number; // position in the sheet body (sheet row = index + 2)
  cells: string[];
  contactId: string | null;
  status: string | null;
  sentiment: string | null;
}

interface GridData {
  title: string;
  tab: string;
  modifiedAt: string | null;
  fetchedAt: string;
  canEdit: boolean;
  headers: string[];
  fields: { revenue: number; timeInBusiness: number; phones: number[] };
  rows: Omit<GridRow, "index">[];
}

/** Months in business from text like "2 years", "18 mo", "1.5 yrs" or a start year "2019". */
function monthsInBusiness(value: string): number | null {
  const v = value.toLowerCase().trim();
  if (!v) return null;
  const year = /^(19|20)\d{2}$/.exec(v);
  if (year) return (new Date().getFullYear() - Number(v)) * 12;
  const m = /(\d+(?:\.\d+)?)\s*(y|yr|yrs|year|years|m|mo|mos|month|months)?/.exec(v);
  if (!m) return null;
  const n = Number(m[1]);
  return m[2]?.startsWith("m") ? n : n * 12;
}

type View = { key: string; label: string; test: (r: GridRow, d: GridData) => boolean; needs?: keyof GridData["fields"] };

// Filters an MCA broker uses most, next to All.
const VIEWS: View[] = [
  { key: "all", label: "All", test: () => true },
  { key: "interested", label: "Interested", test: (r) => r.sentiment === "positive" || r.sentiment === "interested" },
  { key: "booked", label: "Booked", test: (r) => r.sentiment === "booked" },
  { key: "replied", label: "Replied", test: (r) => r.status === "replied" },
  { key: "no_reply", label: "No reply yet", test: (r) => r.status === "texted" },
  { key: "new", label: "Not texted", test: (r) => !r.status || r.status === "untexted" || r.status === "queued" },
  {
    key: "multi",
    label: "2+ numbers",
    needs: "phones",
    test: (r, d) => d.fields.phones.filter((i) => (r.cells[i] ?? "").replace(/\D/g, "").length >= 10).length >= 2,
  },
  { key: "rev20", label: "$20k+/mo", needs: "revenue", test: (r, d) => (parseRevenue(r.cells[d.fields.revenue]) ?? 0) >= 20_000 },
  { key: "rev50", label: "$50k+/mo", needs: "revenue", test: (r, d) => (parseRevenue(r.cells[d.fields.revenue]) ?? 0) >= 50_000 },
  { key: "tib1", label: "1+ yr in business", needs: "timeInBusiness", test: (r, d) => (monthsInBusiness(r.cells[d.fields.timeInBusiness] ?? "") ?? 0) >= 12 },
  { key: "opted_out", label: "Opted out", test: (r) => r.status === "opted_out" },
];

const REFRESH_MS = 30_000;
const helper = createColumnHelper<GridRow>();

const matchesSearch: FilterFn<GridRow> = (row, _col, value: string) => {
  const q = value.trim().toLowerCase();
  if (!q) return true;
  return row.original.cells.some((c) => c.toLowerCase().includes(q));
};

function EditableCell({
  value,
  canEdit,
  onSave,
}: {
  value: string;
  canEdit: boolean;
  onSave: (v: string) => Promise<boolean>;
}) {
  const [editing, setEditing] = useState(false);
  const [draft, setDraft] = useState(value);
  const [saving, setSaving] = useState(false);
  const startEditing = () => {
    if (!canEdit) return;
    setDraft(value);
    setEditing(true);
  };

  async function commit() {
    if (draft === value) return setEditing(false);
    setSaving(true);
    const ok = await onSave(draft);
    setSaving(false);
    if (ok) setEditing(false);
  }

  if (editing) {
    return (
      <input
        autoFocus
        value={draft}
        disabled={saving}
        onChange={(e) => setDraft(e.target.value)}
        onBlur={commit}
        onKeyDown={(e) => {
          if (e.key === "Enter") commit();
          if (e.key === "Escape") {
            setDraft(value);
            setEditing(false);
          }
        }}
        className="h-full w-full bg-mint-50 px-2 py-1.5 text-sm outline-none"
      />
    );
  }
  return (
    <div
      className={`min-h-[32px] truncate px-2 py-1.5 ${canEdit ? "cursor-text" : ""}`}
      title={value}
      onDoubleClick={startEditing}
      onKeyDown={(e) => e.key === "Enter" && startEditing()}
      tabIndex={0}
    >
      {value}
    </div>
  );
}

export function DataGrid() {
  const [data, setData] = useState<GridData | null>(null);
  const [error, setError] = useState<string | null>(null);
  const [search, setSearch] = useState("");
  const [view, setView] = useState("all");
  const [notice, setNotice] = useState<string | null>(null);
  const editingRef = useRef(0);

  const load = useCallback(async () => {
    if (editingRef.current > 0) return; // don't clobber an in-progress edit
    const res = await fetch("/api/data", { cache: "no-store" });
    const json = await res.json().catch(() => ({}));
    if (!res.ok) {
      setError(json.error === "no-sheet" ? "no-sheet" : json.error ?? "Couldn't load the sheet");
      return;
    }
    setError(null);
    setData(json);
  }, []);

  useEffect(() => {
    const first = setTimeout(load, 0);
    const id = setInterval(load, REFRESH_MS);
    return () => {
      clearTimeout(first);
      clearInterval(id);
    };
  }, [load]);

  const rows: GridRow[] = useMemo(
    () =>
      (data?.rows ?? [])
        .map((r, index) => ({ ...r, index }))
        .filter((r) => !data || (VIEWS.find((v) => v.key === view) ?? VIEWS[0]).test(r, data)),
    [data, view],
  );

  const saveCell = useCallback(
    async (row: GridRow, col: number, value: string) => {
      if (!data) return false;
      editingRef.current++;
      try {
        const res = await fetch("/api/data/cell", {
          method: "POST",
          headers: { "content-type": "application/json" },
          body: JSON.stringify({ row: row.index, col, value, headers: data.headers, rowCells: row.cells }),
        });
        const json = await res.json().catch(() => ({}));
        if (!res.ok) {
          setNotice(json.error ?? "Save failed");
          return false;
        }
        // Optimistic local update; the next refresh confirms it from Google.
        setData((d) => {
          if (!d) return d;
          const next = d.rows.slice();
          const cells = next[row.index].cells.slice();
          cells[col] = value;
          next[row.index] = { ...next[row.index], cells };
          return { ...d, rows: next };
        });
        setNotice("Saved to Google Sheets.");
        return true;
      } finally {
        editingRef.current--;
      }
    },
    [data],
  );

  const columns = useMemo(() => {
    if (!data) return [];
    return [
      helper.display({
        id: "_row",
        header: "#",
        cell: (c) => <div className="px-2 py-1.5 text-right text-xs text-muted">{c.row.original.index + 2}</div>,
        size: 48,
      }),
      helper.display({
        id: "_status",
        header: "Status",
        cell: (c) => {
          const r = c.row.original;
          return (
            <div className="flex items-center gap-1 px-2 py-1">
              <Pill value={r.status} />
              {r.sentiment && r.sentiment !== "new" ? <Pill value={r.sentiment} /> : null}
              {r.contactId ? (
                <Link href={`/inbox?c=${r.contactId}`} className="ml-1 text-xs text-brand-600 hover:underline">
                  Open
                </Link>
              ) : null}
            </div>
          );
        },
        size: 190,
      }),
      ...data.headers.map((h, col) =>
        helper.accessor((r) => r.cells[col] ?? "", {
          id: `c${col}`,
          header: h || `Column ${col + 1}`,
          cell: (c) => (
            <EditableCell value={c.getValue()} canEdit={data.canEdit} onSave={(v) => saveCell(c.row.original, col, v)} />
          ),
          filterFn: matchesSearch,
          size: 170,
        }),
      ),
    ];
  }, [data, saveCell]);

  const table = useReactTable({
    data: rows,
    columns,
    state: { globalFilter: search },
    onGlobalFilterChange: setSearch,
    globalFilterFn: matchesSearch,
    getCoreRowModel: getCoreRowModel(),
    getFilteredRowModel: getFilteredRowModel(),
    getPaginationRowModel: getPaginationRowModel(),
    initialState: { pagination: { pageSize: 200 } },
  });

  async function queueNow() {
    if (!confirm("Queue every consented, un-texted lead now instead of waiting for the morning blast?")) return;
    const res = await fetch("/api/queue-now", { method: "POST" });
    const json = await res.json().catch(() => ({}));
    setNotice(res.ok ? (json.note ?? `${json.queued} texts queued.`) : json.error ?? "Failed");
    load();
  }

  if (error === "no-sheet") {
    return (
      <div className="rounded-xl border border-dashed border-line bg-white p-10 text-center">
        <p className="text-brand">No Google Sheet connected yet.</p>
        <Link href="/integrations" className="mt-2 inline-block text-sm text-brand-600 underline">
          Connect it on Integrations
        </Link>
      </div>
    );
  }

  const views = VIEWS.filter((v) => !v.needs || !data || (v.needs === "phones" ? data.fields.phones.length >= 2 : data.fields[v.needs] >= 0));
  const indexed = (data?.rows ?? []).map((r, index) => ({ ...r, index }));
  const counts = Object.fromEntries(views.map((v) => [v.key, data ? indexed.filter((r) => v.test(r, data)).length : 0]));

  return (
    <div className="space-y-3">
      <div className="flex flex-wrap gap-1 border-b border-line">
        {views.map((v) => (
          <button
            key={v.key}
            type="button"
            onClick={() => setView(v.key)}
            className={`-mb-px border-b-2 px-3 py-2 text-sm ${view === v.key ? "border-brand font-semibold text-brand" : "border-transparent text-muted hover:text-brand"}`}
          >
            {v.label} <span className="text-xs font-normal text-muted">{data ? counts[v.key].toLocaleString() : ""}</span>
          </button>
        ))}
      </div>
      <div className="flex flex-wrap items-center gap-2">
        <Input placeholder="Search every column…" value={search} onChange={(e) => setSearch(e.target.value)} className="max-w-xs" />
        <Button variant="accent" size="sm" onClick={queueNow}>
          Queue un-texted now
        </Button>
        <span className="ml-auto text-xs text-muted">
          {data ? (
            <>
              <span className="mr-1 inline-block h-2 w-2 animate-pulse rounded-full bg-mint" />
              Live · {data.title} / {data.tab} · synced {new Date(data.fetchedAt).toLocaleTimeString()}
              {data.canEdit ? " · double-click a cell to edit" : " · read-only (share as Editor to edit)"}
            </>
          ) : error ? (
            <span className="text-red-700">{error}</span>
          ) : (
            "Loading sheet…"
          )}
        </span>
      </div>
      {notice ? (
        <div className="rounded-md border border-mint/40 bg-mint-50 px-3 py-1.5 text-sm text-brand-800" onClick={() => setNotice(null)}>
          {notice}
        </div>
      ) : null}

      <div className="max-h-[calc(100vh-230px)] overflow-auto rounded-xl border border-line bg-white">
        <table className="border-separate border-spacing-0 text-sm" style={{ width: table.getTotalSize() }}>
          <thead>
            {table.getHeaderGroups().map((hg) => (
              <tr key={hg.id}>
                {hg.headers.map((h, i) => (
                  <th
                    key={h.id}
                    style={{ width: h.getSize(), left: i === 0 ? 0 : i === 1 ? 48 : undefined }}
                    className={`sticky top-0 z-20 border-b border-r border-line bg-brand px-2 py-2 text-left text-xs font-semibold uppercase tracking-wide text-white ${i < 2 ? "z-30" : ""}`}
                  >
                    {flexRender(h.column.columnDef.header, h.getContext())}
                  </th>
                ))}
              </tr>
            ))}
          </thead>
          <tbody>
            {table.getRowModel().rows.map((row) => (
              <tr key={row.id} className="hover:bg-mint-50/50">
                {row.getVisibleCells().map((cell, i) => (
                  <td
                    key={cell.id}
                    style={{ width: cell.column.getSize(), maxWidth: cell.column.getSize(), left: i === 0 ? 0 : i === 1 ? 48 : undefined }}
                    className={`grid-cell border-b border-r border-line p-0 ${i < 2 ? "sticky z-10 bg-white" : ""}`}
                  >
                    {flexRender(cell.column.columnDef.cell, cell.getContext())}
                  </td>
                ))}
              </tr>
            ))}
          </tbody>
        </table>
        {data && table.getRowModel().rows.length === 0 ? <p className="p-6 text-sm text-muted">No rows match.</p> : null}
      </div>

      {table.getPageCount() > 1 ? (
        <div className="flex items-center gap-2 text-sm text-muted">
          <Button size="sm" variant="ghost" onClick={() => table.previousPage()} disabled={!table.getCanPreviousPage()}>
            Previous
          </Button>
          Page {table.getState().pagination.pageIndex + 1} of {table.getPageCount()}
          <Button size="sm" variant="ghost" onClick={() => table.nextPage()} disabled={!table.getCanNextPage()}>
            Next
          </Button>
        </div>
      ) : null}
    </div>
  );
}
