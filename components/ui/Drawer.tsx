"use client";

import { useEffect, useState } from "react";
import { createPortal } from "react-dom";
import { X } from "lucide-react";

/** A right-side sliding panel — same role as Modal (a focused task
 *  overlaying the page), but anchored to the right edge instead of
 *  centered, for anything tied to a specific list/row the user is working
 *  from (Add Contact, a smart list's own settings) rather than a global
 *  action. Mirrors FiltersDrawer's own established positioning/styling
 *  (fixed inset-0 + justify-end, a bordered panel sliding in from the
 *  right) as a shared component instead of each caller reimplementing it.
 *
 *  Portals to document.body for the same reason Modal does — escapes any
 *  ancestor's `overflow`/stacking/`display: none` quirks once, here,
 *  rather than every caller needing to route around it. */
export function Drawer({
  open,
  onClose,
  title,
  children,
  footer,
  widthClassName = "max-w-md",
}: {
  open: boolean;
  onClose: () => void;
  title: string;
  children: React.ReactNode;
  // Pinned below the scrolling content, above the panel's bottom edge —
  // Cancel/Save-style actions that should never scroll out of reach.
  footer?: React.ReactNode;
  widthClassName?: string;
}) {
  const [mounted, setMounted] = useState(false);
  useEffect(() => {
    // eslint-disable-next-line react-hooks/set-state-in-effect
    setMounted(true);
  }, []);

  useEffect(() => {
    if (!open) return;
    function onKeyDown(e: KeyboardEvent) {
      if (e.key === "Escape") onClose();
    }
    document.addEventListener("keydown", onKeyDown);
    return () => document.removeEventListener("keydown", onKeyDown);
  }, [open, onClose]);

  if (!mounted || !open) return null;

  return createPortal(
    <div className="fixed inset-0 z-50 flex justify-end">
      <div className="absolute inset-0 bg-black/70 backdrop-blur-sm" onClick={onClose} />
      <div
        className={`relative flex h-full w-full ${widthClassName} flex-col border-l border-border bg-surface shadow-[0_0_60px_rgba(0,0,0,0.6)]`}
        role="dialog"
        aria-label={title}
      >
        <div className="flex shrink-0 items-center justify-between border-b border-border px-6 py-4">
          <h2 className="font-condensed text-lg font-extrabold tracking-wide text-white uppercase">{title}</h2>
          <button
            type="button"
            onClick={onClose}
            aria-label="Close"
            className="flex h-8 w-8 items-center justify-center rounded-full text-muted transition-colors hover:bg-surface2 hover:text-white"
          >
            <X className="h-4.5 w-4.5" />
          </button>
        </div>
        <div className="flex-1 overflow-y-auto p-6">{children}</div>
        {footer && <div className="shrink-0 border-t border-border p-4">{footer}</div>}
      </div>
    </div>,
    document.body,
  );
}
