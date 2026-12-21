"use client";

import { useEffect, useState } from "react";
import { Search } from "lucide-react";
import { Input } from "@/components/ui/Input";
import { Button } from "@/components/ui/Button";
import { Modal } from "@/components/ui/Modal";
import { cn } from "@/lib/cn";

type ContactPhone = { id: string; phoneE164: string; priority: number; status: string };
type Contact = {
  id: string;
  firstName: string;
  lastName: string;
  email: string | null;
  state: string | null;
  city: string | null;
  zip: string | null;
  address: string | null;
  productInterest: string | null;
  beneficiary: string | null;
  leadSource: string | null;
  sentimentTag: string;
  textingStatus: string;
  createdAt: string;
  phones: ContactPhone[];
  list: { name: string } | null;
};

const SENTIMENTS = ["NEW", "POSITIVE", "INTERESTED", "NEUTRAL", "NEGATIVE", "BOOKED"];

function sentimentBadgeClass(sentiment: string) {
  if (sentiment === "INTERESTED" || sentiment === "POSITIVE") {
    return "border-emerald-500/40 text-emerald-300";
  }
  if (sentiment === "BOOKED") return "border-copper-dim-gradient text-copper";
  if (sentiment === "NEGATIVE") return "border-red-500/40 text-red-300";
  return "border-border text-muted";
}
const EDITABLE_FIELDS: (keyof Contact)[] = [
  "firstName",
  "lastName",
  "email",
  "state",
  "city",
  "zip",
  "address",
  "productInterest",
  "beneficiary",
  "leadSource",
];

