"use client";

import { useEffect, useRef } from "react";
import { Michroma, IBM_Plex_Mono } from "next/font/google";

// Ported from a standalone HTML/canvas demo (geodesic neural globe: a
// subdividied icosphere lattice with travelling light pulses, a scan
// plane, a voice ring, and an instrument bezel) into a single reusable,
// self-contained component — same math/visuals, but:
//  - sized to whatever box its parent gives it (not the browser window)
//  - every class/keyframe name is uniquely prefixed so none of this CSS
//    can affect, or be affected by, anything else on the page
//  - the animation loop, HUD interval, ResizeObserver, and DOM listeners
//    are all torn down on unmount instead of leaking forever
//
// Only a weight-400 Michroma letterform exists at all (the wordmark), and
// IBM Plex Mono needs 400/500 for the HUD readouts and status line — both
// loaded locally here (not in the root layout) since nothing else in the
// app uses either.
const michroma = Michroma({
  weight: "400",
  subsets: ["latin"],
  variable: "--font-atlas-wordmark",
});
const plexMono = IBM_Plex_Mono({
  weight: ["400", "500"],
  subsets: ["latin"],
  variable: "--font-atlas-hud",
});

// ---- geodesic icosphere geometry ----
// Pure and deterministic (no randomness, no DOM) — built once when this
// module first loads and never mutated again afterward, so every mounted
// instance can safely share the same V/F/E/NB arrays instead of redoing
// this subdivision on every mount.
const PHI = (1 + Math.sqrt(5)) / 2;
function norm(v: number[]): number[] {
  const l = Math.hypot(...v);
  return v.map((c) => c / l);
}
const ICO_V: number[][] = [
  [-1, PHI, 0], [1, PHI, 0], [-1, -PHI, 0], [1, -PHI, 0],
  [0, -1, PHI], [0, 1, PHI], [0, -1, -PHI], [0, 1, -PHI],
  [PHI, 0, -1], [PHI, 0, 1], [-PHI, 0, -1], [-PHI, 0, 1],
].map(norm);
let ICO_F: number[][] = [
  [0, 11, 5], [0, 5, 1], [0, 1, 7], [0, 7, 10], [0, 10, 11],
  [1, 5, 9], [5, 11, 4], [11, 10, 2], [10, 7, 6], [7, 1, 8],
  [3, 9, 4], [3, 4, 2], [3, 2, 6], [3, 6, 8], [3, 8, 9],
  [4, 9, 5], [2, 4, 11], [6, 2, 10], [8, 6, 7], [9, 8, 1],
];
for (let s = 0; s < 3; s++) {
  const cache: Record<string, number> = {};
  const nf: number[][] = [];
  const mid = (a: number, b: number): number => {
    const key = a < b ? `${a}_${b}` : `${b}_${a}`;
    if (cache[key] != null) return cache[key];
    ICO_V.push(
      norm([
        (ICO_V[a][0] + ICO_V[b][0]) / 2,
        (ICO_V[a][1] + ICO_V[b][1]) / 2,
        (ICO_V[a][2] + ICO_V[b][2]) / 2,
      ]),
    );
    return (cache[key] = ICO_V.length - 1);
  };
  for (const [a, b, c] of ICO_F) {
    const ab = mid(a, b), bc = mid(b, c), ca = mid(c, a);
    nf.push([a, ab, ca], [b, bc, ab], [c, ca, bc], [ab, bc, ca]);
  }
  ICO_F = nf;
}
const ICO_NV = ICO_V.length;
const ICO_E: [number, number][] = [];
const ICO_NB: number[][] = ICO_V.map(() => []);
{
  const seen = new Set<number>();
  for (const [a, b, c] of ICO_F) {
    for (const [p, q] of [[a, b], [b, c], [c, a]] as const) {
      const key = p < q ? p * 4096 + q : q * 4096 + p;
      if (!seen.has(key)) {
        seen.add(key);
        ICO_E.push([p, q]);
        ICO_NB[p].push(q);
        ICO_NB[q].push(p);
      }
    }
  }
}

