"use client";

import { useEffect, useState } from "react";
import { Input, Select } from "@/components/ui/Input";
import { Button } from "@/components/ui/Button";
import { Modal } from "@/components/ui/Modal";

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

  return (
    <div>
      <form onSubmit={onSearch} className="mb-4 flex flex-wrap items-center gap-3">
        <Input
          value={q}
          onChange={(e) => setQ(e.target.value)}
          placeholder="Search name, email, or phone…"
          className="max-w-xs"
        />
        <Select
          value={sentiment}
          onChange={(e) => {
            setSentiment(e.target.value);
            setPage(1);
          }}
          className="max-w-[160px]"
        >
          <option value="">All sentiments</option>
          {SENTIMENTS.map((s) => (
            <option key={s} value={s}>
              {s}
            </option>
          ))}
        </Select>
        <Button type="submit" variant="secondary">
          Search
        </Button>
      </form>

      <div className="overflow-x-auto rounded-[10px] border-[1.5px] border-border">
        <table className="w-full text-sm">
          <thead>
            <tr className="border-b border-border bg-surface2 text-left text-[11px] font-bold tracking-[0.06em] text-muted uppercase">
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
                className="cursor-pointer border-b border-border bg-surface transition-colors hover:bg-surface2"
              >
                <td className="px-4 py-2.5 font-semibold text-white">
                  {c.firstName} {c.lastName}
                </td>
                <td className="px-4 py-2.5 text-muted">{c.phones[0]?.phoneE164 ?? "—"}</td>
                <td className="px-4 py-2.5 text-muted">{c.state ?? "—"}</td>
                <td className="px-4 py-2.5 text-muted">{c.sentimentTag}</td>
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

      <div className="mt-3 flex items-center justify-between text-xs text-muted">
        <span>{total} total</span>
        <div className="flex items-center gap-2">
          <Button variant="ghost" disabled={page <= 1} onClick={() => setPage((p) => p - 1)}>
            Prev
          </Button>
          <span>
            Page {page} / {totalPages}
          </span>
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
