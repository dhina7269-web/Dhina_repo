import { useEffect, useState, type RefObject } from "react";
import { MOTION } from "./tokens";
import { usePrefersReducedMotion } from "./usePrefersReducedMotion";

// Update the existing text node in place: assigning textContent replaces the
// node every frame, a DOM insertion that can restyle the whole page (the site
// has page-level :has() rules).
function setText(el: HTMLElement, text: string) {
  const node = el.firstChild;
  if (node && node.nodeType === Node.TEXT_NODE && !node.nextSibling) {
    if (node.nodeValue !== text) node.nodeValue = text;
  } else {
    el.textContent = text;
  }
}

/**
 * Exact solver for CSS cubic-bezier(.22, 1, .36, 1) (--ease-out).
 */
function cubicEaseOut(t: number): number {
  if (t <= 0) return 0;
  if (t >= 1) return 1;
  const cx = 3 * 0.22;
  const bx = 3 * (0.36 - 0.22) - cx;
  const ax = 1 - cx - bx;
  const cy = 3 * 1;
  const by = 3 * (1 - 1) - cy;
  const ay = 1 - cy - by;

  let u = t;
  for (let i = 0; i < 6; i++) {
    const x = ((ax * u + bx) * u + cx) * u - t;
    const dx = (3 * ax * u + 2 * bx) * u + cx;
    if (Math.abs(x) < 1e-5 || Math.abs(dx) < 1e-5) break;
    u -= x / dx;
  }
  u = Math.min(1, Math.max(0, u));
  return ((ay * u + by) * u + cy) * u;
}

export type CountUpOptions = {
  target: number;
  duration?: number;
  decimals?: number;
  onComplete?: () => void;
  /** When given, each frame writes straight into this element instead of
   *  re-rendering React 60 times a second (much smoother). */
  liveRef?: RefObject<HTMLElement | null>;
  format?: (n: string) => string;
};

/**
 * Counts a number from 0 to `target` once the observed element becomes visible.
 * Respects `prefers-reduced-motion: reduce` by returning the final value immediately.
 */
export function useCountUp(
  ref: RefObject<HTMLElement | null>,
  { target, duration = MOTION.countDuration, decimals = 0, onComplete, liveRef, format = n => n }: CountUpOptions
) {
  const reduced = usePrefersReducedMotion();
  const [value, setValue] = useState<number>(() => (reduced ? target : 0));
  const [done, setDone] = useState<boolean>(reduced);

  useEffect(() => {
    if (reduced) {
      setValue(target);
      setDone(true);
      onComplete?.();
      return;
    }

    const el = ref.current;
    if (!el || typeof window === "undefined" || !("IntersectionObserver" in window)) {
      setValue(target);
      setDone(true);
      onComplete?.();
      return;
    }

    setDone(false);

    let raf = 0;
    let started = false;

    const run = () => {
      if (started) return;
      started = true;
      const start = performance.now();
      const tick = (now: number) => {
        const elapsed = now - start;
        const progress = Math.min(1, elapsed / duration);
        const eased = cubicEaseOut(progress);
        const current = target * eased;
        const v = decimals > 0 ? Number(current.toFixed(decimals)) : Math.round(current);
        const live = liveRef?.current;
        if (live) setText(live, format(decimals > 0 ? v.toFixed(decimals) : String(v)));
        else setValue(v);
        if (progress < 1) {
          raf = requestAnimationFrame(tick);
        } else {
          const live = liveRef?.current;
          if (live) setText(live, format(decimals > 0 ? target.toFixed(decimals) : String(Math.round(target))));
          setValue(target);
          setDone(true);
          onComplete?.();
        }
      };
      raf = requestAnimationFrame(tick);
    };

    const rect = el.getBoundingClientRect();
    if (rect.bottom <= 0) {
      setValue(target);
      setDone(true);
      onComplete?.();
      return;
    }

    const io = new IntersectionObserver(
      entries => {
        if (entries.some(e => e.isIntersecting)) {
          io.disconnect();
          run();
        }
      },
      { threshold: 0.15 }
    );
    if (rect.top < window.innerHeight && rect.bottom > 0) {
      run();
    } else {
      io.observe(el);
    }

    return () => {
      io.disconnect();
      if (raf) cancelAnimationFrame(raf);
    };
  }, [ref, target, duration, decimals, reduced]);

  const formatted = decimals > 0 ? value.toFixed(decimals) : String(Math.round(value));
  return { value, formatted, done };
}
