import { useEffect, useRef, useState, type RefObject } from "react";
import { scrollPos } from "./scrollPos";
import { prefersReducedMotion } from "./usePrefersReducedMotion";

/**
 * Header scroll state (Effect 3):
 * - scrolled (> 10px): top-of-page see-through glass switches to scrolled state.
 * - compact (> 80px): visually 8px shorter & more opaque via GPU transform/opacity (no layout shift).
 * - hidden (> 160px downward, desktop/tablet > 640px only): slides up cleanly; any upward scroll reveals it.
 */
export function useHeaderScroll(
  _headerRef: RefObject<HTMLElement | null>,
  suspended: boolean
) {
  const lastYRef = useRef(0);
  const [state, setState] = useState(() => ({
    scrolled: typeof window !== "undefined" ? window.scrollY > 10 : false,
    compact: false,
    hidden: false,
  }));

  const stateRef = useRef(state);

  useEffect(() => {
    if (typeof window === "undefined") return;
    lastYRef.current = window.scrollY;
    // Media queries are created once (not on every scroll event), and the
    // state is worked out at most once per frame.
    const phoneMq = window.matchMedia("(max-width: 640px)");
    let frame = 0;

    const update = (y = scrollPos()) => {
      frame = 0;
      const isPhone = phoneMq.matches;
      const reduced = prefersReducedMotion();
      const delta = y - lastYRef.current;

      const prev = stateRef.current;
      const scrolled = y > 10;
      const compact = !suspended && y > 80;
      let hidden = prev.hidden;

      if (suspended || isPhone || reduced || y <= 160) {
        hidden = false;
        lastYRef.current = y;
      } else if (delta > 6) {
        hidden = true;
        lastYRef.current = y;
      } else if (delta < -6) {
        hidden = false;
        lastYRef.current = y;
      }

      // React only hears about real changes, not every frame of the scroll.
      if (prev.scrolled === scrolled && prev.compact === compact && prev.hidden === hidden) return;
      stateRef.current = { scrolled, compact, hidden };
      setState(stateRef.current);
    };

    const schedule = () => {
      if (!frame) frame = requestAnimationFrame(() => update());
    };
    update(window.scrollY);
    window.addEventListener("scroll", schedule, { passive: true });
    window.addEventListener("resize", schedule, { passive: true });
    return () => {
      if (frame) cancelAnimationFrame(frame);
      window.removeEventListener("scroll", schedule);
      window.removeEventListener("resize", schedule);
    };
  }, [suspended]);

  return state;
}
