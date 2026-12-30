import { useEffect, useRef } from "react";
import { usePrefersReducedMotion } from "@/lib/motion/usePrefersReducedMotion";

/** Pixels per second while the page stands still. */
const CRUISE = 80;
/** Share of the scroll speed that is added, and the most it may add. */
const SCROLL_SHARE = 0.55;
const MAX_BOOST = 1300;

/**
 * Running line of names: always moving to the left, faster while the page is
 * scrolled (either way), then easing back to its usual pace. The names are in
 * the page twice, so it runs round without a gap. Runs only while on screen;
 * stands still when the visitor prefers less motion.
 */
export function RangeTicker({ names }: { names: string[] }) {
  const boxRef = useRef<HTMLDivElement>(null);
  const trackRef = useRef<HTMLDivElement>(null);
  const reduced = usePrefersReducedMotion();

  useEffect(() => {
    const box = boxRef.current;
    const track = trackRef.current;
    if (!box || !track || reduced) return;
    let frame = 0;
    let last = 0;
    let scroll = 0;
    let boost = 0;
    let x = 0;
    let loop = 0;

    const tick = (now: number) => {
      const real = (now - last) / 1000;
      const dt = Math.min(0.05, Math.max(0.001, real));
      last = now;
      const y = window.scrollY;
      const wanted = Math.min(MAX_BOOST, (Math.abs(y - scroll) / Math.max(0.001, real)) * SCROLL_SHARE);
      scroll = y;
      // Picks up quickly, slows down gently.
      boost += (wanted - boost) * (1 - Math.exp(-dt / (wanted > boost ? 0.12 : 0.5)));
      if (loop) {
        x = (x + (CRUISE + boost) * dt) % loop;
        track.style.transform = `translate3d(${-x}px, 0, 0)`;
      }
      frame = requestAnimationFrame(tick);
    };

    // One set of names; changes with the window size and when the font loads.
    const measure = new ResizeObserver(() => {
      loop = track.getBoundingClientRect().width / 2;
    });
    measure.observe(track);
    const seen = new IntersectionObserver(([e]) => {
      cancelAnimationFrame(frame);
      if (!e.isIntersecting) return;
      last = performance.now();
      scroll = window.scrollY;
      frame = requestAnimationFrame(tick);
    });
    seen.observe(box);
    return () => {
      cancelAnimationFrame(frame);
      measure.disconnect();
      seen.disconnect();
      track.style.transform = "";
    };
  }, [reduced]);

  // Decorative: the same names are links in Browse by category above.
  return (
    <div ref={boxRef} className="bs-range" aria-hidden="true">
      <div ref={trackRef} className="bs-range-track">
        {[0, 1].map(copy => names.map(name => <span key={`${copy}-${name}`}>{name}</span>))}
      </div>
    </div>
  );
}
