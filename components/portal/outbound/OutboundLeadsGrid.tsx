"use client";

import { useEffect, useState } from "react";
import { Search } from "lucide-react";
import { SuiteModal } from "@/components/portal/SuiteModal";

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

function sentimentPillStyle(sentiment: string): React.CSSProperties | undefined {
  if (sentiment === "INTERESTED" || sentiment === "POSITIVE") {
    return { color: "#8ef0c8", borderColor: "rgba(52,211,153,0.4)" };
  }
  if (sentiment === "BOOKED") return { color: "var(--sm-copper)", borderColor: "rgba(198,109,53,0.4)" };
  if (sentiment === "NEGATIVE") return { color: "#f5a3a3", borderColor: "rgba(248,113,113,0.4)" };
  return undefined;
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
      <form
        onSubmit={onSearch}
        style={{ display: "flex", gap: 10, flexWrap: "wrap", marginBottom: 18, alignItems: "center" }}
      >
        <div className="thread-search" style={{ margin: 0, flex: 1, minWidth: 220, maxWidth: 340 }}>
          <Search width={14} height={14} color="var(--sm-text-faint)" />
          <input value={q} onChange={(e) => setQ(e.target.value)} placeholder="Search by name or phone..." />
        </div>
        <span
          className={sentiment === "" ? "pill active" : "pill"}
          style={{ cursor: "pointer" }}
          onClick={() => {
            setSentiment("");
            setPage(1);
          }}
        >
          All sentiment
        </span>
        {SENTIMENTS.map((s) => (
          <span
            key={s}
            className={sentiment === s ? "pill active" : "pill"}
            style={{ cursor: "pointer" }}
            onClick={() => {
              setSentiment(s);
              setPage(1);
            }}
          >
            {s.charAt(0) + s.slice(1).toLowerCase()}
          </span>
        ))}
        <button type="submit" className="btn btn-outline btn-sm">
          Search
        </button>
      </form>

      <div className="card" style={{ padding: 0 }}>
        <table className="t">
          <thead>
            <tr>
              <th scope="col" style={{ width: "18%" }}>
                Name
              </th>
              <th scope="col" style={{ width: "14%" }}>
                Phone
              </th>
              <th scope="col" style={{ width: "8%" }}>
                State
              </th>
              <th scope="col" style={{ width: "13%" }}>
                Sentiment
              </th>
              <th scope="col" style={{ width: "13%" }}>
                Status
              </th>
              <th scope="col" style={{ width: "20%" }}>
                Source
              </th>
              <th scope="col" style={{ width: "14%" }}>
                Added
              </th>
            </tr>
          </thead>
          <tbody>
            {contacts.map((c) => (
              <tr key={c.id} onClick={() => setEditing(c)} style={{ cursor: "pointer" }}>
                <td>
                  <strong>
                    {c.firstName} {c.lastName}
                  </strong>
                </td>
                <td>{c.phones[0]?.phoneE164 ?? "—"}</td>
                <td>{c.state ?? "—"}</td>
                <td>
                  <span className="pill" style={sentimentPillStyle(c.sentimentTag)}>
                    {c.sentimentTag}
                  </span>
                </td>
                <td>{c.textingStatus}</td>
                <td>{c.list?.name ?? "Live Sheet"}</td>
                <td>{new Date(c.createdAt).toLocaleDateString()}</td>
              </tr>
            ))}
            {contacts.length === 0 && (
              <tr>
                <td colSpan={7} style={{ textAlign: "center", padding: "32px 0", color: "var(--sm-text-dim)" }}>
                  No contacts yet.
                </td>
              </tr>
            )}
          </tbody>
        </table>
      </div>

      <div style={{ display: "flex", alignItems: "center", justifyContent: "space-between", marginTop: 14 }}>
        <span style={{ fontSize: 12, color: "var(--sm-text-faint)" }}>
          Showing {rangeStart}–{rangeEnd} of {total.toLocaleString()}
        </span>
        <div style={{ display: "flex", gap: 8 }}>
          <button className="btn btn-ghost btn-sm" type="button" disabled={page <= 1} onClick={() => setPage((p) => p - 1)}>
            Previous
          </button>
          <button
            className="btn btn-ghost btn-sm"
            type="button"
            disabled={page >= totalPages}
            onClick={() => setPage((p) => p + 1)}
          >
            Next
          </button>
        </div>
      </div>

      <SuiteModal open={!!editing} onClose={() => setEditing(null)} title="Edit Contact">
        {editing && (
          <div className="grid-2" style={{ rowGap: 12 }}>
            {EDITABLE_FIELDS.map((field) => (
              <label key={field} style={{ display: "block", fontSize: 12, color: "var(--sm-text-dim)" }}>
                {field}
                <input
                  className="field-sm"
                  style={{ width: "100%", marginTop: 6 }}
                  value={(editing[field] as string) ?? ""}
                  onChange={(e) => setEditing({ ...editing, [field]: e.target.value })}
                />
              </label>
            ))}
            <div style={{ gridColumn: "span 2", marginTop: 8, display: "flex", justifyContent: "flex-end", gap: 8 }}>
              <button type="button" className="btn btn-ghost" onClick={() => setEditing(null)}>
                Cancel
              </button>
              <button type="button" className="btn btn-primary" onClick={saveEdit} disabled={saving}>
                Save
              </button>
            </div>
          </div>
        )}
      </SuiteModal>
    </div>
  );
}
