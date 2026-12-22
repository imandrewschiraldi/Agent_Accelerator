"use client";

import { useEffect, useState } from "react";
import { Check, Copy, PenLine, Search } from "lucide-react";

type QuoteRow = {
  id: string;
  sequence: number;
  text: string;
  usedAt: string | null;
};

type ListResponse = {
  items: QuoteRow[];
  page: number;
  pageSize: number;
  matching: number;
  total: number;
  available: number;
  used: number;
};

type Status = "available" | "used";

/** One column's own fetch/pagination, independent of the other column —
 * marking a quote used needs to move it out of Available and into Used
 * at the same time, which only works if each column holds its own page
 * of results rather than both slicing one shared list. */
function useQuoteColumn(status: Status, search: string, refreshKey: number) {
  const [page, setPage] = useState(1);
  const [data, setData] = useState<ListResponse | null>(null);

  useEffect(() => {
    // eslint-disable-next-line react-hooks/set-state-in-effect
    setPage(1);
  }, [search]);

  useEffect(() => {
    const params = new URLSearchParams({ page: String(page), status });
    if (search.trim()) params.set("q", search.trim());
    fetch(`/api/socials/quote-bank?${params}`)
      .then((res) => (res.ok ? res.json() : null))
      .then((json: ListResponse | null) => setData(json));
  }, [page, search, status, refreshKey]);

  return { data, page, setPage };
}

function QuoteColumn({
  title,
  status,
  search,
  refreshKey,
  onUse,
  copiedId,
}: {
  title: string;
  status: Status;
  search: string;
  refreshKey: number;
  onUse: (quote: QuoteRow) => void;
  copiedId: string | null;
}) {
  const { data, page, setPage } = useQuoteColumn(status, search, refreshKey);
  const totalPages = data ? Math.max(1, Math.ceil(data.matching / data.pageSize)) : 1;

  return (
    <div className="card">
      <div className="card-head">
        <h2 className="h2">{title}</h2>
        <span style={{ fontSize: 12, color: "var(--sm-text-faint)" }}>{data ? data.matching.toLocaleString() : "—"}</span>
      </div>
      <div style={{ display: "flex", flexDirection: "column", gap: 10 }}>
        {data?.items.map((quote) => (
          <div key={quote.id} style={{ border: "1px solid var(--sm-border)", borderRadius: 10, padding: 12 }}>
            <div style={{ display: "flex", alignItems: "flex-start", justifyContent: "space-between", gap: 12, marginBottom: 8 }}>
              <span style={{ fontSize: 11.5, color: "var(--sm-text-faint)" }}>#{quote.sequence}</span>
              {quote.usedAt && (
                <span style={{ fontSize: 11.5, color: "var(--sm-text-faint)" }}>{new Date(quote.usedAt).toLocaleDateString()}</span>
              )}
            </div>
            <p style={{ whiteSpace: "pre-line", fontSize: 13, marginBottom: status === "available" ? 10 : 0 }}>{quote.text}</p>
            {status === "available" && (
              <div style={{ display: "flex", gap: 8 }}>
                <button type="button" className="btn btn-ghost btn-sm" onClick={() => onUse(quote)}>
                  {copiedId === quote.id ? <Check width={14} height={14} /> : <Copy width={14} height={14} />}
                  {copiedId === quote.id ? "Copied" : "Copy"}
                </button>
                <a
                  href={`/socials/composer?prefill=${encodeURIComponent(quote.text)}`}
                  className="btn btn-ghost btn-sm"
                  onClick={() => onUse(quote)}
                >
                  <PenLine width={14} height={14} />
                  Use in Composer
                </a>
              </div>
            )}
          </div>
        ))}
        {data && data.items.length === 0 && (
          <p style={{ fontSize: 13, color: "var(--sm-text-dim)" }}>
            {status === "available" ? "No available quotes match this search." : "Nothing used yet."}
          </p>
        )}
      </div>

      {data && totalPages > 1 && (
        <div style={{ display: "flex", alignItems: "center", justifyContent: "center", gap: 12, marginTop: 14 }}>
          <button type="button" className="btn btn-ghost btn-sm" disabled={page <= 1} onClick={() => setPage((p) => p - 1)}>
            Previous
          </button>
          <span style={{ fontSize: 12, color: "var(--sm-text-dim)" }}>
            Page {page} of {totalPages}
          </span>
          <button type="button" className="btn btn-ghost btn-sm" disabled={page >= totalPages} onClick={() => setPage((p) => p + 1)}>
            Next
          </button>
        </div>
      )}
    </div>
  );
}

