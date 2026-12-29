import { useEffect } from "react";
import { prefersReducedMotion } from "./usePrefersReducedMotion";
import "./siteCursor.css";

const SVG = "http://www.w3.org/2000/svg";
const ORANGE = "#e8772e";
const SKY = "#2196e3";
const EASE = "cubic-bezier(.22, 1, .36, 1)";
/** Fast repeated clicks (carousel arrows) never pile up more than this. */
const MAX_BURSTS = 4;
/** Clicking into a field is typing, not pressing: no effect there. */
const FIELDS = "input:not([type=checkbox], [type=radio], [type=submit], [type=button]), textarea, select, [contenteditable=true]";

/** The six corners of a hexagon of radius r around the middle of the 72px box. */
const corners = (r: number) =>
  Array.from({ length: 6 }, (_, i) => {
    const a = (Math.PI / 3) * i - Math.PI / 2;
    return [36 + r * Math.cos(a), 36 + r * Math.sin(a)] as const;
  });

const shape = (tag: string, attrs: Record<string, string | number>) => {
  const el = document.createElementNS(SVG, tag);
  for (const k in attrs) el.setAttribute(k, String(attrs[k]));
  return el;
};

function burst(x: number, y: number) {
  const open = document.querySelectorAll(".click-burst");
  if (open.length >= MAX_BURSTS) open[0].remove();

  const svg = shape("svg", { class: "click-burst", viewBox: "0 0 72 72", "aria-hidden": "true" }) as SVGSVGElement;
  svg.style.left = `${x}px`;
  svg.style.top = `${y}px`;
  const ring = shape("polygon", {
    points: corners(18).map(p => p.map(n => n.toFixed(2)).join(",")).join(" "),
    fill: "none", stroke: SKY, "stroke-width": 2.4, "stroke-linejoin": "round",
  });
  const atoms = corners(16).map(([cx, cy], i) => shape("circle", { cx, cy, r: 2.6, fill: i % 2 ? SKY : ORANGE }));
  svg.append(ring, ...atoms);
  document.body.append(svg);

  // Only transform and opacity change, so the page behind is never redrawn.
  const done = ring.animate(
    [{ transform: "scale(.2) rotate(-30deg)", opacity: 1 }, { opacity: .9, offset: .7 }, { transform: "scale(1.15) rotate(0deg)", opacity: 0 }],
    { duration: 480, easing: EASE, fill: "forwards" },
  );
  atoms.forEach(a =>
    a.animate(
      [{ transform: "scale(.2)", opacity: 1 }, { opacity: 1, offset: .8 }, { transform: "scale(1.9)", opacity: 0 }],
      { duration: 560, easing: EASE, fill: "forwards" },
    ),
  );
  done.finished.then(() => window.setTimeout(() => svg.remove(), 100), () => svg.remove());
}

/**
 * The website's own mouse pointer, and a small hexagon burst where the visitor
 * clicks or taps. The admin panel keeps the normal pointer. With reduced
 * motion the pointer stays and the burst is left out.
 */
export function useSiteCursor() {
  useEffect(() => {
    const root = document.documentElement;
    if (window.matchMedia("(hover: hover) and (pointer: fine)").matches) root.classList.add("site-cursor");

    let byMouse = false;
    const show = (e: MouseEvent) => {
      if (prefersReducedMotion()) return;
      if (e.target instanceof Element && e.target.closest(FIELDS)) return;
      burst(e.clientX, e.clientY);
    };
    // A mouse answers on the press. A finger waits for the tap to complete, so
    // starting a scroll shows nothing.
    const onDown = (e: PointerEvent) => {
      byMouse = e.pointerType === "mouse";
      if (byMouse && e.button === 0) show(e);
    };
    const onClick = (e: MouseEvent) => {
      // detail 0: pressed from the keyboard, there is no place to show it.
      if (!byMouse && e.detail > 0) show(e);
    };
    window.addEventListener("pointerdown", onDown, { capture: true, passive: true });
    window.addEventListener("click", onClick, { capture: true, passive: true });
    return () => {
      root.classList.remove("site-cursor");
      window.removeEventListener("pointerdown", onDown, true);
      window.removeEventListener("click", onClick, true);
      document.querySelectorAll(".click-burst").forEach(el => el.remove());
    };
  }, []);
}
