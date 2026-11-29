"use client";

import { useSyncExternalStore } from "react";
import * as atlasVoice from "@/lib/atlasVoice";
import { AtlasNeuralGlobe } from "@/components/portal/overview/AtlasNeuralGlobe";

/** The Overview grid's A.T.L.A.S. tile — the animated neural-globe widget
 *  (see AtlasNeuralGlobe), rendered bare, not a bordered Card like its
 *  neighbors, so it reads as part of the page itself rather than a boxed
 *  widget (per explicit request). Pressing it both opens the Ask A.T.L.A.S.
 *  panel (reusing the exact same handler the real wake word already calls)
 *  and turns on hands-free mode, so "Hey Atlas" works right after without a
 *  separate step. The globe's own `active` prop is driven by the real
 *  voice status here, so its voice-ring/LISTENING readout reflects actual
 *  listening/speaking, not its own standalone demo toggle. */
export function AtlasHudWidget() {
  const voiceStatus = useSyncExternalStore(
    atlasVoice.subscribe,
    atlasVoice.getStatus,
    () => "off" as atlasVoice.VoiceStatus,
  );
  const conversationActive = useSyncExternalStore(
    atlasVoice.subscribe,
    atlasVoice.getConversationActive,
    () => false,
  );
  // "standby" + conversationActive is still actively listening — Atlas
  // just isn't mid-command — same distinction TopBarActions' pill makes.
  const active =
    voiceStatus === "capturing" ||
    voiceStatus === "speaking" ||
    (voiceStatus === "standby" && conversationActive);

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
      className="group relative mx-auto block aspect-square w-full max-w-[220px] cursor-pointer"
    >
      {/* A dark vignette behind the globe — its glow/lattice/HUD text were
          all designed to read against black (the standalone reference demo
          this was ported from was itself a black page) and wash out badly
          on light mode's near-white page background otherwise. Soft and
          edgeless (no visible border, fades to fully transparent well
          before the tile's own edges) so it still reads as part of the
          page rather than a boxed card — just a patch of dark behind the
          glow, not a panel. Unaffected in dark mode, where the page
          background is already this dark anyway. */}
      <div
        className="absolute inset-[-20%] rounded-full blur-2xl"
        style={{
          background:
            "radial-gradient(circle, rgba(8,6,4,0.92) 0%, rgba(8,6,4,0.75) 40%, rgba(8,6,4,0.35) 60%, transparent 78%)",
        }}
      />
      {/* Soft idle glow behind the globe — the globe itself already has its
          own core/bloom/voice-ring effects that intensify while active, so
          this stays a gentle constant backdrop rather than its own
          active-state animation. */}
      <div
        className="absolute inset-0 rounded-full opacity-40 blur-2xl transition-opacity duration-500 group-hover:opacity-60"
        style={{ background: "radial-gradient(circle, var(--copper-metal-hi) 0%, transparent 70%)" }}
      />
      <AtlasNeuralGlobe className="relative" active={active} />

      {/* Status caption underneath the globe */}
      <div className="absolute inset-x-0 bottom-[-22px] flex justify-center">
        <span className="font-condensed text-[9px] font-bold tracking-[0.1em] text-copper uppercase opacity-80">
          {active ? (voiceStatus === "speaking" ? "Speaking…" : "Listening…") : "Press or say “Hey Atlas”"}
        </span>
      </div>
    </button>
  );
}
