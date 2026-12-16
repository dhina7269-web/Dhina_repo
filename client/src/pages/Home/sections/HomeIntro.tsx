import { useEffect, useLayoutEffect, useRef, useState } from "react";
import { createPortal } from "react-dom";
import "./HomeIntro.css";

/**
 * Home intro, played on every full load of "/" (index.html sets `html.oprl-intro`
 * before first paint; in-app navigation back to Home never plays it).
 *
 * Refined typography + text mask zoom (~2.95 s total):
 *   0.00s  Navy molecular field fades in; calibrated reticle settles while the
 *          interlocked "OP" emblem rings trace & weave cleanly.
 *   0.28s  Sculpted architectural O · P · R · L outlines draw softly across the
 *          baseline, then crystallize into crisp pearl-white letterforms.
 *   0.78s  Hairline divider opens + "BIOSCIENCES" fades in; crystal light sheen
 *          sweeps across OPRL.
 *   1.48s  Emblem & subtitle clear cleanly as O · P · R · L turn into luminous
 *          cutout windows: the live homepage hero shines straight through them.
 *   1.80s  Camera pushes exponentially straight through the vertical stem of "R"
 *          until the hero fills the entire screen and plays its headline entrance.
 *
 * Click, tap, any key (except Tab), wheel, or the Skip button ends it at once.
 * Letters (Bodoni Moda outlines) & emblem are inline SVG geometry (zero font wait, sharp at any zoom).
 */

const WORD_W = 399.27;
const WORD_H = 100;

// Letter outlines from Bodoni Moda (weight 500, SIL Open Font License), scaled
// to a 100-unit cap height. Inlined so there is no font download and the
// letters stay sharp at any zoom.
const WORDMARK_GLYPHS: Array<{
  x: number;
  w: number;
  path: string;
  evenOdd?: boolean;
}> = [
  {
    // O
    x: 0,
    w: 86.73,
    path: "M43.4 101.33L43.4 101.33Q33.13 101.33 25.07 97.4Q17 93.47 11.4 86.4Q5.8 79.33 2.9 70.03Q0 60.73 0 50L0 50Q0 39.27 3.07 29.97Q6.13 20.67 11.87 13.6Q17.6 6.53 25.6 2.6Q33.6 -1.33 43.4 -1.33L43.4 -1.33Q53.2 -1.33 61.17 2.6Q69.13 6.53 74.87 13.6Q80.6 20.67 83.67 29.97Q86.73 39.27 86.73 50L86.73 50Q86.73 60.73 83.83 70.03Q80.93 79.33 75.37 86.4Q69.8 93.47 61.73 97.4Q53.67 101.33 43.4 101.33ZM43.4 98.93L43.4 98.93Q51.6 98.93 56.7 94.9Q61.8 90.87 64.53 83.93Q67.27 77 68.23 68.2Q69.2 59.4 69.2 50L69.2 50Q69.2 40.6 68.03 31.8Q66.87 23 64.03 16.07Q61.2 9.13 56.17 5.1Q51.13 1.07 43.4 1.07L43.4 1.07Q35.67 1.07 30.63 5.1Q25.6 9.13 22.73 16.07Q19.87 23 18.67 31.8Q17.47 40.6 17.47 50L17.47 50Q17.47 59.4 18.5 68.2Q19.53 77 22.23 83.93Q24.93 90.87 30.07 94.9Q35.2 98.93 43.4 98.93Z",
  },
  {
    // P
    x: 110.73,
    w: 76.47,
    path: "M0 0L41.27 0Q53.47 0 61.23 3.57Q69 7.13 72.73 13.6Q76.47 20.07 76.47 28.73L76.47 28.73Q76.47 37.4 72.73 43.67Q69 49.93 61.23 53.33Q53.47 56.73 41.27 56.73L41.27 56.73L27 56.73L27 97.4L38.93 97.4L38.93 100L0 100L0 97.4L12.07 97.4L12.07 2.6L0 2.6L0 0ZM27 2.6L27 54.13L40.47 54.13Q45.13 54.13 48.67 51.87Q52.2 49.6 54.63 45.87Q57.07 42.13 58.3 37.67Q59.53 33.2 59.53 28.73L59.53 28.73Q59.53 24.27 58.3 19.67Q57.07 15.07 54.63 11.2Q52.2 7.33 48.67 4.97Q45.13 2.6 40.47 2.6L40.47 2.6L27 2.6Z",
  },
  {
    // R
    x: 211.2,
    w: 90.6,
    path: "M43.6 100L0 100L0 97.4L14.33 97.4L14.33 2.6L0 2.6L0 0L44.8 0Q55.13 0 62.9 2.73Q70.67 5.47 74.97 11.1Q79.27 16.73 79.27 25.4Q79.27 34.07 75.23 39.4Q71.2 44.73 63.53 47.13L63.53 47.13Q58.27 48.8 51.53 49.33L51.53 49.33Q58.73 49.73 63.33 51.87L63.33 51.87Q68.87 54.47 71.67 58.8Q74.47 63.13 75.43 68.3Q76.4 73.47 76.47 78.6Q76.53 83.73 76.77 88.07Q77 92.4 78.23 95Q79.47 97.6 82.87 97.6L82.87 97.6Q85 97.6 86.67 97.17Q88.33 96.73 89.67 96.07L89.67 96.07L90.6 98.53Q89 99.4 85.47 100.07Q81.93 100.73 77.47 100.73L77.47 100.73Q71.4 100.73 67.97 98.63Q64.53 96.53 62.97 92.97Q61.4 89.4 61 84.93Q60.6 80.47 60.53 75.73Q60.47 71 60.03 66.53Q59.6 62.07 58.03 58.5Q56.47 54.93 53 52.8Q49.53 50.67 43.4 50.67L43.4 50.67L29.27 50.67L29.27 97.4L43.6 97.4L43.6 100ZM29.27 2.6L29.27 48.07L43.87 48.07Q50.27 48.07 54.7 45.5Q59.13 42.93 61.43 37.9Q63.73 32.87 63.73 25.4Q63.73 17.93 61.43 12.87Q59.13 7.8 54.7 5.2Q50.27 2.6 43.87 2.6L43.87 2.6L29.27 2.6Z",
  },
  {
    // L
    x: 325.8,
    w: 73.47,
    path: "M73.47 100L0 100L0 97.4L12.07 97.4L12.07 2.6L0 2.6L0 0L38.93 0L38.93 2.6L27 2.6L27 97.4L45.47 97.4Q53.2 97.4 58.07 95.5Q62.93 93.6 65.63 90.03Q68.33 86.47 69.47 81.4Q70.6 76.33 70.8 70L70.8 70L73.47 70L73.47 100Z",
  },
];

