import { useEffect, useRef } from "react";
import { usePrefersReducedMotion } from "@/lib/motion/usePrefersReducedMotion";
import "./SourceBackdrop.css";

/** Text painted letter by letter in the colour of what is behind it. */
const TEXT_TARGETS = [
  ".steps-section .eyebrow",
  ".steps-section h2 .word",
  ".steps-section .step > span",
  ".featured-open > .section-head .eyebrow",
  ".featured-open > .section-head h2 .word",
].join(",");
/** Small marks that switch colour as a whole. */
const MARK_TARGETS = [
  ".steps-section .eyebrow > span",
  ".featured-open > .section-head .eyebrow > span",
  ".featured-open .fc-dot",
].join(",");
const CIRCLE_VARS = ["--sba-x", "--sba-y", "--sba-r", "--sbb-x", "--sbb-y", "--sbb-r"];

/**
 * Two large light gradient circles over the page's blue, behind the
 * "Search. Compare. Connect. Quote." steps and Featured products.
 *
 * It is a fixed layer behind all content, cut each frame to the band
 * between the bottom of the category cards and the top of the video
 * section, so nothing else on the page changes. The circles move with the
 * steps section and turn slowly as the page scrolls (not with reduced
 * motion). The headings, eyebrows and step numbers are painted with the
 * same two circles (see SourceBackdrop.css), so each letter is navy on a
 * circle and keeps its original white over the blue. Eyebrow dots and
 * carousel dots switch as a whole (data-sb-light).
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
      const key = `${from}|${to}|${stepsTop}|${angle.toFixed(2)}|${Math.round(window.scrollY)}`;
      if (key === last) {
        // Text can move on its own (reveal animations), so keep it in step.
        if (to > from) markText();
        return;
      }
      last = key;
      if (to <= from) {
        el.style.visibility = "hidden";
        return;
      }
      el.style.visibility = "visible";
      el.style.clipPath = `inset(${from}px 0 ${vh - to}px 0)`;
      ring.style.transform = `translate3d(0, ${stepsTop}px, 0)`;
      ring.style.setProperty("--sc-rot", `${angle}deg`);
      markText();
    };
    const markText = () => {
      // Rotation leaves a circle's centre and radius unchanged, so the
      // bounding box centre and half the layout width describe it exactly.
      const circlesNow = Array.from(ring.children as HTMLCollectionOf<HTMLElement>).map((c) => {
        const b = c.getBoundingClientRect();
        return { x: b.left + b.width / 2, y: b.top + b.height / 2, r: c.offsetWidth / 2 };
      });
      const [a, b] = circlesNow;
      if (!a || !b) return;
      // Circle positions relative to each text element's own box: its
      // bounding box already includes any translate it is animating with.
      document.querySelectorAll<HTMLElement>(TEXT_TARGETS).forEach((t) => {
        const r = t.getBoundingClientRect();
        const values = [a.x - r.left, a.y - r.top, a.r, b.x - r.left, b.y - r.top, b.r];
        CIRCLE_VARS.forEach((v, i) => t.style.setProperty(v, `${values[i].toFixed(1)}px`));
        if (!t.hasAttribute("data-sb-text")) t.setAttribute("data-sb-text", "");
      });
      document.querySelectorAll<HTMLElement>(MARK_TARGETS).forEach((t) => {
        const r = t.getBoundingClientRect();
        if (!r.width) return;
        const x = r.left + r.width / 2;
        const y = r.top + r.height / 2;
        const onLight = circlesNow.some((c) => (x - c.x) ** 2 + (y - c.y) ** 2 < c.r * c.r);
        if (onLight !== t.hasAttribute("data-sb-light")) t.toggleAttribute("data-sb-light", onLight);
      });
    };
    const schedule = () => {
      if (!frame) frame = requestAnimationFrame(update);
    };

    update();
    window.addEventListener("scroll", schedule, { passive: true });
    window.addEventListener("resize", schedule);
    document.addEventListener("animationend", schedule, true);
    document.addEventListener("transitionend", schedule, true);
    // Layout settles after images and the pinned sections measure up.
    const ro = new ResizeObserver(schedule);
    ro.observe(document.body);
    return () => {
      cancelAnimationFrame(frame);
      window.removeEventListener("scroll", schedule);
      window.removeEventListener("resize", schedule);
      document.removeEventListener("animationend", schedule, true);
      document.removeEventListener("transitionend", schedule, true);
      ro.disconnect();
      document.querySelectorAll<HTMLElement>(TEXT_TARGETS).forEach((t) => {
        t.removeAttribute("data-sb-text");
        CIRCLE_VARS.forEach((v) => t.style.removeProperty(v));
      });
      document.querySelectorAll(MARK_TARGETS).forEach((t) => t.removeAttribute("data-sb-light"));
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
