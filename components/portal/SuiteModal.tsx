"use client";

import { useEffect, useState } from "react";
import { createPortal } from "react-dom";
import { motion, AnimatePresence } from "motion/react";
import { X } from "lucide-react";

/** The Outbound/Social Suite's own modal dialog — same portal/Escape/
 * backdrop-click behavior as the app's shared Modal, just styled with
 * suite-mockup.css's own card look (dark surface, plain title, no
 * uppercase/condensed chrome) instead of the rest of the app's dialog
 * styling, so a dialog opened from one of these pages doesn't suddenly
 * look like a different product. */
export function SuiteModal({
  open,
  onClose,
  title,
  children,
  maxWidth = 640,
}: {
  open: boolean;
  onClose: () => void;
  title: string;
  children: React.ReactNode;
  maxWidth?: number;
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

  if (!mounted) return null;

  return createPortal(
    <AnimatePresence>
      {open && (
        <motion.div
          className="suite-mock fixed inset-0 z-50 flex items-center justify-center p-4 backdrop-blur-sm"
          style={{ background: "rgba(0,0,0,0.7)" }}
          initial={{ opacity: 0 }}
          animate={{ opacity: 1 }}
          exit={{ opacity: 0 }}
          onClick={onClose}
        >
          <motion.div
            className="card"
            style={{ width: "100%", maxWidth, maxHeight: "85vh", padding: 0, overflow: "hidden" }}
            initial={{ scale: 0.95, opacity: 0, y: 10 }}
            animate={{ scale: 1, opacity: 1, y: 0 }}
            exit={{ scale: 0.97, opacity: 0 }}
            transition={{ type: "spring", stiffness: 320, damping: 28 }}
            onClick={(e) => e.stopPropagation()}
            role="dialog"
            aria-label={title}
          >
            <div style={{ maxHeight: "85vh", overflowY: "auto" }}>
              <div
                style={{
                  position: "sticky",
                  top: 0,
                  zIndex: 10,
                  display: "flex",
                  alignItems: "center",
                  justifyContent: "space-between",
                  borderBottom: "1px solid var(--sm-border)",
                  background: "var(--sm-surface-hi)",
                  padding: "16px 20px",
                }}
              >
                <h2 className="h2" style={{ fontSize: 16 }}>
                  {title}
                </h2>
                <button
                  type="button"
                  onClick={onClose}
                  aria-label="Close"
                  className="btn btn-ghost btn-sm"
                  style={{ padding: 6 }}
                >
                  <X width={16} height={16} />
                </button>
              </div>
              <div style={{ padding: 20 }}>{children}</div>
            </div>
          </motion.div>
        </motion.div>
      )}
    </AnimatePresence>,
    document.body,
  );
}