// Zoom target: centred inside the unbroken thick vertical stem of R
// (x=225.53..240.47, y=0..100).
const FOCUS_X = 233;
const FOCUS_Y = 50;
// Half the width of that stem, used to size the final zoom.
const STEM_HALF_W = 7.47;

// Interlocked "OP" monogram matching /images/oprl-logo.png on a 120x78 viewBox.
const EMBLEM_O_PATH = "M42 19A20 20 0 1 1 41.9 19Z";
const EMBLEM_P_PATH = "M55.5 67V30A19.5 19.5 0 1 1 75 49.5H55.5";

const T_WINDOWS = 1480;
const T_ZOOM = 1760;
const ZOOM_MS = 920;
const T_RELEASE_HERO = 1860;
const T_FADE = 2440;
const FADE_MS = 380;
const SKIP_FADE_MS = 320;

const easeInOutCubic = (t: number) =>
  t < 0.5 ? 4 * t * t * t : 1 - Math.pow(-2 * t + 2, 3) / 2;
const clamp01 = (t: number) => (t < 0 ? 0 : t > 1 ? 1 : t);

/** Pre-rendered glowing dot, drawn scaled for every particle. */
function makeSprite() {
  const c = document.createElement("canvas");
  c.width = c.height = 64;
  const g = c.getContext("2d")!;
  const grad = g.createRadialGradient(32, 32, 0, 32, 32, 32);
  grad.addColorStop(0, "rgba(255,255,255,1)");
  grad.addColorStop(0.18, "rgba(214,236,255,.9)");
  grad.addColorStop(0.45, "rgba(120,186,255,.28)");
  grad.addColorStop(1, "rgba(120,186,255,0)");
  g.fillStyle = grad;
  g.fillRect(0, 0, 64, 64);
  return c;
}

