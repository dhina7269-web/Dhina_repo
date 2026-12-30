import { useEffect, useRef } from "react";
import { follow } from "@/lib/motion/follow";
import "./HexBackdrop.css";

/**
 * Background for Browse by category: deep blue with glowing hexagon
 * outlines with rounded corners, some partly off the edges. An orange light
 * travels along each outline as the page scrolls (scroll position, not
 * time: it stops when the scroll stops), each hexagon at its own speed and
 * direction. Not with reduced motion. Wide screens and phones get their own
 * layout.
 */

/** Pointy-top hexagon outline around (cx, cy), radius r, rounded corners. */
function hexPath(cx: number, cy: number, r: number) {
  const pts = Array.from({ length: 6 }, (_, i) => {
    const a = (Math.PI / 180) * (60 * i - 90);
    return [cx + r * Math.cos(a), cy + r * Math.sin(a)];
  });
  const k = 0.14; // how much of each side the rounding takes
  const lerp = (p: number[], q: number[], t: number) =>
    [p[0] + (q[0] - p[0]) * t, p[1] + (q[1] - p[1]) * t].map(v => v.toFixed(1)).join(",");
  let d = "";
  pts.forEach((p, i) => {
    const prev = pts[(i + 5) % 6];
    const next = pts[(i + 1) % 6];
    d += `${i ? "L" : "M"}${lerp(p, prev, k)} Q${p[0].toFixed(1)},${p[1].toFixed(1)} ${lerp(p, next, k)} `;
  });
  return d + "Z";
}

type Hex = { cx: number; cy: number; r: number; o: number };

// Around the edges, so the middle where the tiles sit stays calm.
const WIDE: Hex[] = [
  { cx: 170, cy: 150, r: 220, o: 0.7 }, // upper left
  { cx: 1330, cy: 60, r: 230, o: 1 }, // upper right
  { cx: 1530, cy: 430, r: 170, o: 0.55 }, // right
  { cx: 1250, cy: 760, r: 200, o: 0.9 }, // lower right
  { cx: 60, cy: 700, r: 190, o: 0.6 }, // lower left
];

const MID: Hex[] = [
  { cx: 110, cy: 70, r: 190, o: 0.7 },
  { cx: 740, cy: 120, r: 200, o: 1 },
  { cx: 20, cy: 640, r: 170, o: 0.6 },
  { cx: 800, cy: 760, r: 180, o: 0.75 },
  { cx: 300, cy: 1150, r: 190, o: 0.85 },
];

const TALL: Hex[] = [
  { cx: 330, cy: 120, r: 160, o: 0.9 },
  { cx: 30, cy: 520, r: 140, o: 0.6 },
  { cx: 380, cy: 900, r: 150, o: 0.75 },
  { cx: 40, cy: 1280, r: 150, o: 0.65 },
  { cx: 340, cy: 1560, r: 160, o: 0.85 },
];

function Layer({ hexes, box, cls }: { hexes: Hex[]; box: string; cls: string }) {
  return (
    <svg className={cls} viewBox={box} preserveAspectRatio="xMidYMid slice">
      {hexes.map((h, i) => {
        const d = hexPath(h.cx, h.cy, h.r);
        // Each hexagon's light: its own start point, speed (laps over the
        // section's scroll) and direction. Read by HexBackdrop's scroll code.
        const start = (i * 23) % 100;
        const laps = (1.2 + ((i * 0.37) % 0.9)) * (i % 2 ? -1 : 1);
        return (
          <g key={i} opacity={h.o} data-start={start} data-laps={laps.toFixed(2)}>
            {/* wide soft halo, the bright line, then the travelling light */}
            <path className="hb-halo" d={d} />
            <path className="hb-line" d={d} />
            <path className="hb-pulse-glow" d={d} pathLength={100} />
            <path className="hb-pulse" d={d} pathLength={100} />
          </g>
        );
      })}
    </svg>
  );
}

export function HexBackdrop() {
  const ref = useRef<HTMLDivElement>(null);
  // Scroll-driven lights: p goes 0 -> 1 while the section crosses the screen
  // (its top at the screen bottom -> its bottom at the screen top), and each
  // light moves round its hexagon by laps * p. Only while on screen.
  useEffect(() => {
    const el = ref.current;
    if (!el || window.matchMedia("(prefers-reduced-motion: reduce)").matches) return;
    const groups = Array.from(el.querySelectorAll<SVGGElement>("g[data-laps]")).map(g => ({
      start: Number(g.dataset.start) || 0,
      laps: Number(g.dataset.laps) || 1,
      paths: Array.from(g.querySelectorAll<SVGPathElement>(".hb-pulse, .hb-pulse-glow")),
    }));
    let raf = 0;
    let onScreen = false;
    let lastP = -1;
    // The lights glide after the scroll, so a hard flick does not make them leap.
    const lights = follow(
      p => {
        if (Math.abs(p - lastP) < 0.0005) return;
        lastP = p;
        for (const g of groups) {
          const off = (((g.start - g.laps * p * 100) % 100) + 100) % 100;
          for (const path of g.paths) path.style.strokeDashoffset = off.toFixed(2);
        }
      },
      { time: 0.16, maxSpeed: 0.8 }
    );
    const update = () => {
      raf = 0;
      const r = el.getBoundingClientRect();
      const vh = window.innerHeight || 1;
      const p = Math.min(1, Math.max(0, (vh - r.top) / Math.max(1, vh + r.height)));
      lights.to(p, !onScreen);
    };
    const onScroll = () => {
      if (onScreen && !raf) raf = requestAnimationFrame(update);
    };
    const io = new IntersectionObserver(([entry]) => {
      onScreen = entry.isIntersecting;
      if (onScreen) onScroll();
    });
    io.observe(el);
    window.addEventListener("scroll", onScroll, { passive: true });
    update();
    return () => {
      io.disconnect();
      lights.stop();
      window.removeEventListener("scroll", onScroll);
      if (raf) cancelAnimationFrame(raf);
    };
  }, []);
  return (
    <div ref={ref} className="hex-backdrop" aria-hidden="true">
      <Layer hexes={WIDE} box="0 0 1600 860" cls="hb-wide" />
      <Layer hexes={MID} box="0 0 820 1160" cls="hb-mid" />
      <Layer hexes={TALL} box="0 0 400 1700" cls="hb-tall" />
    </div>
  );
}
