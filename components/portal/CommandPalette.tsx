"use client";

import { useEffect, useMemo, useRef, useState } from "react";
import { useRouter } from "next/navigation";
import { Search } from "lucide-react";
import { cn } from "@/lib/cn";
import {
  NAV_ITEMS,
  OUTBOUND_NAV_ITEMS,
  filterVisibleItems,
  REMOTE_ICON,
  REMOTE_LABEL,
  REMOTE_ORDER,
  type NavItem,
  type RemoteResult,
  type SidebarProfile,
} from "@/components/portal/Sidebar";

type Role = "ADMIN" | "MANAGER" | "AGENT";
type Profile = SidebarProfile;

// How long to wait after the last keystroke before hitting the real-data
// search endpoint — same debounce the sidebar's own inline search box
// already uses (SidebarSearch), so the two don't feel inconsistent with
// each other.
const SEARCH_DEBOUNCE_MS = 250;
// Page matches are purely a local label filter (no network round-trip), so
// they're capped a bit more generously than the 5-per-category server cap
// on leads/carriers/training/vendors below.
const PAGE_RESULT_LIMIT = 8;

type FlatEntry =
  | { kind: "page"; item: NavItem }
  | { kind: "remote"; item: RemoteResult };

/**
 * The app's global quick-switcher — Ctrl/Cmd+K from anywhere, jumping
 * straight to a page, lead, carrier, training lesson, or lead vendor
 * without going through the sidebar. Deliberately separate from Ask
 * A.T.L.A.S. (Ctrl/Cmd+A — see TopBarActions.tsx): one is "go somewhere
 * fast," the other is "have a conversation," and folding the assistant's
 * voice/hands-free/streaming UI into this quick-switcher's result list
 * would tax its existing fast path for a merge that mixes two different
 * mental models into one card.
 *
 * Reuses the exact same nav-item role/feature-flag filtering as the
 * sidebar (filterVisibleItems, shared from Sidebar.tsx, not a second
 * driftable copy) and the exact same `/api/portal/global-search` endpoint
 * the sidebar's own inline search box already calls — this is a second
 * entry point onto real, working data, not a parallel search system.
 */
