"use client";

import { useEffect, useLayoutEffect, useState } from "react";
import { AppLoader } from "./AppLoader";

// How long the CSS opacity transition below runs — the loader unmounts only
// once it's actually finished fading, so it never just vanishes mid-fade.
const FADE_MS = 600;

// Set by app/login/page.tsx right before its hard navigation into the app,
// and nowhere else — a one-shot flag rather than a route check, so the
// loader plays exactly once per actual login (not on every refresh, not on
// /login itself, not after logging out) regardless of which page a session
// happens to land back on.
export const LOADER_FLAG_KEY = "atlas:show-loader";

/** Mounted once in the root layout, so it's present on every page, but only
 *  ever shows right after a real login — see LOADER_FLAG_KEY above. The
 *  flag is consumed (removed) the instant it's read, so a later refresh of
 *  the same tab never replays it. The real page underneath is rendered
 *  immediately, not gated behind the loader — it just sits under this
 *  opaque overlay until `atlas:ready` fires and the overlay fades away to
 *  reveal it. */
export function AppLoaderGate({ children }: { children: React.ReactNode }) {
  // Starts false on both server and client so hydration always agrees —
  // sessionStorage doesn't exist on the server, so branching on it inside
  // the initial render (rather than an effect) would make the client's
  // first render disagree with the server's, which breaks the whole tree's
  // hydration instead of just this one div.
  const [visible, setVisible] = useState(false);
  const [fading, setFading] = useState(false);

  // Layout effect, not a plain effect — runs synchronously before the
  // browser paints, so flipping `visible` to true here never shows a flash
  // of the real page underneath first.
  useLayoutEffect(() => {
    try {
      if (sessionStorage.getItem(LOADER_FLAG_KEY) !== "1") return;
      sessionStorage.removeItem(LOADER_FLAG_KEY);
      // eslint-disable-next-line react-hooks/set-state-in-effect
      setVisible(true);
    } catch {
      // Private browsing / storage disabled — just skip the boot animation.
    }
  }, []);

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