const rnd = (a: number, b: number) => a + Math.random() * (b - a);
const ease = (x: number) => (x <= 0 ? 0 : x >= 1 ? 1 : 1 - Math.pow(1 - x, 3));
const clamp = (x: number, a: number, b: number) => Math.max(a, Math.min(b, x));
const col = (d: number, a: number) => `hsla(${24 + d * 18},100%,${50 + d * 28}%,${a})`;
const NAME = "A.T.L.A.S";
const GLYPHS = "ABCDEFGHJKLMNPRSTUVXYZ0123456789";

type Pulse = { a: number; prev: number; b: number; p: number; sp: number; hops: number };

export function AtlasNeuralGlobe({
  className,
  active,
}: {
  className?: string;
  // Omit this to get the original standalone demo behavior (its own
  // click-to-toggle/double-click-to-restart interactivity, rendered as its
  // own role="button"). Pass a boolean to hand control to a consumer
  // instead — e.g. driven by this app's real A.T.L.A.S. voice status —
  // which also drops the globe's own click handling and button semantics,
  // since a consumer doing this is expected to own the actual click
  // target (nesting one interactive element inside another is invalid).
  active?: boolean;
}) {
  const stageRef = useRef<HTMLDivElement>(null);
  const activeRef = useRef(active);
  useEffect(() => {
    activeRef.current = active;
  }, [active]);
  const canvasRef = useRef<HTMLCanvasElement>(null);
  const clockRef = useRef<HTMLElement>(null);
  const dateRef = useRef<HTMLElement>(null);
  const coreRef = useRef<HTMLElement>(null);
  const nodesRef = useRef<HTMLElement>(null);
  const linkRef = useRef<HTMLElement>(null);
  const latRef = useRef<HTMLElement>(null);
  const wordRef = useRef<HTMLDivElement>(null);
  const statusRef = useRef<HTMLDivElement>(null);

  useEffect(() => {
    const stage = stageRef.current;
    const cv = canvasRef.current;
    if (!stage || !cv) return;
    const ctx = cv.getContext("2d");
    if (!ctx) return;

    // Captured once at mount — a consumer either drives this instance via
    // the `active` prop for its whole lifetime, or never does; the live
    // value when controlled flows through activeRef instead, read fresh
    // every frame below, without needing to re-run this whole setup
    // effect (which would replay the boot sequence) on every change.
    const controlled = active !== undefined;

    // Off-screen buffers — never appended to the DOM, just drawn into and
    // then composited onto the visible canvas each frame (scene + a
    // downsampled/blurred bloom pass).
    const sc = document.createElement("canvas");
    const sx = sc.getContext("2d");
    const bl = document.createElement("canvas");
    const bx = bl.getContext("2d");
    if (!sx || !bx) return;

    const reduce = window.matchMedia("(prefers-reduced-motion: reduce)").matches;
    const hasFilter = "filter" in bx;

    let W = 0, H = 0, dpr = 1, R = 0, k = 1;

    // Per-mount randomized state — fresh every time this component mounts,
    // never shared with another instance (unlike the pure ICO_* geometry
    // above).
    const scatter = ICO_V.map(() => {
      const u = rnd(-1, 1), th = rnd(0, 6.283), r = rnd(1.6, 3.2), s = Math.sqrt(1 - u * u);
      return [s * Math.cos(th) * r, u * r, s * Math.sin(th) * r];
    });
    const delay = ICO_V.map((v) => (v[1] + 1) / 2 * 0.6 + Math.random() * 0.25);
    const PX = new Float32Array(ICO_NV);
    const PY = new Float32Array(ICO_NV);
    const PD = new Float32Array(ICO_NV);
    const PR = new Float32Array(ICO_NV);
    const PF = new Float32Array(ICO_NV);

    function spawn(): Pulse {
      const a = Math.floor(Math.random() * ICO_NV);
      return {
        a,
        prev: a,
        b: ICO_NB[a][Math.floor(Math.random() * ICO_NB[a].length)],
        p: Math.random(),
        sp: rnd(1.6, 3.2),
        hops: Math.floor(rnd(5, 14)),
      };
    }
    const pulses: Pulse[] = Array.from({ length: 42 }, spawn);

    function size() {
      dpr = Math.min(window.devicePixelRatio || 1, 2);
      W = cv!.clientWidth;
      H = cv!.clientHeight;
      for (const c of [cv!, sc]) {
        c.width = W * dpr;
        c.height = H * dpr;
      }
      bl.width = Math.max(1, (W * dpr / 4) | 0);
      bl.height = Math.max(1, (H * dpr / 4) | 0);
      R = Math.min(W, H) * 0.29;
      k = Math.min(W, H) / 600;
    }
    const ro = new ResizeObserver(size);
    ro.observe(cv);
    size();

    let t = 0, bootT = reduce ? 10 : 0, last = performance.now(), talk = 0, talkTarget = 0;
    let lastDt = 0;
    let lastWord = "", lastStatus = "";

    function setText() {
      let w = "";
      for (let i = 0; i < NAME.length; i++) {
        const at = 1.5 + i * 0.13;
        if (bootT >= at + 0.18) w += NAME[i];
        else if (bootT >= at) w += NAME[i] === "." ? "." : GLYPHS[(Math.random() * GLYPHS.length) | 0];
      }
      if (w !== lastWord && wordRef.current) {
        wordRef.current.textContent = w;
        lastWord = w;
      }
      const s = bootT < 1.2 ? "INITIALIZING" : bootT < 2.9 ? "CALIBRATING" : talk > 0.5 || talkTarget ? "LISTENING" : "ONLINE";
      if (s !== lastStatus && statusRef.current) {
        statusRef.current.innerHTML = `<i></i>${s}`;
        lastStatus = s;
      }
      stage!.classList.toggle("atlasGlobe-on", bootT > 2.4);
      if (nodesRef.current) {
        nodesRef.current.textContent = String(Math.min(ICO_NV, Math.floor(ease(bootT / 2.2) * ICO_NV)));
      }
    }

    function tickHud() {
      const d = new Date();
      if (clockRef.current) clockRef.current.textContent = d.toLocaleTimeString([], { hour12: false });
      if (dateRef.current) {
        dateRef.current.textContent = d
          .toLocaleDateString([], { weekday: "short", month: "short", day: "2-digit" })
          .toUpperCase();
      }
      if (coreRef.current) coreRef.current.textContent = (97.4 + Math.sin(t * 0.7) * 1.1 + Math.random() * 0.4).toFixed(1);
      if (latRef.current) latRef.current.textContent = String(Math.round(12 + Math.random() * 9 + talk * 6)).padStart(2, "0");
      if (linkRef.current) linkRef.current.textContent = bootT < 2.9 ? "SYNC" : "STABLE";
    }

    function drawScene(g: CanvasRenderingContext2D) {
      g.setTransform(dpr, 0, 0, dpr, 0, 0);
      g.clearRect(0, 0, W, H);
      g.globalCompositeOperation = "lighter";
      g.lineCap = "round";
      const cx = W / 2, cy = H / 2;
      const boot = clamp(bootT / 2.6, 0, 1);
      const voice = talk * (0.45 + 0.55 * Math.abs(Math.sin(t * 3.1) * Math.sin(t * 1.7 + 1)));
      const breathe = 1 + Math.sin(t * 1.4) * 0.012 + voice * 0.035;
      const ry = t * 0.11, tx = 0.38;
      const cY = Math.cos(ry), sY = Math.sin(ry), cX = Math.cos(tx), sX = Math.sin(tx);
      const scanH = Math.sin(t * 0.55) * 0.92, scanOn = clamp((bootT - 2.6) / 0.8, 0, 1);

      for (let i = 0; i < ICO_NV; i++) {
        const e = ease(clamp((bootT - delay[i]) / 1.4, 0, 1));
        const v = ICO_V[i], s = scatter[i];
        let x = s[0] + (v[0] - s[0]) * e;
        let y = s[1] + (v[1] - s[1]) * e;
        let z = s[2] + (v[2] - s[2]) * e;
        x *= breathe; y *= breathe; z *= breathe;
        const x1 = x * cY - z * sY, z1 = x * sY + z * cY;
        const y2 = y * cX - z1 * sX, z2 = y * sX + z1 * cX;
        const per = 1 + z2 * 0.14;
        PX[i] = cx + x1 * R * per;
        PY[i] = cy + y2 * R * per;
        PD[i] = clamp((z2 + 1) / 2, 0, 1);
        PR[i] = Math.min(1, (x1 * x1 + y2 * y2) * 1.25);
        PF[i] = scanOn * Math.max(0, 1 - Math.abs(y - scanH) / 0.07);
      }

      const cr = R * (0.55 + voice * 0.12);
      const gr = g.createRadialGradient(cx, cy, 0, cx, cy, cr);
      gr.addColorStop(0, `rgba(255,210,140,${(0.5 + voice * 0.3) * boot})`);
      gr.addColorStop(0.3, `rgba(255,130,30,${0.2 * boot})`);
      gr.addColorStop(1, "rgba(255,90,0,0)");
      g.fillStyle = gr;
      g.beginPath();
      g.arc(cx, cy, cr, 0, 7);
      g.fill();

      const edgeFade = clamp((bootT - 0.9) / 1.2, 0, 1);
      if (edgeFade > 0) {
        const B = 6;
        const paths = Array.from({ length: B }, () => new Path2D());
        for (const [a, b] of ICO_E) {
          const d = (PD[a] + PD[b]) / 2, rim = (PR[a] + PR[b]) / 2, f = Math.max(PF[a], PF[b]);
          const inten = Math.min(1, d * d * (0.3 + 0.7 * rim) + f * 0.8);
          const bi = Math.min(B - 1, (inten * B) | 0);
          paths[bi].moveTo(PX[a], PY[a]);
          paths[bi].lineTo(PX[b], PY[b]);
        }
        for (let i = 0; i < B; i++) {
          const n = (i + 0.5) / B;
          g.strokeStyle = col(n, (0.03 + n * 0.42) * edgeFade);
          g.lineWidth = (0.5 + n * 1.1) * k;
          g.stroke(paths[i]);
        }
      }

      for (let i = 0; i < ICO_NV; i++) {
        const d = PD[i], f = PF[i], a = (0.12 + 0.88 * d * d) * (0.35 + 0.65 * PR[i]) + f;
        if (a < 0.06) continue;
        const r = (0.7 + d * 1.5 + f * 2.2) * k;
        g.fillStyle = f > 0.3 ? `rgba(255,240,210,${Math.min(1, a)})` : col(d, Math.min(1, a));
        g.beginPath();
        g.arc(PX[i], PY[i], r, 0, 7);
        g.fill();
      }

      if (boot > 0.85) {
        const dt = lastDt * (1 + talk * 1.6);
        for (let j = 0; j < pulses.length; j++) {
          const q = pulses[j];
          q.p += dt * q.sp;
          if (q.p >= 1) {
            q.p -= 1;
            q.hops--;
            if (q.hops <= 0) {
              pulses[j] = spawn();
              continue;
            }
            const nb = ICO_NB[q.b].filter((n) => n !== q.a);
            q.prev = q.a;
            q.a = q.b;
            q.b = nb[(Math.random() * nb.length) | 0];
          }
          const { a, b, prev, p } = q;
          const d = (PD[a] + PD[b]) / 2;
          const vis = (0.15 + 0.85 * d * d) * (0.4 + 0.6 * (PR[a] + PR[b]) / 2);
          const hx = PX[a] + (PX[b] - PX[a]) * p, hy = PY[a] + (PY[b] - PY[a]) * p;
          g.strokeStyle = `rgba(255,170,70,${0.35 * vis})`;
          g.lineWidth = 1.4 * k;
          g.beginPath();
          g.moveTo(PX[prev], PY[prev]);
          g.lineTo(PX[a], PY[a]);
          g.stroke();
          g.strokeStyle = `rgba(255,215,150,${0.9 * vis})`;
          g.lineWidth = 2 * k;
          g.beginPath();
          g.moveTo(PX[a], PY[a]);
          g.lineTo(hx, hy);
          g.stroke();
          g.fillStyle = `rgba(255,248,230,${vis})`;
          g.beginPath();
          g.arc(hx, hy, 2.4 * k, 0, 7);
          g.fill();
        }
      }

      if (scanOn > 0) {
        const rr = Math.sqrt(Math.max(0, 1 - scanH * scanH)) * breathe;
        let px = 0, py = 0;
        for (let i = 0; i <= 64; i++) {
          const a = (i / 64) * 6.283;
          const y2 = scanH * breathe * cX - rr * Math.sin(a) * sX;
          const z2 = scanH * breathe * sX + rr * Math.sin(a) * cX;
          const per = 1 + z2 * 0.14;
          const x = cx + rr * Math.cos(a) * R * per, y = cy + y2 * R * per;
          if (i) {
            const d = clamp((z2 + 1) / 2, 0, 1);
            g.strokeStyle = `rgba(255,200,120,${(0.08 + 0.6 * d) * scanOn})`;
            g.lineWidth = (0.8 + d * 1.6) * k;
            g.beginPath();
            g.moveTo(px, py);
            g.lineTo(x, y);
            g.stroke();
          }
          px = x; py = y;
        }
      }

      const ringOn = clamp((bootT - 1.8) / 1, 0, 1);
      if (ringOn > 0) {
        const N = 144, r0 = R * 1.16;
        g.lineWidth = 1.6 * k;
        for (let i = 0; i < N; i++) {
          const a = (i / N) * 6.283 - 1.5708, j = Math.min(i, N - i);
          const sh = Math.abs(
            Math.sin(j * 0.21 + t * 8.3) * Math.sin(j * 0.09 - t * 4.1) + 0.45 * Math.sin(j * 0.53 + t * 12.7),
          );
          const L = (2.5 + Math.sin(t * 1.4 + j * 0.15) * 1.2 + voice * sh * R * 0.16) * k * ringOn;
          const ca = Math.cos(a), sa = Math.sin(a);
          g.strokeStyle = `rgba(255,${(130 + Math.min(1, sh) * 70) | 0},${(40 + Math.min(1, sh) * 60) | 0},${(0.25 + 0.6 * Math.min(1, sh * voice * 1.5 + 0.15)) * ringOn})`;
          g.beginPath();
          g.moveTo(cx + ca * r0, cy + sa * r0);
          g.lineTo(cx + ca * (r0 + L), cy + sa * (r0 + L));
          g.stroke();
        }
      }

      const bezOn = clamp((bootT - 2.2) / 0.8, 0, 1);
      if (bezOn > 0) {
        const rb = R * 1.42;
        g.strokeStyle = `rgba(255,150,60,${0.28 * bezOn})`;
        g.lineWidth = k;
        g.beginPath();
        g.arc(cx, cy, rb, 0, 6.283 * bezOn);
        g.stroke();
        for (let i = 0; i < 72 * bezOn; i++) {
          const a = (i / 72) * 6.283 - 1.5708, maj = i % 6 === 0, l = (maj ? 9 : 4) * k;
          g.strokeStyle = `rgba(255,${maj ? 190 : 160},90,${maj ? 0.55 : 0.25})`;
          g.beginPath();
          g.moveTo(cx + Math.cos(a) * rb, cy + Math.sin(a) * rb);
          g.lineTo(cx + Math.cos(a) * (rb - l), cy + Math.sin(a) * (rb - l));
          g.stroke();
        }
        const my = cy + scanH * R * cX * breathe;
        g.fillStyle = `rgba(255,230,180,${0.9 * scanOn})`;
        for (const sgn of [-1, 1]) {
          const xx = cx + sgn * Math.sqrt(Math.max(0, rb * rb - (my - cy) ** 2));
          g.beginPath();
          g.moveTo(xx, my);
          g.lineTo(xx + sgn * 8 * k, my - 4 * k);
          g.lineTo(xx + sgn * 8 * k, my + 4 * k);
          g.closePath();
          g.fill();
        }
      }
      g.globalCompositeOperation = "source-over";
    }

    let raf = 0;
    function frame(now: number) {
      const dt = Math.min(0.05, (now - last) / 1000);
      last = now;
      const spd = reduce ? 0.2 : 1;
      lastDt = dt * spd;
      if (controlled) talkTarget = activeRef.current ? 1 : 0;
      talk += (talkTarget - talk) * Math.min(1, dt * 3);
      t += dt * spd * (1 + talk * 0.6);
      bootT += dt;
      drawScene(sx!);
      bx!.setTransform(1, 0, 0, 1, 0, 0);
      bx!.clearRect(0, 0, bl.width, bl.height);
      if (hasFilter) bx!.filter = "blur(3px)";
      bx!.drawImage(sc, 0, 0, bl.width, bl.height);
      if (hasFilter) bx!.filter = "none";
      ctx!.setTransform(1, 0, 0, 1, 0, 0);
      ctx!.clearRect(0, 0, cv!.width, cv!.height);
      ctx!.globalCompositeOperation = "lighter";
      ctx!.globalAlpha = 0.9;
      ctx!.drawImage(bl, 0, 0, cv!.width, cv!.height);
      ctx!.globalAlpha = 1;
      ctx!.drawImage(sc, 0, 0);
      ctx!.globalCompositeOperation = "source-over";
      setText();
      raf = requestAnimationFrame(frame);
    }
    raf = requestAnimationFrame(frame);
    const hudInterval = setInterval(tickHud, 1000);
    tickHud();

    // Mirrors the original demo's own interaction exactly: a single click
    // toggles talkTarget (frame() eases `talk` toward it, which drives the
    // voice-ring/LISTENING state), a double-click restarts the whole boot
    // sequence from zero. Only attached in standalone/demo mode — when
    // `active` is controlled externally, frame() overrides talkTarget from
    // activeRef every frame instead (see above), and this globe has no
    // button semantics of its own for a consumer to collide with.
    let clickTimer: ReturnType<typeof setTimeout> | null = null;
    const toggle = () => {
      talkTarget = talkTarget ? 0 : 1;
    };
    const onClick = () => {
      if (clickTimer) return;
      clickTimer = setTimeout(() => {
        clickTimer = null;
        toggle();
      }, 240);
    };
    const onDblClick = () => {
      if (clickTimer) clearTimeout(clickTimer);
      clickTimer = null;
      bootT = 0;
      talk = 0;
      talkTarget = 0;
    };
    const onKeyDown = (e: KeyboardEvent) => {
      if (e.key === "Enter" || e.key === " ") {
        e.preventDefault();
        toggle();
      }
      if (e.key === "r") bootT = 0;
    };
    if (!controlled) {
      stage.addEventListener("click", onClick);
      stage.addEventListener("dblclick", onDblClick);
      stage.addEventListener("keydown", onKeyDown);
    }

    return () => {
      cancelAnimationFrame(raf);
      clearInterval(hudInterval);
      ro.disconnect();
      if (!controlled) {
        stage.removeEventListener("click", onClick);
        stage.removeEventListener("dblclick", onDblClick);
        stage.removeEventListener("keydown", onKeyDown);
      }
    };
    // `active`'s initial value only decides controlled-vs-standalone mode
    // for this instance's whole lifetime; live updates flow through
    // activeRef instead of re-running this setup (which would replay the
    // boot sequence on every status change).
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, []);

  const controlled = active !== undefined;
  return (
    <div
      ref={stageRef}
      {...(!controlled && {
        role: "button",
        tabIndex: 0,
        "aria-label": "A.T.L.A.S. Tap to talk, double tap to restart",
      })}
      className={`atlasGlobe-stage ${michroma.variable} ${plexMono.variable} ${className ?? ""}`}
    >
      <canvas ref={canvasRef} className="atlasGlobe-canvas" />
      <div className="atlasGlobe-hud atlasGlobe-tl">
        <b ref={clockRef}>--:--:--</b>
        <span ref={dateRef}>----</span>
      </div>
      <div className="atlasGlobe-hud atlasGlobe-tr">
        <span>
          CORE <b ref={coreRef}>00.0</b>%
        </span>
        <span>
          NODES <b ref={nodesRef}>0</b>
        </span>
      </div>
      <div className="atlasGlobe-hud atlasGlobe-bl">
        <span>
          LINK <b ref={linkRef}>SYNC</b>
        </span>
        <span>
          LATENCY <b ref={latRef}>00</b>MS
        </span>
      </div>
      <div className="atlasGlobe-hud atlasGlobe-br">
        <span>NEURAL GLOBE</span>
        <span>
          BUILD <b>1.0</b>
        </span>
      </div>
      <div className="atlasGlobe-center">
        <div className="atlasGlobe-word" ref={wordRef} />
        <div className="atlasGlobe-status" ref={statusRef} />
      </div>

      {/* Scoped to this component alone — every selector below is a
          uniquely-prefixed class (or nested under one), and the one
          @keyframes name is likewise prefixed, so none of this can
          affect, or be overridden by, anything else on the page. No
          background is ever set anywhere here, so the component stays
          transparent over whatever it's placed on. `container-type: size`
          + `cqmin` units below are this component's own box (not the
          viewport) — this is what makes every readout/wordmark/HUD size
          scale with its parent's box instead of the browser window. */}
      <style>{`
        .atlasGlobe-stage{
          position:relative;width:100%;height:100%;
          container-type:size;
          --S:100cqmin;--gold:#ffb35c;--hot:#fff1d6;
          cursor:pointer;-webkit-tap-highlight-color:transparent;outline:none;
          overflow:hidden;
        }
        .atlasGlobe-stage canvas{position:absolute;inset:0;width:100%;height:100%}
        .atlasGlobe-hud{
          position:absolute;display:flex;flex-direction:column;gap:.35em;
          font:500 max(9px,calc(var(--S)*.017))/1.2 var(--font-atlas-hud),"IBM Plex Mono",ui-monospace,monospace;
          letter-spacing:.14em;color:rgba(255,186,110,.78);text-shadow:0 0 8px rgba(255,120,0,.55);
          opacity:0;transition:opacity .8s ease;padding:.9em 1.1em;white-space:nowrap;
        }
        .atlasGlobe-hud b{font-weight:500;color:var(--hot)}
        .atlasGlobe-hud::before{content:"";position:absolute;width:1.6em;height:1.6em;border:1px solid rgba(255,150,60,.6)}
        .atlasGlobe-tl{left:5%;top:5%}
        .atlasGlobe-tl::before{left:0;top:0;border-right:0;border-bottom:0}
        .atlasGlobe-tr{right:5%;top:5%;text-align:right;align-items:flex-end}
        .atlasGlobe-tr::before{right:0;top:0;border-left:0;border-bottom:0}
        .atlasGlobe-bl{left:5%;bottom:5%}
        .atlasGlobe-bl::before{left:0;bottom:0;border-right:0;border-top:0}
        .atlasGlobe-br{right:5%;bottom:5%;text-align:right;align-items:flex-end}
        .atlasGlobe-br::before{right:0;bottom:0;border-left:0;border-top:0}
        .atlasGlobe-stage.atlasGlobe-on .atlasGlobe-hud{opacity:1}
        .atlasGlobe-center{position:absolute;inset:0;display:grid;place-content:center;justify-items:center;gap:calc(var(--S)*.022);pointer-events:none}
        .atlasGlobe-word{
          font:400 calc(var(--S)*.058)/1 var(--font-atlas-wordmark),Michroma,system-ui,sans-serif;
          letter-spacing:.3em;margin-right:-.3em;color:var(--hot);
          -webkit-text-stroke:1px rgba(150,55,0,.5);paint-order:stroke fill;min-height:1em;
          text-shadow:0 0 2px #ffa030,0 0 12px rgba(255,125,0,.95),0 0 30px rgba(255,100,0,.65),0 0 60px rgba(255,90,0,.4);
        }
        .atlasGlobe-status{
          font:500 max(9px,calc(var(--S)*.017))/1 var(--font-atlas-hud),"IBM Plex Mono",ui-monospace,monospace;
          letter-spacing:.42em;margin-right:-.42em;color:rgba(255,190,120,.9);text-shadow:0 0 10px rgba(255,120,0,.7);min-height:1em;
        }
        .atlasGlobe-status i{display:inline-block;width:.55em;height:.55em;border-radius:50%;background:var(--gold);box-shadow:0 0 8px #ff8a00;margin-right:.8em;vertical-align:.08em;animation:atlasGlobeBlink 1.4s steps(2) infinite}
        @keyframes atlasGlobeBlink{50%{opacity:.2}}
        @media (prefers-reduced-motion:reduce){.atlasGlobe-status i{animation:none}}
      `}</style>
    </div>
  );
}
