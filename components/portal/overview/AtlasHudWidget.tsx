"use client";

import { useEffect, useRef, useSyncExternalStore } from "react";
import * as atlasVoice from "@/lib/atlasVoice";

const SIZE = 220; // logical CSS pixels — canvas internal resolution is this × devicePixelRatio
const PARTICLE_COUNT = 140;

type Particle = {
  angle: number;
  baseRadius: number;
  jitterAmp: number;
  jitterPhase: number;
  jitterSpeed: number;
  angularSpeed: number;
  size: number;
  hue: number; // 0 = deep orange, 1 = pale gold
};

// Fixed seed-like generation (not true Math.random() reliance on every
// render — the particle array is built once per mount, in a ref) so each
// ember gets its own orbit radius/speed/phase, reading as organic drifting
// fire rather than a uniform spinning ring.
function makeParticles(): Particle[] {
  return Array.from({ length: PARTICLE_COUNT }, () => ({
    angle: Math.random() * Math.PI * 2,
    baseRadius: 14 + Math.random() * 78,
    jitterAmp: 2 + Math.random() * 8,
    jitterPhase: Math.random() * Math.PI * 2,
    jitterSpeed: 0.3 + Math.random() * 0.6,
    angularSpeed: (0.05 + Math.random() * 0.18) * (Math.random() < 0.5 ? 1 : -1),
    size: 0.6 + Math.random() * 1.8,
    hue: Math.random(),
  }));
}

/** The Overview grid's A.T.L.A.S. tile — a glowing orb of drifting embers on
 *  a fully transparent background (no disc/frame behind it), drawn live on
 *  a canvas rather than any static image, so it reads as a floating light
 *  source sitting directly on the page rather than a boxed widget. Pressing
 *  it both opens the Ask A.T.L.A.S. panel (reusing the exact same handler
 *  the real wake word already calls) and turns on hands-free mode, so "Hey
 *  Atlas" works right after without a separate step. The orb speeds up and
 *  brightens live while Atlas is listening or speaking. */
export function AtlasHudWidget() {
  const voiceStatus = useSyncExternalStore(
    atlasVoice.subscribe,
    atlasVoice.getStatus,
    () => "off" as atlasVoice.VoiceStatus,
  );
  const active = voiceStatus === "capturing" || voiceStatus === "speaking";
  const activeRef = useRef(active);
  useEffect(() => {
    activeRef.current = active;
  }, [active]);

  const canvasRef = useRef<HTMLCanvasElement>(null);
  const particlesRef = useRef<Particle[] | null>(null);

  useEffect(() => {
    const canvas = canvasRef.current;
    if (!canvas) return;
    const ctx = canvas.getContext("2d");
    if (!ctx) return;

    particlesRef.current ??= makeParticles();
    const particles = particlesRef.current;

    const dpr = window.devicePixelRatio || 1;
    canvas.width = SIZE * dpr;
    canvas.height = SIZE * dpr;
    ctx.scale(dpr, dpr);

    const center = SIZE / 2;
    let raf = 0;
    let lastTime = performance.now();

    function frame(now: number) {
      const dt = Math.min(0.05, (now - lastTime) / 1000);
      lastTime = now;
      const speedMul = activeRef.current ? 2.6 : 1;
      const brightnessMul = activeRef.current ? 1.4 : 1;

      ctx!.clearRect(0, 0, SIZE, SIZE);

      // Core glow — a soft radial bloom at the center, under the embers.
      // Logical (unscaled) pixels — the context is already scaled by dpr.
      const coreRadius = activeRef.current ? 44 : 34;
      const gradient = ctx!.createRadialGradient(center, center, 0, center, center, coreRadius);
      gradient.addColorStop(0, `rgba(255, 221, 170, ${0.85 * brightnessMul})`);
      gradient.addColorStop(0.4, `rgba(240, 146, 63, ${0.55 * brightnessMul})`);
      gradient.addColorStop(1, "rgba(138, 61, 21, 0)");
      ctx!.fillStyle = gradient;
      ctx!.beginPath();
      ctx!.arc(center, center, coreRadius, 0, Math.PI * 2);
      ctx!.fill();

      for (const p of particles) {
        p.angle += p.angularSpeed * speedMul * dt;
        const jitter = Math.sin(now / 1000 * p.jitterSpeed + p.jitterPhase) * p.jitterAmp;
        const r = p.baseRadius + jitter;
        const x = center + Math.cos(p.angle) * r;
        const y = center + Math.sin(p.angle) * r;

        // hue 0 → deep orange, hue 1 → pale gold
        const red = 255;
        const green = Math.round(140 + p.hue * 100);
        const blue = Math.round(60 + p.hue * 140);
        const opacity = (0.4 + p.hue * 0.5) * brightnessMul;

        ctx!.beginPath();
        ctx!.fillStyle = `rgba(${red}, ${green}, ${blue}, ${Math.min(1, opacity)})`;
        ctx!.shadowColor = `rgba(255, 180, 100, ${0.8 * brightnessMul})`;
        ctx!.shadowBlur = 6 * brightnessMul;
        ctx!.arc(x, y, p.size * (activeRef.current ? 1.2 : 1), 0, Math.PI * 2);
        ctx!.fill();
      }

      raf = requestAnimationFrame(frame);
    }

    raf = requestAnimationFrame(frame);
    return () => cancelAnimationFrame(raf);
  }, []);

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
      className="group relative mx-auto block cursor-pointer"
      style={{ width: SIZE, height: SIZE }}
    >
      <canvas
        ref={canvasRef}
        width={SIZE}
        height={SIZE}
        style={{ width: SIZE, height: SIZE }}
        className="pointer-events-none absolute inset-0"
      />

      {/* Center label — real text, not part of any image or canvas drawing */}
      <div className="pointer-events-none absolute inset-0 flex items-center justify-center">
        <span className="font-condensed text-lg font-extrabold tracking-[0.18em] text-white uppercase drop-shadow-[0_0_10px_rgba(240,146,63,0.9)]">
          Atlas
        </span>
      </div>

      {/* Status caption underneath the orb */}
      <div className="absolute inset-x-0 bottom-[-22px] flex justify-center">
        <span className="font-condensed text-[9px] font-bold tracking-[0.1em] text-copper uppercase opacity-80">
          {active ? (voiceStatus === "speaking" ? "Speaking…" : "Listening…") : "Press or say “Hey Atlas”"}
        </span>
      </div>
    </button>
  );
}
