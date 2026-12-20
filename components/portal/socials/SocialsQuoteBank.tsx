"use client";

import { useEffect, useState } from "react";
import { Check, Copy, PenLine, Search } from "lucide-react";
import { Card } from "@/components/ui/Card";
import { Button } from "@/components/ui/Button";
import { cn } from "@/lib/cn";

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
    <div className="flex flex-col gap-6">
      <div className="grid grid-cols-2 gap-4 sm:grid-cols-4">
        <Card className="text-center">
          <div className="font-display text-3xl text-copper">{data?.total ?? "—"}</div>
          <div className="label-tracked text-xs text-muted">Total quotes</div>
        </Card>
        <Card className="text-center">
          <div className="font-display text-3xl text-copper">{data?.available ?? "—"}</div>
          <div className="label-tracked text-xs text-muted">Available</div>
        </Card>
        <Card className="text-center">
          <div className="font-display text-3xl text-copper">{data?.used ?? "—"}</div>
          <div className="label-tracked text-xs text-muted">Posted</div>
        </Card>
        <Card className="flex flex-col items-center justify-center gap-2 text-center">
          <div className="label-tracked text-xs text-muted">Daily auto-posting</div>
          {isAdmin ? (
            <Button
              variant={autoPostEnabled ? "success" : "ghost"}
              onClick={toggleAutoPost}
              disabled={autoPostEnabled === null || togglingAutoPost}
              className="px-4 py-1 text-xs"
            >
              {autoPostEnabled ? "On" : "Off"}
            </Button>
          ) : (
            <div className="text-sm font-semibold text-foreground">
              {autoPostEnabled === null ? "—" : autoPostEnabled ? "On" : "Off"}
            </div>
          )}
        </Card>
      </div>

      <p className="text-xs text-muted">
        1-3 of these post automatically each day, at random times, to a random mix of your connected Threads and X
        accounts — as plain text, no approval needed. Use Copy or Use in Composer below to post one yourself instead
        of waiting on the schedule.
      </p>

      <div className="flex flex-col gap-3 sm:flex-row sm:items-center">
        <div className="relative flex-1">
          <Search className="pointer-events-none absolute left-3 top-1/2 h-4 w-4 -translate-y-1/2 text-muted" />
          <input
            value={search}
            onChange={(e) => {
              setSearch(e.target.value);
              setPage(1);
            }}
            placeholder="Search quotes…"
            className="w-full rounded-[10px] border-[1.5px] border-border bg-surface py-2 pl-9 pr-3 text-sm text-foreground outline-none focus:border-copper-dim-gradient"
          />
        </div>
        <div className="flex gap-2">
          {(["all", "available", "used"] as const).map((key) => (
            <button
              key={key}
              onClick={() => {
                setStatus(key);
                setPage(1);
              }}
              className={cn(
                "rounded-[8px] border-[1.5px] px-3 py-1.5 text-xs capitalize",
                status === key ? "border-copper-dim-gradient text-foreground" : "border-border text-muted",
              )}
            >
              {key}
            </button>
          ))}
        </div>
      </div>

      <div className="flex flex-col gap-3">
        {data?.items.map((quote) => (
          <Card key={quote.id} className="flex flex-col gap-3">
            <div className="flex items-start justify-between gap-3">
              <span className="text-xs text-muted">#{quote.sequence}</span>
              <span className={cn("text-xs", quote.usedAt ? "text-muted" : "text-foreground")}>
                {quote.usedAt ? `Posted ${new Date(quote.usedAt).toLocaleDateString()}` : "Available"}
              </span>
            </div>
            <p className="whitespace-pre-line text-sm text-foreground">{quote.text}</p>
            <div className="flex gap-2">
              <Button variant="ghost" onClick={() => handleCopy(quote)} className="gap-1.5 px-3 py-1.5 text-xs">
                {copiedId === quote.id ? <Check className="h-3.5 w-3.5" /> : <Copy className="h-3.5 w-3.5" />}
                {copiedId === quote.id ? "Copied" : "Copy"}
              </Button>
              <a href={`/socials/composer?prefill=${encodeURIComponent(quote.text)}`}>
                <Button variant="ghost" className="gap-1.5 px-3 py-1.5 text-xs">
                  <PenLine className="h-3.5 w-3.5" />
                  Use in Composer
                </Button>
              </a>
            </div>
          </Card>
        ))}
        {data && data.items.length === 0 && <p className="text-sm text-muted">No quotes match this search.</p>}
      </div>

      {data && totalPages > 1 && (
        <div className="flex items-center justify-center gap-3">
          <Button variant="ghost" disabled={page <= 1} onClick={() => setPage((p) => p - 1)} className="px-3 py-1.5 text-xs">
            Previous
          </Button>
          <span className="text-xs text-muted">
            Page {page} of {totalPages}
          </span>
          <Button
            variant="ghost"
            disabled={page >= totalPages}
            onClick={() => setPage((p) => p + 1)}
            className="px-3 py-1.5 text-xs"
          >
            Next
          </Button>
        </div>
      )}
    </div>
  );
}
