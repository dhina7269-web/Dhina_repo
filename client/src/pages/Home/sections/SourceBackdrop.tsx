import { useEffect, useRef } from "react";
import { isFinished } from "@/lib/motion/pageFinish";
import { releasedTotal } from "@/lib/motion/pinRelease";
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
 * The circles are part of the pinned steps frame, so the browser itself
 * moves them with the headings. (They must not be placed from a scroll
 * handler: phones scroll the page before scripts run, so the circles would
 * trail behind the text.) The pin stage cuts them off at its edges, and
 * SourceSky is the background behind them. Scripts only turn the circles
 * and their light as the page scrolls (not with reduced motion). The headings, eyebrows and step numbers are painted with the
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
  const circles = useRef<HTMLDivElement>(null);
  const canvasA = useRef<HTMLCanvasElement>(null);
  const canvasB = useRef<HTMLCanvasElement>(null);
  const glRef = useRef<SoffitHandle[]>([]);
  const reduced = usePrefersReducedMotion();

  // The gradient: still with reduced motion, and only animating while the
  // band with the circles is on screen (update() below switches it).
  useEffect(() => {
    const el = circles.current;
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
    return () => {
      ga.stop();
      gb.stop();
      glRef.current = [];
      el.classList.remove("has-gl");
    };
  }, [reduced]);

  useEffect(() => {
    const ring = circles.current;
    if (!ring) return;

    let frame = 0;
    let last = "";
    // The circles turn with the scroll; once the page is finished, only forward.
    let maxY = 0;
    const rest = () => {
      last = "";
      glRef.current.forEach((g) => g.setActive(false));
    };

    // Elements are looked up once, and again when the page's height changes
    // or React has replaced them.
    let nodes: Record<"bottom" | "stage", HTMLElement> | null = null;
    let texts: HTMLElement[] = [];
    let marks: HTMLElement[] = [];
    const findTargets = () => {
      texts = Array.from(document.querySelectorAll<HTMLElement>(TEXT_TARGETS));
      marks = Array.from(document.querySelectorAll<HTMLElement>(MARK_TARGETS));
    };
    const find = () => {
      if (nodes && nodes.bottom.isConnected && nodes.stage.isConnected) return nodes;
      const q = (s: string) => document.querySelector<HTMLElement>(s);
      const bottom = q(".watch-band");
      const stage = q(".steps-pin-stage");
      nodes = bottom && stage ? { bottom, stage } : null;
      findTargets();
      return nodes;
    };
    const written = new WeakMap<HTMLElement, string>();
    const discs = Array.from(ring.children) as HTMLElement[];
    const cvs = [canvasA.current, canvasB.current];

    // Every frame: first all the measuring, then all the writing, so the
    // browser works out the layout once instead of once per element.
    const update = () => {
      frame = 0;
      const n = find();
      if (!n) return rest();
      const vh = window.innerHeight;
      const vw = window.innerWidth;
      const from = Math.max(0, Math.round(n.stage.getBoundingClientRect().top));
      const to = Math.min(vh, Math.round(n.bottom.getBoundingClientRect().top));
      if (to <= from) return rest();
      if (marks.some((m) => !m.isConnected) || texts.some((t) => !t.isConnected)) findTargets();
      const box = ring.getBoundingClientRect();
      const fullY = window.scrollY + releasedTotal();
      maxY = isFinished() ? Math.max(maxY, fullY) : fullY;
      const angle = reduced ? 0 : (maxY * 0.045) % 360;

      // Where the circles are on screen. Turning them leaves centre and radius unchanged, so layout sizes describe them.
      const [a, b] = discs.map((c) => {
        const r = c.offsetWidth / 2;
        return { x: box.left + c.offsetLeft + r, y: box.top + c.offsetTop + r, r };
      });
      if (!a || !b) return;
      const textBoxes = texts.map((t) => t.getBoundingClientRect());
      const markBoxes = marks.map((m) => m.getBoundingClientRect());

      const key = `${from}|${to}|${box.top.toFixed(1)}|${angle.toFixed(2)}|${vw}|${vh}|${a.r}`;
      if (key !== last) {
        last = key;
        const mid = (from + to) / 2;
        [a, b].forEach((c, i) => {
          discs[i].style.setProperty("--sc-rot", `${angle.toFixed(2)}deg`);
          // Turn each circle's light so its bright end faces the middle of
          // the visible band: the circles are larger than the screen, and a
          // fixed light would leave the glow off-screen.
          const deg = (Math.atan2(mid - c.y, vw / 2 - c.x) * 180) / Math.PI;
          cvs[i]?.style.setProperty("--gl-aim", `${(deg - GLOW_BASE_DEG).toFixed(2)}deg`);
          // Only a circle that reaches into the visible band is animated.
          glRef.current[i]?.setActive(c.y + c.r > from && c.y - c.r < to && c.x + c.r > 0 && c.x - c.r < vw);
        });
      }

      // Circle positions relative to each text element's own box: its
      // bounding box already includes any translate it is animating with.
      texts.forEach((t, k) => {
        const r = textBoxes[k];
        // Off-screen text waits until it is about to show.
        if (written.has(t) && (r.bottom < -80 || r.top > vh + 80)) return;
        const values = [a.x - r.left, a.y - r.top, a.r, b.x - r.left, b.y - r.top, b.r].map((v) => `${v.toFixed(1)}px`);
        const sig = values.join();
        if (written.get(t) === sig) return;
        written.set(t, sig);
        CIRCLE_VARS.forEach((v, i) => t.style.setProperty(v, values[i]));
        if (!t.hasAttribute("data-sb-text")) t.setAttribute("data-sb-text", "");
      });
      marks.forEach((m, k) => {
        const r = markBoxes[k];
        if (!r.width) return;
        const x = r.left + r.width / 2;
        const y = r.top + r.height / 2;
        const inCircle = [a, b].some((c) => (x - c.x) ** 2 + (y - c.y) ** 2 < c.r * c.r);
        if (inCircle !== m.hasAttribute("data-sb-in")) m.toggleAttribute("data-sb-in", inCircle);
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
    const ro = new ResizeObserver(() => {
      findTargets();
      schedule();
    });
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
    <div className="source-backdrop-circles" ref={circles} aria-hidden="true">
      <span className="sb-circle sb-circle-a">
        <canvas className="sb-gl" ref={canvasA} />
      </span>
      <span className="sb-circle sb-circle-b">
        <canvas className="sb-gl" ref={canvasB} />
      </span>
    </div>
  );
}

/** The blue background of the pin stage: holds still on screen while the
 * steps and products move over it. */
export function SourceSky() {
  return (
    <div className="source-sky" aria-hidden="true">
      <div />
    </div>
  );
}
