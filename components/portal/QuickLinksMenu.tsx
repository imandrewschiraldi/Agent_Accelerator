"use client";

import { useEffect, useRef, useState } from "react";
import Image from "next/image";
import { Grip } from "lucide-react";
import { QuickLink } from "@/lib/quickLinks";
import { Skeleton } from "@/components/ui/Skeleton";

/**
 * A 3x3-grid "apps" trigger next to the theme toggle — opens a small panel
 * of outside-platform shortcuts (training camp, FFL's own portal, licensing
 * tools) that open in a new tab instead of leaving this one. Admin-managed
 * (components/admin/QuickLinksAdminPanel.tsx) — fetched fresh on every open
 * rather than once on mount, so an admin's edit shows up without a reload.
 */
export function QuickLinksMenu() {
  const [open, setOpen] = useState(false);
  const [links, setLinks] = useState<QuickLink[]>([]);
  const [loading, setLoading] = useState(true);
  const containerRef = useRef<HTMLDivElement>(null);

  useEffect(() => {
    if (!open) return;
    fetch("/api/portal/quick-links")
      .then((res) => res.json())
      .then((data) => setLinks(data.links ?? []))
      .catch(() => {})
      .finally(() => setLoading(false));
  }, [open]);

  useEffect(() => {
    if (!open) return;
    function onClickOutside(e: MouseEvent) {
      if (containerRef.current && !containerRef.current.contains(e.target as Node)) {
        setOpen(false);
      }
    }
    document.addEventListener("mousedown", onClickOutside);
    return () => document.removeEventListener("mousedown", onClickOutside);
  }, [open]);

  return (
    <div ref={containerRef} className="relative">
      <button
        type="button"
        onClick={() => setOpen((o) => !o)}
        aria-label="Quick links"
        title="Quick links"
        className="flex h-9 w-9 shrink-0 items-center justify-center text-muted transition-colors hover:text-foreground"
      >
        <Grip className="h-5 w-5" />
      </button>

      {open && (
        <div className="absolute top-full right-0 z-20 mt-2 w-64 rounded-[10px] border border-border bg-surface p-3 shadow-lg">
          {loading ? (
            <Skeleton rows={2} rowHeight={10} className="px-2 py-1" />
          ) : links.length === 0 ? (
            <p className="p-2 text-center text-xs text-muted">No quick links yet.</p>
          ) : (
            <div className="grid grid-cols-2 gap-2">
              {links.map((link) => (
                <a
                  key={link.id}
                  href={link.url}
                  target="_blank"
                  rel="noopener noreferrer"
                  onClick={() => setOpen(false)}
                  className="rounded-lg transition-opacity hover:opacity-80"
                >
                  <div className="flex flex-col items-center gap-1">
                    {link.logoUrl ? (
                      <Image
                        src={link.logoUrl}
                        alt={link.name}
                        width={200}
                        height={200}
                        unoptimized
                        className="h-16 w-full rounded-lg object-contain"
                      />
                    ) : (
                      <div className="flex h-16 w-full items-center justify-center rounded-lg bg-surface2 text-xs font-bold text-muted">
                        {link.name}
                      </div>
                    )}
                    <span className="line-clamp-1 text-[11px] font-semibold text-foreground">{link.name}</span>
                  </div>
                </a>
              ))}
            </div>
          )}
        </div>
      )}
    </div>
  );
}
