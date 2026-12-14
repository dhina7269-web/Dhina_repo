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
 * Letters & emblem are inline SVG geometry (zero font wait, sharp at any zoom).
 */

const WORD_W = 338;
const WORD_H = 100;

// Optical architectural proportions (~11.6% vertical stem weight, ~10.4% horizontal
// shoulders, super-elliptical O overshoot, balanced P/R bowls, clean tapered R leg).
const WORDMARK_GLYPHS: Array<{
  x: number;
  w: number;
  path: string;
  evenOdd?: boolean;
}> = [
  {
    x: 0,
    w: 78,
    evenOdd: true,
    path:
      "M39 -1.5C61.62 -1.5 78 20.13 78 50C78 79.87 61.62 101.5 39 101.5C16.38 101.5 0 79.87 0 50C0 20.13 16.38 -1.5 39 -1.5Z" +
      "M39 9C23.77 9 11.8 27.04 11.8 50C11.8 72.96 23.77 91 39 91C54.23 91 66.2 72.96 66.2 50C66.2 27.04 54.23 9 39 9Z",
  },
  {
    x: 104,
    w: 64,
    evenOdd: true,
    path:
      "M0 0H32C53 0 63 10.5 63 28.5C63 46.5 53 57 32 57H11.6V100H0Z" +
      "M11.6 10.2V46.8H31.5C45 46.8 51.2 40 51.2 28.5C51.2 17 45 10.2 31.5 10.2Z",
  },
  {
    x: 192,
    w: 68,
    evenOdd: true,
    path:
      "M0 0H32C52.5 0 62 10.2 62 27.2C62 41 54.5 50.5 42.2 53.5L67 100H54L30.8 55.2H11.6V100H0Z" +
      "M11.6 10.2V44.6H31.5C44.5 44.6 50.4 37.6 50.4 27.2C50.4 16.8 44.5 10.2 31.5 10.2Z",
  },
  {
    x: 284,
    w: 54,
    path: "M0 0H11.6V89.5H54V100H0Z",
  },
];

// Zoom target: centered inside the unbroken vertical stem of R (x=192..203.6, y=0..100).
const FOCUS_X = 197.8;
const FOCUS_Y = 50;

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
        baseScale = r.width > 0 ? r.width / WORD_W : Math.min(vw * 0.31, 390) / WORD_W;
      } else {
        const wordPx = vw < 640 ? Math.max(210, vw * 0.64) : Math.min(vw * 0.31, 390);
        baseScale = wordPx / WORD_W;
        boxLeft = (vw - wordPx) / 2;
        boxTop = (vh - WORD_H * baseScale) / 2;
      }
      // Stem width of R is 11.6u (5.8u half-width) and height is 100u (50u half-height).
      // Scale with 1.48x safety margin so the solid stem covers all corners cleanly.
      endScale = Math.max(vw / 2 / 5.8, vh / 2 / 50) * 1.48;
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
