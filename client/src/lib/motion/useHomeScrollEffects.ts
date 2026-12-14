import { useEffect } from "react";
import { prefersReducedMotion } from "./usePrefersReducedMotion";

type SectionKind = "whySlot" | "rating" | "cta";

type CachedEntry = {
  el: HTMLElement;
  top: number;
  height: number;
  kind: SectionKind;
  lastA: number;
  lastB: number;
};

type StepOffset = {
  dx: number;
  dy: number;
};

const clamp = (v: number, min: number, max: number) =>
  v < min ? min : v > max ? max : v;
const r3 = (v: number) => Math.round(v * 1000) / 1000;
const r1 = (v: number) => Math.round(v * 10) / 10;

/**
 * High-FPS continuous scroll-linked motion driver for Home (`/`) only:
 * 1. Top reading/scroll progress hairline (`scaleX` `0 -> 1`).
 * 2. Hero multi-plane exit parallax (`.hc-slides` drift + `.hero-center` fade/lift).
 * 3. Browse by category layered parallax (`.hc-parallax-head` slower, `.hc-parallax-body` faster).
 * 4. Four Sourcing steps unstack from one central scaled circle before the progress line draws.
 * 5. Why OPRL showcase / Reviews `4.9` score subtle drift & CTA finale scale settle.
 *
 * Uses cached layout geometry, writes only compositor-friendly transforms/opacities,
 * pauses work when sections are off-screen, and restores cleanly on unmount.
 */
