"use client";

import { useEffect, useRef } from "react";
import styles from "./AppLoader.module.css";

/**
 * Full-screen boot animation — ported 1:1 from agent-accelerator-loader.html
 * (a geodesic neural globe waking up, Michroma wordmark, Plex Mono HUD
 * readouts). The whole simulation (icosphere build, neural pulses, scan
 * plane, voice ring, instrument bezel, bloom pass) runs exactly as in the
 * original file — this only changes *where* it runs (a React effect against
 * refs instead of a standalone <script> against getElementById) and *how*
 * it's hosted (an overlay over the real app instead of the whole document).
 *
 * Fires the same `atlas:ready` window CustomEvent the original did when the
 * ~4.5s sequence finishes — AppLoaderGate listens for that to fade this out.
 * Everything the loop owns (rAF, the HUD interval, the ResizeObserver) is
 * torn down on unmount, so navigating away mid-sequence can't leave it
 * running in the background.
 */
export function AppLoader() {
  const stageRef = useRef<HTMLDivElement>(null);
  const canvasRef = useRef<HTMLCanvasElement>(null);
  const clockRef = useRef<HTMLSpanElement>(null);
  const dateRef = useRef<HTMLSpanElement>(null);
  const coreRef = useRef<HTMLSpanElement>(null);
  const nodesRef = useRef<HTMLSpanElement>(null);
  const linkRef = useRef<HTMLSpanElement>(null);
  const latRef = useRef<HTMLSpanElement>(null);
  const w1Ref = useRef<HTMLDivElement>(null);
  const w2Ref = useRef<HTMLDivElement>(null);
  const statusRef = useRef<HTMLDivElement>(null);

  useEffect(() => {
    const stage = stageRef.current;
    const cv = canvasRef.current;
    if (!stage || !cv) return;
    const ctx = cv.getContext("2d");
    if (!ctx) return;
    // Rebind to plain non-null-typed consts — `cv`/`ctx` stay typed as
    // possibly-null from the refs themselves, and that nullability doesn't
    // get narrowed away inside the `size`/`frame` function declarations
    // below even though the checks above already ruled it out.
    const canvasEl = cv;
    const context2d = ctx;

    const sc = document.createElement("canvas");
    const sx = sc.getContext("2d")!;
    const bl = document.createElement("canvas");
    const bx = bl.getContext("2d")!;
    const reduce = matchMedia("(prefers-reduced-motion: reduce)").matches;
    const hasFilter = "filter" in bx;
    let W = 0,
      H = 0,
      dpr = 1,
      R = 0,
      k = 1;

    // ---------- geodesic icosphere ----------
    const P = (1 + Math.sqrt(5)) / 2;
    let V: number[][] = [
      [-1, P, 0], [1, P, 0], [-1, -P, 0], [1, -P, 0],
      [0, -1, P], [0, 1, P], [0, -1, -P], [0, 1, -P],
      [P, 0, -1], [P, 0, 1], [-P, 0, -1], [-P, 0, 1],
    ];
    let F: number[][] = [
      [0, 11, 5], [0, 5, 1], [0, 1, 7], [0, 7, 10], [0, 10, 11],
      [1, 5, 9], [5, 11, 4], [11, 10, 2], [10, 7, 6], [7, 1, 8],
      [3, 9, 4], [3, 4, 2], [3, 2, 6], [3, 6, 8], [3, 8, 9],
      [4, 9, 5], [2, 4, 11], [6, 2, 10], [8, 6, 7], [9, 8, 1],
    ];
    const norm = (v: number[]) => {
      const l = Math.hypot(...v);
      return v.map((c) => c / l);
    };
    V = V.map(norm);
    for (let s = 0; s < 3; s++) {
      const cache: Record<string, number> = {};
      const nf: number[][] = [];
      const mid = (a: number, b: number): number => {
        const key = a < b ? a + "_" + b : b + "_" + a;
        if (cache[key] != null) return cache[key];
        V.push(norm([(V[a][0] + V[b][0]) / 2, (V[a][1] + V[b][1]) / 2, (V[a][2] + V[b][2]) / 2]));
        return (cache[key] = V.length - 1);
      };
      for (const [a, b, c] of F) {
        const ab = mid(a, b),
          bc = mid(b, c),
          ca = mid(c, a);
        nf.push([a, ab, ca], [b, bc, ab], [c, ca, bc], [ab, bc, ca]);
      }
      F = nf;
    }
    const NV = V.length;
    const E: [number, number][] = [];
    const seen = new Set<number>();
    const NB: number[][] = V.map(() => []);
    for (const [a, b, c] of F) {
      for (const [p, q] of [[a, b], [b, c], [c, a]] as [number, number][]) {
        const key = p < q ? p * 4096 + q : q * 4096 + p;
        if (!seen.has(key)) {
          seen.add(key);
          E.push([p, q]);
          NB[p].push(q);
          NB[q].push(p);
        }
      }
    }
    const rnd = (a: number, b: number) => a + Math.random() * (b - a);
    const scatter = V.map(() => {
      const u = rnd(-1, 1),
        th = rnd(0, 6.283),
        r = rnd(1.6, 3.2),
        s = Math.sqrt(1 - u * u);
      return [s * Math.cos(th) * r, u * r, s * Math.sin(th) * r];
    });
    const delay = V.map((v) => ((v[1] + 1) / 2) * 0.6 + Math.random() * 0.25);
    const PX = new Float32Array(NV),
      PY = new Float32Array(NV),
      PD = new Float32Array(NV),
      PR = new Float32Array(NV),
      PF = new Float32Array(NV);

    // neural pulses
    type Pulse = { a: number; prev: number; b: number; p: number; sp: number; hops: number };
    function spawn(): Pulse {
      const a = Math.floor(Math.random() * NV);
      return { a, prev: a, b: NB[a][Math.floor(Math.random() * NB[a].length)], p: Math.random(), sp: rnd(1.6, 3.2), hops: Math.floor(rnd(5, 14)) };
    }
    const pulses: Pulse[] = Array.from({ length: 42 }, () => spawn());

    function size() {
      if (!cv) return;
      dpr = Math.min(devicePixelRatio || 1, 2);
      W = cv.clientWidth;
      H = cv.clientHeight;
      for (const c of [cv, sc]) {
        c.width = W * dpr;
        c.height = H * dpr;
      }
      bl.width = Math.max(1, (W * dpr) / 4 | 0);
      bl.height = Math.max(1, (H * dpr) / 4 | 0);
      R = Math.min(W, H) * 0.29;
      k = Math.min(W, H) / 600;
    }
    const ro = new ResizeObserver(size);
    ro.observe(cv);
    size();

    // ---------- state ----------
    let t = 0,
      bootT = reduce ? 10 : 0,
      last = performance.now(),
      talk = 0,
      talkTarget = 0;
    const ease = (x: number) => (x <= 0 ? 0 : x >= 1 ? 1 : 1 - Math.pow(1 - x, 3));
    const clamp = (x: number, a: number, b: number) => Math.max(a, Math.min(b, x));
    const LINES: [string, string, number, number][] = [
      ["w1", "TIER 1 FINANCIAL", 1.3, 0.06],
      ["w2", "AGENT ACCELERATOR", 2.2, 0.045],
    ];
    const GLYPHS = "ABCDEFGHJKLMNPRSTUVXYZ0123456789";
    const refById: Record<string, React.RefObject<HTMLElement | null>> = { w1: w1Ref, w2: w2Ref };
    const lastW: Record<string, string> = {};
    let lastStatus = "";
    let readySent = false;

    function setText() {
      for (const [id, txt, start, step] of LINES) {
        let w = "";
        for (let i = 0; i < txt.length; i++) {
          const at = start + i * step,
            c = txt[i];
          if (bootT >= at + 0.18) w += c;
          else if (bootT >= at) w += c === " " ? " " : GLYPHS[(Math.random() * GLYPHS.length) | 0];
        }
        if (w !== lastW[id]) {
          lastW[id] = w;
          const el = refById[id].current;
          if (el) el.textContent = w;
        }
      }
      const s = bootT < 1.2 ? "INITIALIZING" : bootT < 2.9 ? "CALIBRATING" : bootT < 4.4 ? "AUTHENTICATING" : "READY";
      if (s !== lastStatus) {
        lastStatus = s;
        if (statusRef.current) statusRef.current.innerHTML = "<i></i>" + s;
      }
      stage!.classList.toggle(styles.on, bootT > 2.4);
      if (nodesRef.current) nodesRef.current.textContent = String(Math.min(NV, Math.floor(ease(bootT / 2.2) * NV)));
    }
    function tickHud() {
      const d = new Date();
      if (clockRef.current) clockRef.current.textContent = d.toLocaleTimeString([], { hour12: false });
      if (dateRef.current)
        dateRef.current.textContent = d.toLocaleDateString([], { weekday: "short", month: "short", day: "2-digit" }).toUpperCase();
      if (coreRef.current) coreRef.current.textContent = (97.4 + Math.sin(t * 0.7) * 1.1 + Math.random() * 0.4).toFixed(1);
      if (latRef.current) latRef.current.textContent = String(Math.round(12 + Math.random() * 9 + talk * 6)).padStart(2, "0");
      if (linkRef.current) linkRef.current.textContent = bootT < 2.9 ? "SYNC" : "STABLE";
    }
    const hudInterval = setInterval(tickHud, 1000);

    const col = (d: number, a: number) => `hsla(${24 + d * 18},100%,${50 + d * 28}%,${a})`;

    function drawScene(g: CanvasRenderingContext2D) {
      g.setTransform(dpr, 0, 0, dpr, 0, 0);
      g.clearRect(0, 0, W, H);
      g.globalCompositeOperation = "lighter";
      g.lineCap = "round";
      const cx = W / 2,
        cy = H / 2;
      const boot = clamp(bootT / 2.6, 0, 1);
      const voice = talk * (0.45 + 0.55 * Math.abs(Math.sin(t * 3.1) * Math.sin(t * 1.7 + 1)));
      const breathe = 1 + Math.sin(t * 1.4) * 0.012 + voice * 0.035;
      const ry = t * 0.11,
        tx = 0.38,
        cY = Math.cos(ry),
        sY = Math.sin(ry),
        cX = Math.cos(tx),
        sX = Math.sin(tx);
      const scanH = Math.sin(t * 0.55) * 0.92,
        scanOn = clamp((bootT - 2.6) / 0.8, 0, 1);

      // ----- project vertices -----
      for (let i = 0; i < NV; i++) {
        const e = ease(clamp((bootT - delay[i]) / 1.4, 0, 1));
        const v = V[i],
          s = scatter[i];
        let x = s[0] + (v[0] - s[0]) * e,
          y = s[1] + (v[1] - s[1]) * e,
          z = s[2] + (v[2] - s[2]) * e;
        x *= breathe;
        y *= breathe;
        z *= breathe;
        const x1 = x * cY - z * sY,
          z1 = x * sY + z * cY;
        const y2 = y * cX - z1 * sX,
          z2 = y * sX + z1 * cX;
        const per = 1 + z2 * 0.14;
        PX[i] = cx + x1 * R * per;
        PY[i] = cy + y2 * R * per;
        PD[i] = clamp((z2 + 1) / 2, 0, 1);
        PR[i] = Math.min(1, (x1 * x1 + y2 * y2) * 1.25);
        PF[i] = scanOn * Math.max(0, 1 - Math.abs(y - scanH) / 0.07);
      }

      // ----- core -----
      const cr = R * (0.55 + voice * 0.12);
      const gr = g.createRadialGradient(cx, cy, 0, cx, cy, cr);
      gr.addColorStop(0, `rgba(255,210,140,${(0.5 + voice * 0.3) * boot})`);
      gr.addColorStop(0.3, `rgba(255,130,30,${0.2 * boot})`);
      gr.addColorStop(1, "rgba(255,90,0,0)");
      g.fillStyle = gr;
      g.beginPath();
      g.arc(cx, cy, cr, 0, 7);
      g.fill();

      // ----- lattice edges, bucketed by intensity -----
      const edgeFade = clamp((bootT - 0.9) / 1.2, 0, 1);
      if (edgeFade > 0) {
        const B = 6,
          paths = Array.from({ length: B }, () => new Path2D());
        for (const [a, b] of E) {
          const d = (PD[a] + PD[b]) / 2,
            rim = (PR[a] + PR[b]) / 2,
            f = Math.max(PF[a], PF[b]);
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

      // ----- nodes -----
      for (let i = 0; i < NV; i++) {
        const d = PD[i],
          f = PF[i],
          a = (0.12 + 0.88 * d * d) * (0.35 + 0.65 * PR[i]) + f;
        if (a < 0.06) continue;
        const r = (0.7 + d * 1.5 + f * 2.2) * k;
        g.fillStyle = f > 0.3 ? `rgba(255,240,210,${Math.min(1, a)})` : col(d, Math.min(1, a));
        g.beginPath();
        g.arc(PX[i], PY[i], r, 0, 7);
        g.fill();
      }

      // ----- neural pulses -----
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
            const nb = NB[q.b].filter((n) => n !== q.a);
            q.prev = q.a;
            q.a = q.b;
            q.b = nb[(Math.random() * nb.length) | 0];
          }
          const { a, b, prev, p } = q,
            d = (PD[a] + PD[b]) / 2,
            vis = (0.15 + 0.85 * d * d) * (0.4 + 0.6 * ((PR[a] + PR[b]) / 2));
          const hx = PX[a] + (PX[b] - PX[a]) * p,
            hy = PY[a] + (PY[b] - PY[a]) * p;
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

      // ----- scan plane -----
      if (scanOn > 0) {
        const rr = Math.sqrt(Math.max(0, 1 - scanH * scanH)) * breathe;
        let px = 0,
          py = 0;
        for (let i = 0; i <= 64; i++) {
          const a = (i / 64) * 6.283;
          const y2 = scanH * breathe * cX - rr * Math.sin(a) * sX,
            z2 = scanH * breathe * sX + rr * Math.sin(a) * cX;
          const per = 1 + z2 * 0.14,
            x = cx + rr * Math.cos(a) * R * per,
            y = cy + y2 * R * per;
          if (i) {
            const d = clamp((z2 + 1) / 2, 0, 1);
            g.strokeStyle = `rgba(255,200,120,${(0.08 + 0.6 * d) * scanOn})`;
            g.lineWidth = (0.8 + d * 1.6) * k;
            g.beginPath();
            g.moveTo(px, py);
            g.lineTo(x, y);
            g.stroke();
          }
          px = x;
          py = y;
        }
      }

      // ----- voice ring -----
      const ringOn = clamp((bootT - 1.8) / 1, 0, 1);
      if (ringOn > 0) {
        const N = 144,
          r0 = R * 1.16;
        g.lineWidth = 1.6 * k;
        for (let i = 0; i < N; i++) {
          const a = (i / N) * 6.283 - 1.5708,
            j = Math.min(i, N - i);
          const sh = Math.abs(Math.sin(j * 0.21 + t * 8.3) * Math.sin(j * 0.09 - t * 4.1) + 0.45 * Math.sin(j * 0.53 + t * 12.7));
          const L = (2.5 + Math.sin(t * 1.4 + j * 0.15) * 1.2 + voice * sh * R * 0.16) * k * ringOn;
          const ca = Math.cos(a),
            sa = Math.sin(a);
          g.strokeStyle = `rgba(255,${(130 + Math.min(1, sh) * 70) | 0},${(40 + Math.min(1, sh) * 60) | 0},${(0.25 + 0.6 * Math.min(1, sh * voice * 1.5 + 0.15)) * ringOn})`;
          g.beginPath();
          g.moveTo(cx + ca * r0, cy + sa * r0);
          g.lineTo(cx + ca * (r0 + L), cy + sa * (r0 + L));
          g.stroke();
        }
      }

      // ----- instrument bezel -----
      const bezOn = clamp((bootT - 2.2) / 0.8, 0, 1);
      if (bezOn > 0) {
        const rb = R * 1.42;
        g.strokeStyle = `rgba(255,150,60,${0.28 * bezOn})`;
        g.lineWidth = k;
        g.beginPath();
        g.arc(cx, cy, rb, 0, 6.283 * bezOn);
        g.stroke();
        for (let i = 0; i < 72 * bezOn; i++) {
          const a = (i / 72) * 6.283 - 1.5708,
            maj = i % 6 === 0,
            l = (maj ? 9 : 4) * k;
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

    let lastDt = 0;
    let rafId = 0;
    function frame(now: number) {
      const dt = Math.min(0.05, (now - last) / 1000);
      last = now;
      const spd = reduce ? 0.2 : 1;
      lastDt = dt * spd;
      talkTarget = bootT > 2.9 && bootT < 4.4 ? 1 : 0;
      talk += (talkTarget - talk) * Math.min(1, dt * 3);
      t += dt * spd * (1 + talk * 0.6);
      bootT += dt;
      drawScene(sx);
      // bloom: downsample, blur, add
      bx.setTransform(1, 0, 0, 1, 0, 0);
      bx.clearRect(0, 0, bl.width, bl.height);
      if (hasFilter) bx.filter = "blur(3px)";
      bx.drawImage(sc, 0, 0, bl.width, bl.height);
      if (hasFilter) bx.filter = "none";
      context2d.setTransform(1, 0, 0, 1, 0, 0);
      context2d.clearRect(0, 0, canvasEl.width, canvasEl.height);
      context2d.globalCompositeOperation = "lighter";
      context2d.globalAlpha = 0.9;
      context2d.drawImage(bl, 0, 0, canvasEl.width, canvasEl.height);
      context2d.globalAlpha = 1;
      context2d.drawImage(sc, 0, 0);
      context2d.globalCompositeOperation = "source-over";
      setText();
      if (!readySent && bootT >= 4.6) {
        readySent = true;
        window.dispatchEvent(new CustomEvent("atlas:ready"));
      }
      rafId = requestAnimationFrame(frame);
    }
    rafId = requestAnimationFrame(frame);
    tickHud();

    return () => {
      cancelAnimationFrame(rafId);
      clearInterval(hudInterval);
      ro.disconnect();
    };
  }, []);

  return (
    <div className={styles.overlay}>
      <div className={styles.stage} ref={stageRef} role="img" aria-label="Tier 1 Financial Agent Accelerator loading">
        <canvas className={styles.canvas} ref={canvasRef} />
        <div className={`${styles.hud} ${styles.tl}`}>
          <b ref={clockRef}>--:--:--</b>
          <span ref={dateRef}>----</span>
        </div>
        <div className={`${styles.hud} ${styles.tr}`}>
          <span>
            CORE <b ref={coreRef}>00.0</b>%
          </span>
          <span>
            NODES <b ref={nodesRef}>0</b>
          </span>
        </div>
        <div className={`${styles.hud} ${styles.bl}`}>
          <span>
            LINK <b ref={linkRef}>SYNC</b>
          </span>
          <span>
            LATENCY <b ref={latRef}>00</b>MS
          </span>
        </div>
        <div className={`${styles.hud} ${styles.br}`}>
          <span>SECURE SESSION</span>
          <span>
            BUILD <b>1.0</b>
          </span>
        </div>
        <div className={styles.center}>
          <div className={styles.word}>
            <div className={styles.w1} ref={w1Ref} />
            <div className={styles.w2} ref={w2Ref} />
          </div>
          <div className={styles.status} ref={statusRef} />
        </div>
      </div>
    </div>
  );
}
