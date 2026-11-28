"use client";

import { useSyncExternalStore } from "react";
import * as atlasVoice from "@/lib/atlasVoice";

// A deterministic scatter of thin "filament" rays radiating from center —
// styled after the agency's own fiery reference photo (chaotic radiating
// light lines, warm amber/orange), but built from real moving SVG elements
// rather than a static raster image, so the whole thing is actually
// circular (not a squared-off photo) and genuinely animates rather than
// sitting still. Fixed angles/lengths (not Math.random()) so this renders
// identically every time rather than reshuffling on each re-render.
const FILAMENTS = Array.from({ length: 48 }, (_, i) => {
  const angle = (i * 360) / 48 + (i % 5) * 3;
  const length = 55 + ((i * 37) % 35);
  const width = 0.5 + ((i * 13) % 3) * 0.4;
  return { angle, length, width, opacity: 0.35 + ((i * 7) % 5) * 0.1 };
});

/** The Overview grid's A.T.L.A.S. tile — a fully circular, continuously
 *  animating HUD built from live SVG (not a static photo/logo), not a
 *  bordered Card like its neighbors, so it reads as part of the page
 *  itself rather than a boxed widget. Pressing it both opens the Ask
 *  A.T.L.A.S. panel (reusing the exact same handler the real wake word
 *  already calls) and turns on hands-free mode, so "Hey Atlas" works right
 *  after without a separate step. Speed/brightness react live to the same
 *  voice status the header pill shows. */
export function AtlasHudWidget() {
  const voiceStatus = useSyncExternalStore(
    atlasVoice.subscribe,
    atlasVoice.getStatus,
    () => "off" as atlasVoice.VoiceStatus,
  );
  const active = voiceStatus === "capturing" || voiceStatus === "speaking";

  function activate() {
    if (voiceStatus === "off" || voiceStatus === "unsupported") {
      atlasVoice.enableHandsFree();
    }
    atlasVoice.triggerWakeManually();
  }

  return (
    <button
      type="button"
      onClick={activate}
      aria-label="Activate A.T.L.A.S. — or say Hey Atlas"
      title="Click, or say “Hey Atlas”"
      className="group relative mx-auto block aspect-square w-full max-w-[220px] cursor-pointer rounded-full"
    >
      {/* Glow bloom behind the dial — brightens while active, a soft idle
          pulse/hover glow otherwise. */}
      <div
        className={`absolute inset-0 rounded-full blur-2xl transition-opacity duration-500 ${active ? "opacity-90" : "opacity-45 group-hover:opacity-70"}`}
        style={{ background: "radial-gradient(circle, #e8954a 0%, #b8551f 35%, transparent 70%)" }}
      />

      <svg viewBox="0 0 200 200" className="relative h-full w-full overflow-visible rounded-full">
        <defs>
          <radialGradient id="atlas-core" cx="50%" cy="50%" r="50%">
            <stop offset="0%" stopColor="#ffd9a0" />
            <stop offset="30%" stopColor="#f0923f" />
            <stop offset="65%" stopColor="#8a3d15" />
            <stop offset="100%" stopColor="#1a0d05" stopOpacity="0" />
          </radialGradient>
          <clipPath id="atlas-circle">
            <circle cx="100" cy="100" r="98" />
          </clipPath>
        </defs>

        <g clipPath="url(#atlas-circle)">
          {/* Dark base disc so the filaments/core read against black, same
              as the reference photo's background, not the page behind it. */}
          <circle cx="100" cy="100" r="98" fill="#0a0604" />

          {/* Core glow */}
          <circle cx="100" cy="100" r="80" fill="url(#atlas-core)" opacity={active ? 1 : 0.75} />

          {/* The chaotic radiating filaments — two counter-rotating layers
              at different speeds reads as genuine shimmering energy rather
              than a single flat spinning wheel. */}
          <g
            className={active ? "animate-[spin_7s_linear_infinite]" : "animate-[spin_50s_linear_infinite]"}
            style={{ transformOrigin: "100px 100px" }}
          >
            {FILAMENTS.map((f, i) => (
              <line
                key={i}
                x1="100"
                y1="100"
                x2="100"
                y2={100 - f.length}
                stroke="#ffb066"
                strokeWidth={f.width}
                opacity={active ? Math.min(1, f.opacity + 0.25) : f.opacity}
                transform={`rotate(${f.angle} 100 100)`}
              />
            ))}
          </g>
          <g
            className={active ? "animate-[spin_11s_linear_infinite_reverse]" : "animate-[spin_70s_linear_infinite_reverse]"}
            style={{ transformOrigin: "100px 100px" }}
          >
            {FILAMENTS.slice(0, 24).map((f, i) => (
              <line
                key={i}
                x1="100"
                y1="100"
                x2="100"
                y2={100 - (f.length - 15)}
                stroke="#ffe0ad"
                strokeWidth={f.width * 0.7}
                opacity={(active ? f.opacity + 0.2 : f.opacity) * 0.6}
                transform={`rotate(${f.angle + 180} 100 100)`}
              />
            ))}
          </g>
        </g>

        {/* Fixed outer + inner frame rings, on top of the clipped glow */}
        <circle cx="100" cy="100" r="92" fill="none" stroke="#f0923f" strokeWidth="1.5" opacity="0.55" />
        <circle cx="100" cy="100" r="78" fill="none" stroke="#ffb066" strokeWidth="1" opacity="0.35" />

        {/* Bright swept arc — a radar sweep, faster and brighter while active */}
        <circle
          cx="100"
          cy="100"
          r="85"
          fill="none"
          stroke="#ffd9a0"
          strokeWidth="3"
          strokeDasharray="36 530"
          opacity={active ? 1 : 0.75}
          className={active ? "animate-[spin_2.2s_linear_infinite]" : "animate-[spin_9s_linear_infinite]"}
          style={{ transformOrigin: "100px 100px" }}
        />
      </svg>

      {/* Center label — real text, not baked into any image */}
      <div className="pointer-events-none absolute inset-0 flex flex-col items-center justify-center">
        <span className="font-condensed text-lg font-extrabold tracking-[0.18em] text-white uppercase drop-shadow-[0_0_10px_rgba(240,146,63,0.9)]">
          Atlas
        </span>
      </div>

      {/* Status caption underneath the dial */}
      <div className="absolute inset-x-0 bottom-[-22px] flex justify-center">
        <span className="font-condensed text-[9px] font-bold tracking-[0.1em] text-copper uppercase opacity-80">
          {active ? (voiceStatus === "speaking" ? "Speaking…" : "Listening…") : "Press or say “Hey Atlas”"}
        </span>
      </div>
    </button>
  );
}