export function CommandPalette({
  role,
  initialProfile = null,
}: {
  role: Role;
  // Same server-fetched profile AppShell already threads through to
  // Sidebar, so Vault/Agency Dashboard/Recruiting Radar/Leaderboard/F90
  // gating is correct on the very first keystroke instead of popping in
  // once a client fetch resolves.
  initialProfile?: Profile | null;
}) {
  const router = useRouter();
  const inputRef = useRef<HTMLInputElement>(null);

  const [open, setOpen] = useState(false);
  const [query, setQuery] = useState("");
  const [profile, setProfile] = useState<Profile | null>(initialProfile);
  const [remoteResults, setRemoteResults] = useState<RemoteResult[]>([]);
  const [loading, setLoading] = useState(false);
  const [activeIndex, setActiveIndex] = useState(0);

  // Mirrors Sidebar's own client-side profile fetch, so a flag flipped
  // elsewhere in the same session (e.g. an admin granting Vault access)
  // shows up here too, not just in the sidebar.
  useEffect(() => {
    fetch("/api/profile")
      .then((res) => (res.ok ? res.json() : null))
      .then((data) => data?.profile && setProfile(data.profile));
  }, []);

  const trimmed = query.trim();

  const visiblePages = useMemo(
    () => filterVisibleItems([...NAV_ITEMS, ...OUTBOUND_NAV_ITEMS], role, profile),
    [role, profile],
  );

  const pageMatches = useMemo(() => {
    if (!trimmed) return [];
    const q = trimmed.toLowerCase();
    return visiblePages
      .filter((item) => item.label.toLowerCase().includes(q))
      .slice(0, PAGE_RESULT_LIMIT);
  }, [trimmed, visiblePages]);

  // Real cross-platform search (leads/contacts, carriers, training, lead
  // vendors) — same endpoint, same 2-character minimum and debounce as
  // the sidebar's own inline search box.
  useEffect(() => {
    if (!open) return;
    const q = trimmed;
    if (q.length < 2) {
      // eslint-disable-next-line react-hooks/set-state-in-effect
      setRemoteResults([]);
      setLoading(false);
      return;
    }
    setLoading(true);
    const timer = setTimeout(() => {
      fetch(`/api/portal/global-search?q=${encodeURIComponent(q)}`)
        .then((res) => (res.ok ? res.json() : null))
        .then((data) => setRemoteResults(data?.results ?? []))
        .catch(() => setRemoteResults([]))
        .finally(() => setLoading(false));
    }, SEARCH_DEBOUNCE_MS);
    return () => clearTimeout(timer);
  }, [trimmed, open]);

  const flat: FlatEntry[] = useMemo(() => {
    const pages: FlatEntry[] = pageMatches.map((item) => ({ kind: "page", item }));
    const remote: FlatEntry[] = REMOTE_ORDER.flatMap((type) =>
      remoteResults
        .filter((r) => r.type === type)
        .map((item): FlatEntry => ({ kind: "remote", item })),
    );
    return [...pages, ...remote];
  }, [pageMatches, remoteResults]);

  // Keeps the highlighted row in range whenever the list itself changes
  // shape (a new keystroke narrowing/widening the match set), rather than
  // only when an arrow key moves it.
  useEffect(() => {
    // eslint-disable-next-line react-hooks/set-state-in-effect
    setActiveIndex((i) => Math.min(i, Math.max(flat.length - 1, 0)));
  }, [flat.length]);

  function closePalette() {
    setOpen(false);
  }

  function go(href: string) {
    closePalette();
    router.push(href);
  }

  function pickActive() {
    const entry = flat[activeIndex];
    if (!entry) return;
    go(entry.item.href);
  }

  // Global Ctrl/Cmd+K — opens (or closes, if already open) from anywhere
  // in the app. Ask A.T.L.A.S. owns Ctrl/Cmd+A instead (TopBarActions.tsx).
  useEffect(() => {
    function onKeyDown(e: KeyboardEvent) {
      if ((e.metaKey || e.ctrlKey) && e.key.toLowerCase() === "k") {
        e.preventDefault();
        setOpen((prev) => {
          if (prev) return false;
          setQuery("");
          setActiveIndex(0);
          return true;
        });
      }
    }
    document.addEventListener("keydown", onKeyDown);
    return () => document.removeEventListener("keydown", onKeyDown);
  }, []);

  useEffect(() => {
    if (open) requestAnimationFrame(() => inputRef.current?.focus());
  }, [open]);

  if (!open) return null;

  const safeActiveIndex = Math.min(activeIndex, Math.max(flat.length - 1, 0));
  const hasAnyMatch = flat.length > 0;

  return (
    <div
      className="fixed inset-0 z-[100] flex items-start justify-center bg-black/60 px-4 pt-[12vh] backdrop-blur-sm"
      onMouseDown={(e) => {
        if (e.target === e.currentTarget) closePalette();
      }}
    >
      <div className="w-full max-w-xl overflow-hidden rounded-[14px] border-[1.5px] border-border bg-surface shadow-2xl">
        <div className="flex items-center gap-2.5 border-b border-sidebar-divider px-4 py-3">
          <Search className="h-4 w-4 shrink-0 text-muted" />
          <input
            ref={inputRef}
            type="text"
            value={query}
            onChange={(e) => {
              setQuery(e.target.value);
              setActiveIndex(0);
            }}
            onKeyDown={(e) => {
              if (e.key === "ArrowDown") {
                e.preventDefault();
                setActiveIndex((i) => Math.min(i + 1, flat.length - 1));
              } else if (e.key === "ArrowUp") {
                e.preventDefault();
                setActiveIndex((i) => Math.max(i - 1, 0));
              } else if (e.key === "Enter") {
                e.preventDefault();
                pickActive();
              } else if (e.key === "Escape") {
                e.preventDefault();
                closePalette();
              }
            }}
            placeholder="Search pages, leads, carriers, training, vendors…"
            autoComplete="off"
            spellCheck={false}
            className="w-full bg-transparent text-[15px] text-white placeholder:text-muted focus:outline-none"
          />
          <kbd className="shrink-0 rounded border border-border px-1.5 py-0.5 text-[10px] text-muted">
            esc
          </kbd>
        </div>

        <div className="max-h-[55vh] overflow-y-auto p-2">
          {!trimmed && (
            <p className="px-2.5 py-6 text-center text-[13px] text-muted">
              Start typing to jump to a page, lead, carrier, training lesson, or vendor.
            </p>
          )}

          {trimmed.length > 0 && (
            <>
              {pageMatches.length > 0 && (
                <div className="mb-1.5">
                  <p className="px-2.5 pb-1 text-[10px] font-bold tracking-[0.1em] text-muted uppercase">
                    Pages
                  </p>
                  {pageMatches.map((item) => {
                    const flatIndex = flat.findIndex(
                      (e) => e.kind === "page" && e.item.href === item.href,
                    );
                    const active = flatIndex === safeActiveIndex;
                    const Icon = item.icon;
                    return (
                      <button
                        type="button"
                        key={item.href}
                        onMouseEnter={() => setActiveIndex(flatIndex)}
                        onClick={() => go(item.href)}
                        className={cn(
                          "flex w-full items-center gap-2.5 rounded-lg px-2.5 py-2 text-left text-[13px]",
                          active
                            ? "metal-copper-surface text-black"
                            : "text-foreground hover:bg-copper-gradient-08",
                        )}
                      >
                        <Icon className="h-3.5 w-3.5 shrink-0" />
                        <span className="min-w-0 flex-1 truncate">{item.label}</span>
                        {active && <span className="shrink-0 text-xs">↵</span>}
                      </button>
                    );
                  })}
                </div>
              )}

              {REMOTE_ORDER.map((type) => {
                const group = remoteResults.filter((r) => r.type === type);
                if (group.length === 0) return null;
                const Icon = REMOTE_ICON[type];
                return (
                  <div key={type} className="mb-1.5">
                    <p className="px-2.5 pb-1 text-[10px] font-bold tracking-[0.1em] text-muted uppercase">
                      {REMOTE_LABEL[type]}
                    </p>
                    {group.map((r) => {
                      const flatIndex = flat.findIndex(
                        (e) => e.kind === "remote" && e.item.type === r.type && e.item.id === r.id,
                      );
                      const active = flatIndex === safeActiveIndex;
                      return (
                        <button
                          type="button"
                          key={`${r.type}-${r.id}`}
                          onMouseEnter={() => setActiveIndex(flatIndex)}
                          onClick={() => go(r.href)}
                          className={cn(
                            "flex w-full items-center gap-2.5 rounded-lg px-2.5 py-2 text-left",
                            active
                              ? "metal-copper-surface text-black"
                              : "hover:bg-copper-gradient-08",
                          )}
                        >
                          <Icon className="h-3.5 w-3.5 shrink-0" />
                          <span className="min-w-0 flex-1">
                            <span
                              className={cn(
                                "block truncate text-[13px]",
                                active ? "text-black" : "text-foreground",
                              )}
                            >
                              {r.title}
                            </span>
                            {r.subtitle && (
                              <span
                                className={cn(
                                  "block truncate text-[11px]",
                                  active ? "text-black/70" : "text-muted",
                                )}
                              >
                                {r.subtitle}
                              </span>
                            )}
                          </span>
                          {active && <span className="shrink-0 text-xs">↵</span>}
                        </button>
                      );
                    })}
                  </div>
                );
              })}

              {loading && (
                <p className="px-2.5 py-1.5 text-[11px] text-muted">Searching…</p>
              )}
              {!loading && !hasAnyMatch && (
                <p className="px-2.5 py-6 text-center text-[13px] text-muted">
                  No matches for &ldquo;{trimmed}&rdquo;
                </p>
              )}
            </>
          )}
        </div>

        <div className="flex items-center justify-between gap-3 border-t border-sidebar-divider bg-surface2 px-3.5 py-2">
          <span className="metal-copper-dim-text text-[10px] font-extrabold tracking-[0.1em] uppercase">
            Agent Accelerator
          </span>
          <div className="flex gap-3 text-[11px] text-muted">
            <span className="flex items-center gap-1">
              <kbd className="rounded border border-border px-1 py-0.5 text-[10px]">↑</kbd>
              <kbd className="rounded border border-border px-1 py-0.5 text-[10px]">↓</kbd>
              navigate
            </span>
            <span className="flex items-center gap-1">
              <kbd className="rounded border border-border px-1 py-0.5 text-[10px]">↵</kbd>
              select
            </span>
          </div>
        </div>
      </div>
    </div>
  );
}
