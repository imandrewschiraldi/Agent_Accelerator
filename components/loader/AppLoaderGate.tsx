"use client";

import { useEffect, useState } from "react";
import { AppLoader } from "./AppLoader";

// How long the CSS opacity transition below runs — the loader unmounts only
// once it's actually finished fading, so it never just vanishes mid-fade.
const FADE_MS = 600;

/** Mounted once in the root layout, so it runs on every real page load
 *  (login, or a hard refresh anywhere else) but never replays on an
 *  in-app Link navigation — those don't remount the root layout, only
 *  swap `children`, so `visible`'s initial `true` only happens once per
 *  actual load. The real page underneath is rendered immediately, not
 *  gated behind the loader — it just sits under this opaque overlay until
 *  `atlas:ready` fires and the overlay fades away to reveal it. */
export function AppLoaderGate({ children }: { children: React.ReactNode }) {
  const [visible, setVisible] = useState(true);
  const [fading, setFading] = useState(false);

  useEffect(() => {
    if (!visible) return;
    let fadeTimer: ReturnType<typeof setTimeout> | null = null;
    function onReady() {
      setFading(true);
      fadeTimer = setTimeout(() => setVisible(false), FADE_MS);
    }
    window.addEventListener("atlas:ready", onReady);
    return () => {
      window.removeEventListener("atlas:ready", onReady);
      if (fadeTimer) clearTimeout(fadeTimer);
    };
  }, [visible]);

  return (
    <>
      {children}
      {visible && (
        <div
          style={{
            opacity: fading ? 0 : 1,
            transition: `opacity ${FADE_MS}ms ease`,
            pointerEvents: fading ? "none" : "auto",
          }}
        >
          <AppLoader />
        </div>
      )}
    </>
  );
}
