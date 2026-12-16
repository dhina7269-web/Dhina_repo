import { useEffect, useRef } from "react";
import { usePrefersReducedMotion } from "@/lib/motion/usePrefersReducedMotion";
import "./SourceBackdrop.css";

/**
 * Light background with two large gradient circles behind the
 * "Search. Compare. Connect. Quote." steps and Featured products.
 *
 * It is a fixed layer behind all content, cut each frame to the band
 * between the bottom of the category cards and the top of the video
 * section, so nothing else on the page changes. The circles move with the
 * steps section and turn slowly as the page scrolls (not with reduced
 * motion).
 */
export function SourceBackdrop() {
  const layer = useRef<HTMLDivElement>(null);
  const circles = useRef<HTMLDivElement>(null);
  const reduced = usePrefersReducedMotion();

  useEffect(() => {
    const el = layer.current;
    const ring = circles.current;
    if (!el || !ring) return;

    let frame = 0;
    let last = "";
    const update = () => {
      frame = 0;
      const top = document.querySelector(".home-categories-section");
      const bottom = document.querySelector(".watch-band");
      const steps = document.querySelector(".steps-section");
      if (!top || !bottom || !steps) {
        el.style.visibility = "hidden";
        return;
      }
      const vh = window.innerHeight;
      const from = Math.max(0, Math.round(top.getBoundingClientRect().bottom));
      const to = Math.min(vh, Math.round(bottom.getBoundingClientRect().top));
      const stepsTop = Math.round(steps.getBoundingClientRect().top);
      const angle = reduced ? 0 : (window.scrollY * 0.045) % 360;
      const key = `${from}|${to}|${stepsTop}|${angle.toFixed(2)}`;
      if (key === last) return;
      last = key;
      if (to <= from) {
        el.style.visibility = "hidden";
        return;
      }
      el.style.visibility = "visible";
      el.style.clipPath = `inset(${from}px 0 ${vh - to}px 0)`;
      ring.style.transform = `translate3d(0, ${stepsTop}px, 0)`;
      ring.style.setProperty("--sc-rot", `${angle}deg`);
    };
    const schedule = () => {
      if (!frame) frame = requestAnimationFrame(update);
    };

    update();
    window.addEventListener("scroll", schedule, { passive: true });
    window.addEventListener("resize", schedule);
    // Layout settles after images and the pinned sections measure up.
    const ro = new ResizeObserver(schedule);
    ro.observe(document.body);
    return () => {
      cancelAnimationFrame(frame);
      window.removeEventListener("scroll", schedule);
      window.removeEventListener("resize", schedule);
      ro.disconnect();
    };
  }, [reduced]);

  return (
    <div className="source-backdrop" ref={layer} aria-hidden="true">
      <div className="source-backdrop-circles" ref={circles}>
        <span className="sb-circle sb-circle-a" />
        <span className="sb-circle sb-circle-b" />
      </div>
    </div>
  );
}