export function SocialsQuoteBank() {
  const [search, setSearch] = useState("");
  const [copiedId, setCopiedId] = useState<string | null>(null);
  const [refreshKey, setRefreshKey] = useState(0);
  const [isAdmin, setIsAdmin] = useState(false);
  const [autoPostEnabled, setAutoPostEnabled] = useState<boolean | null>(null);
  const [togglingAutoPost, setTogglingAutoPost] = useState(false);
  const [counts, setCounts] = useState<{ total: number; available: number; used: number } | null>(null);

  useEffect(() => {
    fetch("/api/profile")
      .then((res) => (res.ok ? res.json() : null))
      .then((data: { profile: { role: string } | null } | null) => setIsAdmin(data?.profile?.role === "ADMIN"));
  }, []);

  useEffect(() => {
    fetch("/api/socials/quote-bank/settings")
      .then((res) => (res.ok ? res.json() : null))
      .then((data: { quoteAutoPostEnabled: boolean } | null) => setAutoPostEnabled(data?.quoteAutoPostEnabled ?? null));
  }, []);

  useEffect(() => {
    fetch("/api/socials/quote-bank?page=1")
      .then((res) => (res.ok ? res.json() : null))
      .then((data: ListResponse | null) => data && setCounts({ total: data.total, available: data.available, used: data.used }));
  }, [refreshKey]);

  async function toggleAutoPost() {
    if (autoPostEnabled === null) return;
    setTogglingAutoPost(true);
    const res = await fetch("/api/socials/quote-bank/settings", {
      method: "PATCH",
      headers: { "content-type": "application/json" },
      body: JSON.stringify({ quoteAutoPostEnabled: !autoPostEnabled }),
    });
    if (res.ok) {
      const data: { quoteAutoPostEnabled: boolean } = await res.json();
      setAutoPostEnabled(data.quoteAutoPostEnabled);
    }
    setTogglingAutoPost(false);
  }

  // Copy or Use in Composer both mark the quote used right away — it
  // moves out of Available and into Used immediately, instead of sitting
  // in Available until the daily scheduler happens to also post it.
  function markUsed(quote: QuoteRow) {
    navigator.clipboard.writeText(quote.text).catch(() => {});
    setCopiedId(quote.id);
    setTimeout(() => setCopiedId((id) => (id === quote.id ? null : id)), 1500);
    fetch(`/api/socials/quote-bank/${quote.id}`, { method: "PATCH" }).then(() => setRefreshKey((k) => k + 1));
  }

  return (
    <div>
      <div className="grid-4" style={{ marginBottom: 18 }}>
        <div className="stat-card" style={{ textAlign: "center" }}>
          <div className="stat-value">{counts?.total ?? "—"}</div>
          <span className="stat-label">Total quotes</span>
        </div>
        <div className="stat-card" style={{ textAlign: "center" }}>
          <div className="stat-value">{counts?.available ?? "—"}</div>
          <span className="stat-label">Available</span>
        </div>
        <div className="stat-card" style={{ textAlign: "center" }}>
          <div className="stat-value">{counts?.used ?? "—"}</div>
          <span className="stat-label">Used</span>
        </div>
        <div className="stat-card" style={{ textAlign: "center", display: "flex", flexDirection: "column", alignItems: "center", justifyContent: "center", gap: 8 }}>
          <span className="stat-label">Daily auto-posting</span>
          {isAdmin ? (
            <button
              type="button"
              className={autoPostEnabled ? "btn btn-primary btn-sm" : "btn btn-ghost btn-sm"}
              onClick={toggleAutoPost}
              disabled={autoPostEnabled === null || togglingAutoPost}
            >
              {autoPostEnabled ? "On" : "Off"}
            </button>
          ) : (
            <div style={{ fontSize: 13, fontWeight: 600 }}>{autoPostEnabled === null ? "—" : autoPostEnabled ? "On" : "Off"}</div>
          )}
        </div>
      </div>

      <p style={{ fontSize: 12, color: "var(--sm-text-dim)", marginBottom: 18 }}>
        1-3 of these post automatically each day, at random times, to a random mix of your connected Threads and X
        accounts — as plain text, no approval needed. Copy or Use in Composer moves a quote straight to Used so it
        isn&apos;t picked again, by you or the schedule.
      </p>

      <div className="thread-search" style={{ margin: "0 0 18px", width: "100%" }}>
        <Search width={14} height={14} color="var(--sm-text-faint)" />
        <input value={search} onChange={(e) => setSearch(e.target.value)} placeholder="Search quotes…" />
      </div>

      <div className="grid-2" style={{ alignItems: "start" }}>
        <QuoteColumn title="Available" status="available" search={search} refreshKey={refreshKey} onUse={markUsed} copiedId={copiedId} />
        <QuoteColumn title="Used" status="used" search={search} refreshKey={refreshKey} onUse={markUsed} copiedId={copiedId} />
      </div>
    </div>
  );
}