export function useHomeScrollEffects() {
  useEffect(() => {
    if (typeof window === "undefined" || prefersReducedMotion()) return;

    const main = document.querySelector<HTMLElement>("main");
    if (!main) return;

    const progressBar = document.querySelector<HTMLElement>(".m-scroll-progress");
    const hcSlides = main.querySelector<HTMLElement>(".home-hero .hc-slides");
    const heroCenter = main.querySelector<HTMLElement>(".home-hero .hero-center");

    // Why OPRL sticky pin + Browse by category slide-over targets
    const whyCatStack = main.querySelector<HTMLElement>(".why-cat-stack");
    const whySection = whyCatStack?.querySelector<HTMLElement>(".why-section") ?? null;
    const whyPanel = whySection?.querySelector<HTMLElement>(".why-panel") ?? null;
    // Hero + facts + Why OPRL pin together as one frame (.home-pin)
    const homePin = whyCatStack?.querySelector<HTMLElement>(".home-pin") ?? null;
    const whyDim = homePin?.querySelector<HTMLElement>(":scope > .why-dim") ?? null;

    // Categories parallax targets
    const hcSection = main.querySelector<HTMLElement>(".home-categories-section");
    const hcHead = hcSection?.querySelector<HTMLElement>(".hc-parallax-head") ?? null;
    const hcBody = hcSection?.querySelector<HTMLElement>(".hc-parallax-body") ?? null;

    let whyH = 720;
    let whyStickyTop = 24;
    let lastWhyP = -1;

    // Steps unstack + line draw targets
    const stepsSection = main.querySelector<HTMLElement>(".steps-section");
    const stepsGrid = stepsSection?.querySelector<HTMLElement>(".steps-grid") ?? null;
    const stepsLine = stepsSection?.querySelector<HTMLElement>(".steps-line") ?? null;
    const stepNodes = Array.from(stepsSection?.querySelectorAll<HTMLElement>(".step") ?? []);
    const stepCircles = Array.from(stepsSection?.querySelectorAll<HTMLElement>(".step-circle") ?? []);
    const stepCopyGroups = stepCircles.map(c =>
      Array.from(c.querySelectorAll<HTMLElement>("h3, p"))
    );

    let entries: CachedEntry[] = [];
    let viewH = window.innerHeight || 900;
    let docMaxY = 1;
    let isPhone = window.matchMedia("(max-width: 640px)").matches;
    let isDesktopSteps = window.matchMedia("(min-width: 1081px)").matches;

    let heroH = 700;

    let hcTop = 0;
    let hcH = 600;

    let stepsTop = 0;
    let stepsH = 400;
    let stepsGridTop = 0;
    let stepsGridH = 220;
    let stepOffsets: StepOffset[] = [];
    let stepBigScale = 1.28;

    let lastPageProg = -1;
    let lastHeroP = -1;
    let lastHcP = -1;
    let lastSplitP = -1;
    let lastCopyOp = -1;
    let lastStepP = -1;

    const layoutCenterIn = (el: HTMLElement, ancestor: HTMLElement) => {
      let x = el.offsetWidth * 0.5;
      let y = el.offsetHeight * 0.5;
      let cur: HTMLElement | null = el;
      while (cur && cur !== ancestor) {
        x += cur.offsetLeft;
        y += cur.offsetTop;
        cur = cur.offsetParent as HTMLElement | null;
      }
      return { x, y };
    };

    const collect = () => {
      const y = window.scrollY;
      viewH = window.innerHeight || 900;
      docMaxY = Math.max(1, document.documentElement.scrollHeight - viewH);
      isPhone = window.matchMedia("(max-width: 640px)").matches;
      isDesktopSteps = window.matchMedia("(min-width: 1081px)").matches;

      const heroEl = main.querySelector<HTMLElement>(".home-hero");
      if (heroEl) heroH = Math.max(320, heroEl.getBoundingClientRect().height);

      if (homePin) {
        // The whole first screen (hero + facts + Why OPRL) is one pinned frame.
        // It is bottom-aligned: it stops the moment Why OPRL is fully on screen,
        // so the hero and facts stay above it instead of scrolling away.
        // (Why OPRL's own bottom padding leaves the breathing room under the card.)
        whyH = Math.max(320, homePin.offsetHeight || homePin.getBoundingClientRect().height);
        whyStickyTop = Math.round(Math.min(0, viewH - whyH));
        homePin.style.setProperty("--why-sticky-top", `${whyStickyTop}px`);
      }

      if (hcSection) {
        const cr = hcSection.getBoundingClientRect();
        hcTop = cr.top + y;
        hcH = cr.height;
      }

      if (stepsSection && stepsGrid) {
        const sr = stepsSection.getBoundingClientRect();
        const gr = stepsGrid.getBoundingClientRect();
        stepsTop = sr.top + y;
        stepsH = sr.height;
        stepsGridTop = gr.top + y;
        stepsGridH = gr.height;
        const gridCx = stepsGrid.offsetWidth * 0.5;
        const gridCy = stepsGrid.offsetHeight * 0.5 + (isDesktopSteps ? 16 : 0);
        stepOffsets = stepCircles.map(circle => {
          const c = layoutCenterIn(circle, stepsGrid);
          return { dx: gridCx - c.x, dy: gridCy - c.y };
        });
        stepBigScale = isPhone ? 1.24 : 1.28;
      }

      // (no Why OPRL image drift: that section stays still)
      const specs: Array<[HTMLElement | null, SectionKind]> = [
        [main.querySelector<HTMLElement>(".review-open .rating-big"), "rating"],
        [main.querySelector<HTMLElement>(".cta-band .cta-content"), "cta"],
      ];

      const next: CachedEntry[] = [];
      for (const [el, kind] of specs) {
        if (!el) continue;
        const rect = el.getBoundingClientRect();
        next.push({
          el,
          top: rect.top + y,
          height: rect.height,
          kind,
          lastA: 99,
          lastB: 99,
        });
      }
      entries = next;
      document.documentElement.classList.toggle("has-scroll-steps", Boolean(stepsSection));

      lastWhyP = -1;
      lastHcP = -1;
      lastSplitP = -1;
      lastCopyOp = -1;
      lastStepP = -1;
    };

    // Why OPRL stays perfectly still while it is pinned and covered: no move,
    // no scale, no fade. Only a soft shade deepens as the Categories sheet covers it.
    const applyWhyCover = (p: number) => {
      if (!whyDim || Math.abs(p - lastWhyP) <= 0.002) return;
      lastWhyP = p;
      whyDim.style.willChange = p > 0 && p < 1 ? "opacity" : "";
      whyDim.style.opacity = p <= 0.001 ? "" : String(r3(0.42 * p));
    };

    const applyCategories = (p: number) => {
      if (!hcHead || !hcBody || Math.abs(p - lastHcP) <= 0.003) return;
      lastHcP = p;
      const active = p > 0 && p < 1;
      const e = 1 - Math.pow(1 - p, 2.2);

      hcHead.style.willChange = active ? "transform" : "";
      hcBody.style.willChange = active ? "transform" : "";

      if (p >= 0.999) {
        hcHead.style.transform = "";
        hcBody.style.transform = "";
      } else {
        const headDy = r1((1 - e) * (isPhone ? 10 : 18));
        const bodyDy = r1((1 - e) * (isPhone ? 30 : 54));
        hcHead.style.transform = `translate3d(0, ${headDy}px, 0)`;
        hcBody.style.transform = `translate3d(0, ${bodyDy}px, 0)`;
      }
    };

    const applySteps = (splitP: number, lineP: number) => {
      if (stepsSection && Math.abs(splitP - lastSplitP) > 0.002) {
        lastSplitP = splitP;
        // Hold circles unified in [0..0.12], then ease cleanly out along grid diagonals
        const u = clamp((splitP - 0.12) / 0.88, 0, 1);
        const t = u < 0.5 ? 2 * u * u : 1 - Math.pow(-2 * u + 2, 2) / 2;
        const active = u > 0 && splitP < 1;
        const settled = splitP >= 0.99;

        document.documentElement.classList.toggle("has-steps-settled", settled);

        const copyOp = r3(clamp((u - 0.18) / 0.42, 0, 1));
        if (Math.abs(copyOp - lastCopyOp) > 0.015 || copyOp === 0 || copyOp === 1) {
          lastCopyOp = copyOp;
          const val = copyOp >= 0.999 ? "" : String(copyOp);
          for (const els of stepCopyGroups) {
            for (const el of els) el.style.opacity = val;
          }
        }

        for (let k = 0; k < stepCircles.length; k++) {
          const circle = stepCircles[k];
          if (splitP >= 0.999) {
            circle.style.willChange = "";
            circle.style.transform = "";
          } else {
            const off = stepOffsets[k] || { dx: 0, dy: 0 };
            const tx = r1(off.dx * (1 - t));
            const ty = r1(off.dy * (1 - t));
            const sc = r3(stepBigScale + (1 - stepBigScale) * t);
            circle.style.willChange = active ? "transform" : "";
            circle.style.transform = `translate3d(${tx}px, ${ty}px, 0) scale(${sc})`;
          }
        }
      }

      if (Math.abs(lineP - lastStepP) > 0.003) {
        lastStepP = lineP;
        if (isDesktopSteps && stepsLine) {
          stepsLine.style.transform = `scaleX(${lineP})`;
          const thresholds = [0.04, 0.34, 0.67, 0.96];
          stepNodes.forEach((node, idx) => {
            node.classList.toggle("is-step-reached", lineP >= thresholds[idx]);
          });
        }
      }
    };

    const updateFrame = () => {
      raf = 0;
      const y = window.scrollY;
      const viewCenter = y + viewH * 0.5;
      const viewBottom = y + viewH;

      // Global page scroll progress hairline
      const pageProg = r3(clamp(y / docMaxY, 0, 1));
      if (progressBar && Math.abs(pageProg - lastPageProg) > 0.002) {
        lastPageProg = pageProg;
        progressBar.style.transform = `scaleX(${pageProg})`;
      }

      // Hero: no scroll motion. It stays exactly as laid out and scrolls away
      // with the page as one piece (no text lift/fade, no image drift).

      // Why OPRL sticky pin + Browse by category sheet slide-over.
      // coverP is 0 until the sheet's top edge actually reaches the pinned card's
      // bottom edge, so nothing moves before Why OPRL is pinned.
      let coverP = -1;
      if (homePin && hcSection) {
        const pinBottom = whyStickyTop + whyH;
        const hcViewTop = hcTop - y;
        if (hcViewTop >= pinBottom) {
          coverP = 0;
        } else if (hcViewTop + hcH <= -viewH * 0.2) {
          coverP = 1;
        } else {
          const coverSpan = Math.max(240, Math.min(hcH, pinBottom - Math.max(0, whyStickyTop)));
          coverP = r3(clamp((pinBottom - hcViewTop) / coverSpan, 0, 1));
        }
        applyWhyCover(coverP);
      }

      // Browse by category inner parallax: heading and tiles settle at different
      // speeds while the sheet slides over Why OPRL (not before).
      if (hcSection) {
        if (coverP >= 0) {
          applyCategories(coverP);
        } else if (hcTop + hcH < y - viewH * 0.2) {
          applyCategories(1);
        } else if (viewBottom < hcTop - viewH * 0.2) {
          applyCategories(0);
        } else {
          applyCategories(r3(clamp((viewBottom - hcTop) / Math.max(280, viewH * 0.78), 0, 1)));
        }
      }

      // 4. Four sourcing steps split from central circle, then progress line draws
      if (stepsSection && stepsGrid) {
        if (stepsTop + stepsH < y - viewH * 0.25) {
          applySteps(1, 1);
        } else if (viewBottom < stepsTop - viewH * 0.25) {
          applySteps(0, 0);
        } else {
          const gridCenter = stepsGridTop + stepsGridH * 0.5;
          const splitP = r3(
            clamp((y + viewH * 0.88 - gridCenter) / Math.max(190, viewH * 0.42), 0, 1)
          );
          const lineP =
            splitP < 0.995
              ? 0
              : r3(clamp((y + viewH * 0.46 - gridCenter) / Math.max(150, viewH * 0.22), 0, 1));
          applySteps(splitP, lineP);
        }
      }

      // Subtle section depth / finale settles
      for (const item of entries) {
        if (item.top + item.height < y - viewH * 0.35) {
          if (item.kind === "cta" && item.lastB !== 1) {
            item.lastB = 1;
            item.el.style.transform = "";
          }
          continue;
        }
        if (item.top > viewBottom + viewH * 0.35) {
          if (item.kind === "cta" && item.lastB !== 0) {
            item.lastB = 0;
            item.el.style.transform = `scale(${isPhone ? 0.985 : 0.965})`;
          }
          continue;
        }

        const elCenter = item.top + item.height * 0.5;
        const span = Math.max(1, (viewH + item.height) * 0.5);
        const centered = r3(clamp((viewCenter - elCenter) / span, -1, 1));
        const settled = r3(clamp(1 + centered * 1.18, 0, 1));

        if (item.kind === "cta") {
          if (Math.abs(settled - item.lastB) > 0.003) {
            item.lastB = settled;
            const sc = r3((isPhone ? 0.985 : 0.965) + settled * (isPhone ? 0.015 : 0.035));
            item.el.style.willChange = settled > 0 && settled < 1 ? "transform" : "";
            item.el.style.transform = sc >= 0.999 ? "" : `scale(${sc})`;
          }
        } else if (isPhone) {
          if (item.lastA !== 0) {
            item.lastA = 0;
            item.el.style.transform = "";
          }
        } else if (item.kind === "whySlot") {
          if (Math.abs(centered - item.lastA) > 0.004) {
            item.lastA = centered;
            item.el.style.transform = `translate3d(0, ${r1(centered * -18)}px, 0)`;
          }
        } else if (item.kind === "rating") {
          if (Math.abs(centered - item.lastA) > 0.004) {
            item.lastA = centered;
            item.el.style.transform = `translate3d(0, ${r1(centered * -12)}px, 0)`;
          }
        }
      }
    };

    let raf = 0;
    let listenersAttached = false;
    const schedule = () => {
      if (!raf) raf = requestAnimationFrame(updateFrame);
    };
    const remeasure = () => {
      collect();
      schedule();
    };

    collect();
    updateFrame();

    const ro = "ResizeObserver" in window ? new ResizeObserver(remeasure) : null;
    ro?.observe(main);
    const settleTimer = window.setTimeout(remeasure, 500);
    document.fonts?.ready?.then(remeasure).catch(() => { });

    // Attach after Shell's useHeaderTint so header bounding reads happen before our writes
    const attachTimer = window.setTimeout(() => {
      listenersAttached = true;
      window.addEventListener("scroll", schedule, { passive: true });
      window.addEventListener("resize", remeasure, { passive: true });
    }, 0);

    return () => {
      if (raf) cancelAnimationFrame(raf);
      window.clearTimeout(settleTimer);
      window.clearTimeout(attachTimer);
      ro?.disconnect();
      if (listenersAttached) {
        window.removeEventListener("scroll", schedule);
        window.removeEventListener("resize", remeasure);
      }
      if (progressBar) progressBar.style.transform = "";
      if (hcSlides) {
        hcSlides.style.willChange = "";
        hcSlides.style.transform = "";
      }
      if (heroCenter) {
        heroCenter.style.willChange = "";
        heroCenter.style.transform = "";
        heroCenter.style.opacity = "";
      }
      if (homePin) homePin.style.removeProperty("--why-sticky-top");
      if (whyPanel) {
        whyPanel.style.willChange = "";
        whyPanel.style.transform = "";
        whyPanel.style.opacity = "";
      }
      if (whyDim) {
        whyDim.style.willChange = "";
        whyDim.style.opacity = "";
      }
      if (hcHead) {
        hcHead.style.willChange = "";
        hcHead.style.transform = "";
      }
      if (hcBody) {
        hcBody.style.willChange = "";
        hcBody.style.transform = "";
      }
      if (stepsLine) stepsLine.style.transform = "";
      document.documentElement.classList.remove("has-scroll-steps", "has-steps-settled");
      stepNodes.forEach(node => node.classList.remove("is-step-reached"));
      stepCircles.forEach(circle => {
        circle.style.willChange = "";
        circle.style.transform = "";
      });
      for (const els of stepCopyGroups) {
        for (const el of els) el.style.opacity = "";
      }
      for (const item of entries) {
        item.el.style.willChange = "";
        item.el.style.transform = "";
        item.el.style.opacity = "";
      }
    };
  }, []);
}