export function HomeIntro() {
  const [active] = useState(
    () => typeof document !== "undefined" && document.documentElement.classList.contains("oprl-intro")
  );
  const [done, setDone] = useState(false);
  const rootRef = useRef<HTMLDivElement>(null);
  const canvasRef = useRef<HTMLCanvasElement>(null);
  const bgRef = useRef<SVGRectElement>(null);
  const wordSpacerRef = useRef<HTMLDivElement>(null);
  const groupRefs = useRef<SVGGElement[]>([]);
  const solidRef = useRef<SVGGElement>(null);

  // Take over from the pre-paint cover in the same frame the overlay first paints.
  useLayoutEffect(() => {
    if (!active) return;
    document.documentElement.classList.remove("oprl-intro");
  }, [active]);

  useEffect(() => {
    if (!active || !rootRef.current || !canvasRef.current) return;
    const root = rootRef.current;
    const canvas = canvasRef.current;
    const ctx = canvas.getContext("2d");
    const html = document.documentElement;
    const t0 = performance.now();

    // Development only: /?introAt=1680 freezes CSS & RAF cleanly at that millisecond.
    const freezeParam = import.meta.env.DEV
      ? new URLSearchParams(window.location.search).get("introAt")
      : null;
    const freezeAt = freezeParam !== null && freezeParam !== "" ? Number(freezeParam) : NaN;
    if (Number.isFinite(freezeAt)) {
      root.style.setProperty("--oi-delay-offset", `${-freezeAt}ms`);
      root.classList.add("is-frozen");
    }

    let raf = 0;
    let skipAt = 0;
    let finished = false;
    let heroReleased = false;
    let windowsOn = false;

    // Measured pixel placement of the OPRL spacer inside `.oi-lockup` so SVG masks
    // align to the exact subpixel on every desktop, tablet, and phone screen.
    let boxLeft = 0;
    let boxTop = 0;
    let baseScale = 1;
    let endScale = 140;

    // ---- ambient molecular field ----------------------------------------
    const sprite = makeSprite();
    const dpr = Math.min(window.devicePixelRatio || 1, 2);
    let vw = 0;
    let vh = 0;
    type P = { x: number; y: number; r: number; vy: number; sway: number; ph: number; a: number };
    type Hex = { x: number; y: number; s: number; vy: number; rot: number; vr: number; a: number };
    let parts: P[] = [];
    let hexes: Hex[] = [];
    const rnd = (a: number, b: number) => a + Math.random() * (b - a);

    const measurePlacement = () => {
      vw = window.innerWidth;
      vh = window.innerHeight;
      const spacer = wordSpacerRef.current;
      if (spacer) {
        const r = spacer.getBoundingClientRect();
        boxLeft = r.left;
        boxTop = r.top;
        baseScale = r.width > 0 ? r.width / WORD_W : Math.min(vw * 0.366, 461) / WORD_W;
      } else {
        const wordPx = vw < 640 ? Math.max(248, vw * 0.756) : Math.min(vw * 0.366, 461);
        baseScale = wordPx / WORD_W;
        boxLeft = (vw - wordPx) / 2;
        boxTop = (vh - WORD_H * baseScale) / 2;
      }
      // Stem of R is 14.94u wide (STEM_HALF_W each side) and 100u tall (50u half-height).
      // Scale with 1.48x safety margin so the solid stem covers all corners cleanly.
      endScale = Math.max(vw / 2 / STEM_HALF_W, vh / 2 / 50) * 1.48;
    };

    const seed = () => {
      measurePlacement();
      canvas.width = Math.round(vw * dpr);
      canvas.height = Math.round(vh * dpr);
      const n = Math.round(Math.min(84, Math.max(30, (vw * vh) / 21000)));
      parts = Array.from({ length: n }, () => ({
        x: rnd(0, vw),
        y: rnd(-vh * 0.5, vh),
        r: rnd(0.8, 2.3),
        vy: rnd(16, 48),
        sway: rnd(4, 14),
        ph: rnd(0, Math.PI * 2),
        a: rnd(0.28, 0.78),
      }));
      const hn = vw < 640 ? 3 : 5;
      hexes = Array.from({ length: hn }, () => ({
        x: rnd(vw * 0.08, vw * 0.92),
        y: rnd(-vh * 0.2, vh * 0.9),
        s: rnd(12, vw < 640 ? 20 : 30),
        vy: rnd(8, 20),
        rot: rnd(0, Math.PI),
        vr: rnd(-0.18, 0.18),
        a: rnd(0.08, 0.16),
      }));
    };
    seed();

    const drawParticles = (dt: number, time: number) => {
      if (!ctx) return;
      ctx.setTransform(dpr, 0, 0, dpr, 0, 0);
      ctx.clearRect(0, 0, vw, vh);
      ctx.lineWidth = 1;
      for (const h of hexes) {
        h.y += h.vy * dt;
        h.rot += h.vr * dt;
        if (h.y - h.s > vh) h.y = -h.s * 2;
        ctx.strokeStyle = `rgba(170,210,255,${h.a})`;
        ctx.beginPath();
        for (let k = 0; k < 6; k++) {
          const ang = h.rot + (k * Math.PI) / 3;
          const px = h.x + Math.cos(ang) * h.s;
          const py = h.y + Math.sin(ang) * h.s;
          if (k) ctx.lineTo(px, py);
          else ctx.moveTo(px, py);
        }
        ctx.closePath();
        ctx.stroke();
        ctx.fillStyle = `rgba(200,228,255,${h.a * 1.6})`;
        for (let k = 0; k < 6; k += 2) {
          const ang = h.rot + (k * Math.PI) / 3;
          ctx.beginPath();
          ctx.arc(h.x + Math.cos(ang) * h.s, h.y + Math.sin(ang) * h.s, 1.4, 0, Math.PI * 2);
          ctx.fill();
        }
      }
      for (const p of parts) {
        p.y += p.vy * dt;
        if (p.y > vh + 10) {
          p.y = -10;
          p.x = rnd(0, vw);
        }
      }
      const linkD = vw < 640 ? 64 : 88;
      ctx.lineWidth = 0.6;
      for (let i = 0; i < parts.length; i++) {
        const a = parts[i];
        const ax = a.x + Math.sin(time * 0.0008 + a.ph) * a.sway;
        for (let j = i + 1; j < parts.length; j++) {
          const b = parts[j];
          const dy = a.y - b.y;
          if (dy > linkD || dy < -linkD) continue;
          const bx = b.x + Math.sin(time * 0.0008 + b.ph) * b.sway;
          const dx = ax - bx;
          const d2 = dx * dx + dy * dy;
          if (d2 > linkD * linkD) continue;
          ctx.strokeStyle = `rgba(150,200,255,${0.14 * (1 - Math.sqrt(d2) / linkD)})`;
          ctx.beginPath();
          ctx.moveTo(ax, a.y);
          ctx.lineTo(bx, b.y);
          ctx.stroke();
        }
      }
      for (const p of parts) {
        const x = p.x + Math.sin(time * 0.0008 + p.ph) * p.sway;
        const size = p.r * 6.5;
        ctx.globalAlpha = p.a;
        ctx.drawImage(sprite, x - size / 2, p.y - size / 2, size, size);
      }
      ctx.globalAlpha = 1;
    };

    const setWord = (s: number, cx: number, cy: number) => {
      const tf = `translate(${cx.toFixed(2)} ${cy.toFixed(2)}) scale(${s.toFixed(5)}) translate(${-FOCUS_X} ${-FOCUS_Y})`;
      for (const g of groupRefs.current) g?.setAttribute("transform", tf);
    };

    const finish = () => {
      if (finished) return;
      finished = true;
      html.classList.remove("oprl-intro", "oprl-intro-hold");
      setDone(true);
    };

    const releaseHero = () => {
      if (heroReleased) return;
      heroReleased = true;
      html.classList.remove("oprl-intro-hold");
    };

    const showWindows = () => {
      if (windowsOn) return;
      windowsOn = true;
      bgRef.current?.setAttribute("mask", "url(#oprl-intro-mask)");
      root.classList.add("is-windows");
    };

    let last = t0;
    const frame = (now: number) => {
      raf = 0;
      const t = Number.isFinite(freezeAt) ? freezeAt : now - t0;
      const dt = Number.isFinite(freezeAt) ? 0 : Math.min(0.05, (now - last) / 1000);
      last = now;

      const fx = boxLeft + FOCUS_X * baseScale;
      const fy = boxTop + FOCUS_Y * baseScale;

      if (skipAt) {
        const k = clamp01((now - skipAt) / SKIP_FADE_MS);
        root.style.opacity = String(1 - k);
        if (k >= 1) return finish();
      } else {
        if (t >= T_WINDOWS) showWindows();
        if (t >= T_RELEASE_HERO) releaseHero();
        if (t >= T_ZOOM + 160 && solidRef.current && solidRef.current.style.display !== "none") {
          solidRef.current.style.display = "none";
        }
        const z = easeInOutCubic(clamp01((t - T_ZOOM) / ZOOM_MS));
        const s = baseScale * Math.pow(endScale / baseScale, z);
        setWord(s, fx + (vw * 0.5 - fx) * z, fy + (vh * 0.5 - fy) * z);

        if (!Number.isFinite(freezeAt) && t >= T_FADE) {
          const k = clamp01((t - T_FADE) / FADE_MS);
          root.style.opacity = String(1 - k);
          if (k >= 1) return finish();
        }
      }

      drawParticles(dt, Number.isFinite(freezeAt) ? t0 + freezeAt : now);
      if (!Number.isFinite(freezeAt) || skipAt) {
        raf = requestAnimationFrame(frame);
      }
    };
    raf = requestAnimationFrame(frame);

    const skip = () => {
      if (skipAt || finished) return;
      skipAt = performance.now();
      releaseHero();
      root.style.pointerEvents = "none";
    };
    const onKey = (e: KeyboardEvent) => {
      if (e.key === "Tab") return;
      skip();
    };
    const onResize = () => seed();
    root.addEventListener("pointerdown", skip);
    window.addEventListener("wheel", skip, { passive: true });
    window.addEventListener("touchmove", skip, { passive: true });
    window.addEventListener("keydown", onKey);
    window.addEventListener("resize", onResize);
    const onSkipEvent = () => skip();
    root.addEventListener("oprl-intro-skip", onSkipEvent);

    return () => {
      if (raf) cancelAnimationFrame(raf);
      root.removeEventListener("pointerdown", skip);
      window.removeEventListener("wheel", skip);
      window.removeEventListener("touchmove", skip);
      window.removeEventListener("keydown", onKey);
      window.removeEventListener("resize", onResize);
      root.removeEventListener("oprl-intro-skip", onSkipEvent);
      html.classList.remove("oprl-intro", "oprl-intro-hold");
    };
  }, [active]);

  if (!active || done) return null;

  const setGroup = (i: number) => (el: SVGGElement | null) => {
    if (el) groupRefs.current[i] = el;
  };

  return createPortal(
    <div ref={rootRef} className="oi-layer">
      {/* 1. Navy background with transparent architectural OPRL letter cutouts */}
      <svg className="oi-svg" width="100%" height="100%" aria-hidden="true" focusable="false">
        <defs>
          <radialGradient id="oprl-intro-bg" cx="50%" cy="46%" r="76%">
            <stop offset="0%" stopColor="#0f3466" />
            <stop offset="52%" stopColor="#071b38" />
            <stop offset="100%" stopColor="#030d1f" />
          </radialGradient>
          <mask id="oprl-intro-mask" maskUnits="userSpaceOnUse" x="0" y="0" width="100%" height="100%">
            <rect width="100%" height="100%" fill="#ffffff" />
            <g ref={setGroup(0)}>
              {WORDMARK_GLYPHS.map((g, i) => (
                <path
                  key={i}
                  d={g.path}
                  transform={`translate(${g.x} 0)`}
                  fill="#000000"
                  fillRule={g.evenOdd ? "evenodd" : undefined}
                />
              ))}
            </g>
          </mask>
        </defs>
        <rect ref={bgRef} width="100%" height="100%" fill="url(#oprl-intro-bg)" />
      </svg>

      {/* 2. Ambient particles & hexagons (fade cleanly as letter windows open) */}
      <canvas ref={canvasRef} className="oi-particles" aria-hidden="true" />

      {/* 3. Centered lockup: interlocked OP emblem above spacer & BIOSCIENCES below */}
      <div className="oi-lockup" aria-hidden="true">
        <div className="oi-emblem-wrap">
          <svg className="oi-reticle" viewBox="0 0 120 120" fill="none">
            <circle cx="60" cy="60" r="54" stroke="rgba(158, 201, 240, 0.22)" strokeWidth="1" strokeDasharray="3 5" />
            <path d="M60 2V10M60 110V118M2 60H10M110 60H118" stroke="rgba(158, 201, 240, 0.45)" strokeWidth="1.2" />
          </svg>
          <svg className="oi-emblem" viewBox="0 0 120 78" fill="none">
            <defs>
              <linearGradient id="oi-ring-ice" x1="0%" y1="0%" x2="100%" y2="100%">
                <stop offset="0%" stopColor="#ffffff" />
                <stop offset="100%" stopColor="#9ec9f0" />
              </linearGradient>
              <mask id="oi-mask-o" maskUnits="userSpaceOnUse">
                <rect width="120" height="78" fill="#fff" />
                <path d="M55.5 30A19.5 19.5 0 0 1 75 10.5" stroke="#000" strokeWidth="12.5" strokeLinecap="round" />
              </mask>
              <mask id="oi-mask-p" maskUnits="userSpaceOnUse">
                <rect width="120" height="78" fill="#fff" />
                <path d="M62 39A20 20 0 0 1 42 59" stroke="#000" strokeWidth="12.5" strokeLinecap="round" />
              </mask>
            </defs>
            <g mask="url(#oi-mask-o)">
              <path
                className="oi-ring-o"
                d={EMBLEM_O_PATH}
                pathLength={100}
                stroke="url(#oi-ring-ice)"
                strokeWidth="8.5"
                strokeLinecap="round"
              />
            </g>
            <g mask="url(#oi-mask-p)">
              <path
                className="oi-ring-p"
                d={EMBLEM_P_PATH}
                pathLength={100}
                stroke="#ffffff"
                strokeWidth="8.5"
                strokeLinecap="round"
              />
            </g>
          </svg>
        </div>

        {/* Exact responsive spacer aligning full-viewport SVG wordmark & cutout mask */}
        <div ref={wordSpacerRef} className="oi-word-stage" />

        <div className="oi-rule" />
        <div className="oi-tag">BIOSCIENCES</div>
      </div>

      {/* 4. Architectural OPRL wordmark in full viewport coordinates so zoom never clips */}
      <svg className="oi-svg oi-front" width="100%" height="100%" aria-hidden="true" focusable="false">
        <defs>
          <linearGradient id="oi-word-metal" x1="0" y1="0" x2="0" y2="1">
            <stop offset="0%" stopColor="#ffffff" />
            <stop offset="68%" stopColor="#f5faff" />
            <stop offset="100%" stopColor="#ddecff" />
          </linearGradient>
          <linearGradient id="oi-sheen-grad" x1="0%" y1="0%" x2="100%" y2="0%">
            <stop offset="0%" stopColor="rgba(255,255,255,0)" />
            <stop offset="48%" stopColor="rgba(255,255,255,0.85)" />
            <stop offset="100%" stopColor="rgba(255,255,255,0)" />
          </linearGradient>
          <clipPath id="oi-word-clip">
            {WORDMARK_GLYPHS.map((g, i) => (
              <path
                key={i}
                d={g.path}
                transform={`translate(${g.x} 0)`}
                clipRule={g.evenOdd ? "evenodd" : undefined}
              />
            ))}
          </clipPath>
        </defs>

        <g ref={setGroup(1)}>
          <g ref={solidRef} className="oi-solid">
            {WORDMARK_GLYPHS.map((g, i) => (
              <g
                key={i}
                className="oi-glyph"
                style={{ "--i": i } as React.CSSProperties}
                transform={`translate(${g.x} 0)`}
              >
                <path
                  className="oi-glyph-solid"
                  d={g.path}
                  fill="url(#oi-word-metal)"
                  fillRule={g.evenOdd ? "evenodd" : undefined}
                />
              </g>
            ))}
            <g clipPath="url(#oi-word-clip)">
              <rect
                className="oi-word-sheen"
                x="-140"
                y="-12"
                width="110"
                height="130"
                fill="url(#oi-sheen-grad)"
                transform="skewX(-18)"
              />
            </g>
          </g>

          <g className="oi-wire-layer">
            {WORDMARK_GLYPHS.map((g, i) => (
              <g
                key={i}
                className="oi-glyph"
                style={{ "--i": i } as React.CSSProperties}
                transform={`translate(${g.x} 0)`}
              >
                <path
                  className="oi-glyph-wire"
                  d={g.path}
                  pathLength={100}
                  fill="none"
                  stroke="rgba(186, 220, 255, 0.9)"
                  strokeWidth="1.25"
                  vectorEffect="non-scaling-stroke"
                />
              </g>
            ))}
          </g>
        </g>
      </svg>

      <button
        type="button"
        className="oi-skip"
        onClick={e => {
          e.stopPropagation();
          rootRef.current?.dispatchEvent(new Event("oprl-intro-skip"));
        }}
      >
        Skip intro
      </button>
    </div>,
    document.body
  );
}
