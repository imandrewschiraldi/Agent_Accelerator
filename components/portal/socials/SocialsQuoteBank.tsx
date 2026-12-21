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

type StatusFilter = "all" | "available" | "used";

export function SocialsQuoteBank() {
  const [data, setData] = useState<ListResponse | null>(null);
  const [page, setPage] = useState(1);
  const [search, setSearch] = useState("");
  const [status, setStatus] = useState<StatusFilter>("all");
  const [copiedId, setCopiedId] = useState<string | null>(null);
  const [isAdmin, setIsAdmin] = useState(false);
  const [autoPostEnabled, setAutoPostEnabled] = useState<boolean | null>(null);
  const [togglingAutoPost, setTogglingAutoPost] = useState(false);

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
    const params = new URLSearchParams({ page: String(page) });
    if (search.trim()) params.set("q", search.trim());
    if (status !== "all") params.set("status", status);
    fetch(`/api/socials/quote-bank?${params}`)
      .then((res) => (res.ok ? res.json() : null))
      .then((data: ListResponse | null) => setData(data));
  }, [page, search, status]);

  function handleCopy(quote: QuoteRow) {
    navigator.clipboard.writeText(quote.text).then(() => {
      setCopiedId(quote.id);
      setTimeout(() => setCopiedId((id) => (id === quote.id ? null : id)), 1500);
    });
  }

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

  const totalPages = data ? Math.max(1, Math.ceil(data.matching / data.pageSize)) : 1;

  return (
    <div>
      <div className="grid-4" style={{ marginBottom: 18 }}>
        <div className="stat-card" style={{ textAlign: "center" }}>
          <div className="stat-value">{data?.total ?? "—"}</div>
          <span className="stat-label">Total quotes</span>
        </div>
        <div className="stat-card" style={{ textAlign: "center" }}>
          <div className="stat-value">{data?.available ?? "—"}</div>
          <span className="stat-label">Available</span>
        </div>
        <div className="stat-card" style={{ textAlign: "center" }}>
          <div className="stat-value">{data?.used ?? "—"}</div>
          <span className="stat-label">Posted</span>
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
        accounts — as plain text, no approval needed. Use Copy or Use in Composer below to post one yourself instead
        of waiting on the schedule.
      </p>

      <div style={{ display: "flex", flexWrap: "wrap", gap: 12, marginBottom: 18 }}>
        <div className="thread-search" style={{ margin: 0, flex: 1, minWidth: 220 }}>
          <Search width={14} height={14} color="var(--sm-text-faint)" />
          <input
            value={search}
            onChange={(e) => {
              setSearch(e.target.value);
              setPage(1);
            }}
            placeholder="Search quotes…"
          />
        </div>
        <div style={{ display: "flex", gap: 8 }}>
          {(["all", "available", "used"] as const).map((key) => (
            <span
              key={key}
              className={status === key ? "pill active" : "pill"}
              style={{ cursor: "pointer", textTransform: "capitalize" }}
              onClick={() => {
                setStatus(key);
                setPage(1);
              }}
            >
              {key}
            </span>
          ))}
        </div>
      </div>

      <div style={{ display: "flex", flexDirection: "column", gap: 12 }}>
        {data?.items.map((quote) => (
          <div key={quote.id} className="card">
            <div style={{ display: "flex", alignItems: "flex-start", justifyContent: "space-between", gap: 12, marginBottom: 10 }}>
              <span style={{ fontSize: 12, color: "var(--sm-text-faint)" }}>#{quote.sequence}</span>
              <span style={{ fontSize: 12, color: quote.usedAt ? "var(--sm-text-faint)" : "var(--sm-text)" }}>
                {quote.usedAt ? `Posted ${new Date(quote.usedAt).toLocaleDateString()}` : "Available"}
              </span>
            </div>
            <p style={{ whiteSpace: "pre-line", fontSize: 13.5, marginBottom: 12 }}>{quote.text}</p>
            <div style={{ display: "flex", gap: 8 }}>
              <button type="button" className="btn btn-ghost btn-sm" onClick={() => handleCopy(quote)}>
                {copiedId === quote.id ? <Check width={14} height={14} /> : <Copy width={14} height={14} />}
                {copiedId === quote.id ? "Copied" : "Copy"}
              </button>
              <a href={`/socials/composer?prefill=${encodeURIComponent(quote.text)}`} className="btn btn-ghost btn-sm">
                <PenLine width={14} height={14} />
                Use in Composer
              </a>
            </div>
          </div>
        ))}
        {data && data.items.length === 0 && <p style={{ fontSize: 13, color: "var(--sm-text-dim)" }}>No quotes match this search.</p>}
      </div>

      {data && totalPages > 1 && (
        <div style={{ display: "flex", alignItems: "center", justifyContent: "center", gap: 12, marginTop: 18 }}>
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
