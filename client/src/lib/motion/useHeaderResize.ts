import { useLayoutEffect, useRef, type RefObject } from "react";
import { prefersReducedMotion } from "./usePrefersReducedMotion";

/** Same length and curve as --hdr-move in Header.css. */
const MOVE: KeyframeAnimationOptions = { duration: 600, easing: "cubic-bezier(.45, .05, .15, 1)" };

/** The parts that change size, and the point each one keeps in place. */
const PARTS = [
  { find: ".brand-lock img", origin: "0 50%", base: "" },
  { find: ".nav > a.button", origin: "100% 50%", base: "" },
  // Centred with a transform of its own, which the animation has to keep.
  { find: ".nav > .nav-links", origin: "50% 50%", base: "translate(-50%, -50%) " },
];

/**
 * PC header: the logo, menu and quote button are larger at the top of the page.
 * They take their new size at once and only their scale is animated, from the
 * old size to the new one. Animating the sizes themselves made the browser lay
 * out the page again on every frame of the scroll.
 */
export function useHeaderResize(headerRef: RefObject<HTMLElement | null>, scrolled: boolean) {
  const last = useRef<{ w: number; h: number; x: number; y: number; run: Animation | null }[]>([]);
  const shown = useRef(scrolled);

  useLayoutEffect(() => {
    const header = headerRef.current;
    if (!header) return;
    const parts = PARTS.map(p => header.querySelector<HTMLElement>(p.find));
    const measure = () => parts.map(el => ({ w: el?.offsetWidth ?? 0, h: el?.offsetHeight ?? 0 }));
    const animate =
      shown.current !== scrolled && !prefersReducedMotion() && window.matchMedia("(min-width: 901px)").matches;
    shown.current = scrolled;
    // How far a move still under way has come, before it is replaced.
    const under = last.current.map(p => {
      const done = p.run?.effect?.getComputedTiming().progress;
      if (done == null) return [1, 1];
      return [p.x + (1 - p.x) * done, p.y + (1 - p.y) * done];
    });
    const now = measure();
    last.current = now.map((size, i) => {
      const el = parts[i];
      const old = last.current[i];
      old?.run?.cancel();
      if (!animate || !el || !old?.w || !size.w) return { ...size, x: 1, y: 1, run: null };
      const x = (old.w / size.w) * under[i][0];
      const y = (old.h / size.h) * under[i][1];
      const { base, origin } = PARTS[i];
      const run = el.animate(
        [
          { transformOrigin: origin, transform: `${base}scale(${x.toFixed(4)}, ${y.toFixed(4)})` },
          { transformOrigin: origin, transform: `${base}scale(1, 1)` },
        ],
        MOVE
      );
      return { ...size, x, y, run };
    });
  }, [headerRef, scrolled]);

  // Fonts and the window change the sizes too: keep the noted ones right.
  useLayoutEffect(() => {
    const header = headerRef.current;
    if (!header || !("ResizeObserver" in window)) return;
    const els = PARTS.map(p => header.querySelector<HTMLElement>(p.find));
    const ro = new ResizeObserver(() => {
      els.forEach((el, i) => {
        const note = last.current[i];
        if (el && note) Object.assign(note, { w: el.offsetWidth, h: el.offsetHeight });
      });
    });
    els.forEach(el => el && ro.observe(el));
    return () => ro.disconnect();
  }, [headerRef]);
}
