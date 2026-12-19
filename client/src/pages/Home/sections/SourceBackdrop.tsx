import { useEffect, useRef } from "react";
import { usePrefersReducedMotion } from "@/lib/motion/usePrefersReducedMotion";
import { startSoffit, type SoffitHandle } from "./soffitGradient";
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
/** Where the gradient's bright end sits in its own frame: measured, about
 * 60deg clockwise from the right (lower right), near the rim. */
const GLOW_BASE_DEG = 60;
const CIRCLE_VARS = ["--sba-x", "--sba-y", "--sba-r", "--sbb-x", "--sbb-y", "--sbb-r"];

/**
 * Two large circles in the page's blue on a light background, behind the
 * "Search. Compare. Connect. Quote." steps and Featured products.
 *
 * It is a fixed layer behind all content, cut each frame to the band
 * between the bottom of the category cards and the top of the video
 * section, so nothing else on the page changes. The circles move with the
 * steps section and turn slowly as the page scrolls (not with reduced
 * motion). The headings, eyebrows and step numbers are painted with the
 * same two circles (see SourceBackdrop.css), so each letter is white in a
 * circle and navy over the light background. Eyebrow dots and
 * carousel dots switch as a whole (data-sb-in).
 *
 * Inside the circles runs the animated "Soffit" light gradient
 * (soffitGradient.ts), one canvas per circle framed to that circle, so the
 * whole picture shows in each. Without WebGL2 the circles keep their plain
 * blue fill.
 */
export function SourceBackdrop() {
  const layer = useRef<HTMLDivElement>(null);
  const circles = useRef<HTMLDivElement>(null);
  const canvasA = useRef<HTMLCanvasElement>(null);
  const canvasB = useRef<HTMLCanvasElement>(null);
  const glRef = useRef<SoffitHandle[]>([]);
  const reduced = usePrefersReducedMotion();

  // The gradient: still with reduced motion, and only animating while the
  // band with the circles is on screen (update() below switches it).
  useEffect(() => {
    const el = layer.current;
    const a = canvasA.current;
    const b = canvasB.current;
    if (!el || !a || !b) return;
    const ga = startSoffit(a, reduced);
    const gb = ga && startSoffit(b, reduced);
    if (!ga || !gb) {
      ga?.stop();
      return;
    }
    glRef.current = [ga, gb];
    el.classList.add("has-gl");
    const on = el.style.visibility === "visible";
    ga.setActive(on);
    gb.setActive(on);
    return () => {
      ga.stop();
      gb.stop();
      glRef.current = [];
      el.classList.remove("has-gl");
    };
  }, [reduced]);

  useEffect(() => {
    const el = layer.current;
    const ring = circles.current;
    if (!el || !ring) return;

    let frame = 0;
    let last = "";
    let bandMid = 0;
    const update = () => {
      frame = 0;
      const top =
        document.querySelector(".brand-story-section") ??
        document.querySelector(".home-categories-section");
      const bottom = document.querySelector(".watch-band");
      const steps = document.querySelector(".steps-section");
      if (!top || !bottom || !steps) {
        el.style.visibility = "hidden";
        glRef.current.forEach((g) => g.setActive(false));
        return;
      }
      const vh = window.innerHeight;
      const stepsStage = document.querySelector(".steps-pin-stage");
      const topAnchor = stepsStage ? stepsStage.getBoundingClientRect().top : top.getBoundingClientRect().bottom;
      const from = Math.max(0, Math.round(topAnchor));
      const to = Math.min(vh, Math.round(bottom.getBoundingClientRect().top));
      bandMid = (from + to) / 2;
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
        glRef.current.forEach((g) => g.setActive(false));
        return;
      }
      el.style.visibility = "visible";
      glRef.current.forEach((g) => g.setActive(true));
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
      // Turn each circle's light so its bright end faces the middle of the
      // visible band: the circles are larger than the screen, and a fixed
      // light would leave the glow off-screen.
      const cvs = [canvasA.current, canvasB.current];
      [a, b].forEach((c, i) => {
        const cv = cvs[i];
        if (!cv) return;
        const deg = (Math.atan2(bandMid - c.y, window.innerWidth / 2 - c.x) * 180) / Math.PI;
        cv.style.setProperty("--gl-aim", `${(deg - GLOW_BASE_DEG).toFixed(2)}deg`);
      });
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
        const inCircle = circlesNow.some((c) => (x - c.x) ** 2 + (y - c.y) ** 2 < c.r * c.r);
        if (inCircle !== t.hasAttribute("data-sb-in")) t.toggleAttribute("data-sb-in", inCircle);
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
      document.querySelectorAll(MARK_TARGETS).forEach((t) => t.removeAttribute("data-sb-in"));
    };
  }, [reduced]);

  return (
    <div className="source-backdrop" ref={layer} aria-hidden="true">
      <div className="source-backdrop-circles" ref={circles}>
        <span className="sb-circle sb-circle-a">
          <canvas className="sb-gl" ref={canvasA} />
        </span>
        <span className="sb-circle sb-circle-b">
          <canvas className="sb-gl" ref={canvasB} />
        </span>
      </div>
    </div>
  );
}