export function OutboundLeadsGrid() {
  const [contacts, setContacts] = useState<Contact[]>([]);
  const [total, setTotal] = useState(0);
  const [page, setPage] = useState(1);
  const [q, setQ] = useState("");
  const [sentiment, setSentiment] = useState("");
  const [editing, setEditing] = useState<Contact | null>(null);
  const [saving, setSaving] = useState(false);

  function load() {
    const params = new URLSearchParams({ page: String(page) });
    if (q.trim()) params.set("q", q.trim());
    if (sentiment) params.set("sentiment", sentiment);
    fetch(`/api/agent/outbound/contacts?${params}`)
      .then((res) => (res.ok ? res.json() : null))
      .then((json) => {
        if (!json) return;
        setContacts(json.contacts);
        setTotal(json.total);
      });
  }

  useEffect(() => {
    load();
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [page, sentiment]);

  function onSearch(e: React.FormEvent) {
    e.preventDefault();
    setPage(1);
    load();
  }

  async function saveEdit() {
    if (!editing) return;
    setSaving(true);
    try {
      const data: Record<string, unknown> = {};
      for (const field of EDITABLE_FIELDS) data[field] = editing[field];
      await fetch(`/api/agent/outbound/contacts/${editing.id}`, {
        method: "PATCH",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify(data),
      });
      setEditing(null);
      load();
    } finally {
      setSaving(false);
    }
  }

  const pageSize = 50;
  const totalPages = Math.max(1, Math.ceil(total / pageSize));

  const rangeStart = total === 0 ? 0 : (page - 1) * pageSize + 1;
  const rangeEnd = Math.min(page * pageSize, total);

  return (
    <div>
      <form onSubmit={onSearch} className="mb-4 flex flex-wrap items-center gap-2.5">
        <div className="flex max-w-xs min-w-[220px] flex-1 items-center gap-2 rounded-[11px] border border-border bg-surface2 px-3 py-2">
          <Search className="h-3.5 w-3.5 shrink-0 text-muted" />
          <input
            value={q}
            onChange={(e) => setQ(e.target.value)}
            placeholder="Search by name or phone..."
            className="w-full bg-transparent text-[13px] text-foreground placeholder:text-muted focus:outline-none"
          />
        </div>
        <button
          type="button"
          onClick={() => {
            setSentiment("");
            setPage(1);
          }}
          className={cn(
            "rounded-full border px-2.5 py-1 text-[11.5px] font-semibold transition-colors",
            sentiment === ""
              ? "border-white/30 bg-white/10 text-foreground"
              : "border-border bg-surface2 text-muted hover:text-foreground",
          )}
        >
          All sentiment
        </button>
        {SENTIMENTS.map((s) => (
          <button
            key={s}
            type="button"
            onClick={() => {
              setSentiment(s);
              setPage(1);
            }}
            className={cn(
              "rounded-full border px-2.5 py-1 text-[11.5px] font-semibold transition-colors",
              sentiment === s
                ? cn(sentimentBadgeClass(s), "bg-white/5")
                : "border-border bg-surface2 text-muted hover:text-foreground",
            )}
          >
            {s.charAt(0) + s.slice(1).toLowerCase()}
          </button>
        ))}
        <Button type="submit" variant="secondary">
          Search
        </Button>
      </form>

      <div className="overflow-x-auto rounded-[10px] border-[1.5px] border-border">
        <table className="w-full text-sm">
          <thead>
            <tr className="divide-x divide-border border-b border-border bg-surface2 text-left text-[11px] font-bold tracking-[0.06em] text-muted uppercase">
              <th className="px-4 py-2.5">Name</th>
              <th className="px-4 py-2.5">Phone</th>
              <th className="px-4 py-2.5">State</th>
              <th className="px-4 py-2.5">Sentiment</th>
              <th className="px-4 py-2.5">Status</th>
              <th className="px-4 py-2.5">Source</th>
              <th className="px-4 py-2.5">Added</th>
            </tr>
          </thead>
          <tbody>
            {contacts.map((c) => (
              <tr
                key={c.id}
                onClick={() => setEditing(c)}
                className="cursor-pointer divide-x divide-border border-b border-border bg-surface transition-colors hover:bg-surface2"
              >
                <td className="px-4 py-2.5 font-semibold text-white">
                  {c.firstName} {c.lastName}
                </td>
                <td className="px-4 py-2.5 text-muted">{c.phones[0]?.phoneE164 ?? "—"}</td>
                <td className="px-4 py-2.5 text-muted">{c.state ?? "—"}</td>
                <td className="px-4 py-2.5">
                  <span
                    className={cn(
                      "inline-flex items-center rounded-full border px-2 py-0.5 text-[10.5px] font-semibold",
                      sentimentBadgeClass(c.sentimentTag),
                    )}
                  >
                    {c.sentimentTag}
                  </span>
                </td>
                <td className="px-4 py-2.5 text-muted">{c.textingStatus}</td>
                <td className="px-4 py-2.5 text-muted">{c.list?.name ?? "Live Sheet"}</td>
                <td className="px-4 py-2.5 text-muted">{new Date(c.createdAt).toLocaleDateString()}</td>
              </tr>
            ))}
            {contacts.length === 0 && (
              <tr>
                <td colSpan={7} className="px-4 py-8 text-center text-muted">
                  No contacts yet.
                </td>
              </tr>
            )}
          </tbody>
        </table>
      </div>

      <div className="mt-3.5 flex items-center justify-between">
        <span className="text-xs text-muted">
          Showing {rangeStart}–{rangeEnd} of {total.toLocaleString()}
        </span>
        <div className="flex items-center gap-2">
          <Button variant="ghost" disabled={page <= 1} onClick={() => setPage((p) => p - 1)}>
            Previous
          </Button>
          <Button variant="ghost" disabled={page >= totalPages} onClick={() => setPage((p) => p + 1)}>
            Next
          </Button>
        </div>
      </div>

      <Modal open={!!editing} onClose={() => setEditing(null)} title="Edit Contact">
        {editing && (
          <div className="grid grid-cols-2 gap-3">
            {EDITABLE_FIELDS.map((field) => (
              <label key={field} className="col-span-1 block text-xs text-muted">
                {field}
                <Input
                  className="mt-1"
                  value={(editing[field] as string) ?? ""}
                  onChange={(e) => setEditing({ ...editing, [field]: e.target.value })}
                />
              </label>
            ))}
            <div className="col-span-2 mt-2 flex justify-end gap-2">
              <Button variant="ghost" onClick={() => setEditing(null)}>
                Cancel
              </Button>
              <Button onClick={saveEdit} disabled={saving}>
                Save
              </Button>
            </div>
          </div>
        )}
      </Modal>
    </div>
  );
}
