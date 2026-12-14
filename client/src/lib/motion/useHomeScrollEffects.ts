import { useEffect } from "react";
import { prefersReducedMotion } from "./usePrefersReducedMotion";

type SectionKind = "whySlot" | "welcome" | "steps" | "rating" | "cta";

type CachedEntry = {
  el: HTMLElement;
  top: number;
  height: number;
  kind: SectionKind;
  lastA: number;
  lastB: number;
};

const clamp = (v: number, min: number, max: number) =>
  v < min ? min : v > max ? max : v;
const r3 = (v: number) => Math.round(v * 1000) / 1000;
const r1 = (v: number) => Math.round(v * 10) / 10;

/**
 * High-FPS continuous scroll-linked motion driver for Home (`/`) only:
 * 1. Top reading/scroll progress hairline (`scaleX` `0 -> 1`).
 * 2. Hero multi-plane exit parallax (`.hc-slides` drift + `.hero-center` fade/lift).
 * 3. Why OPRL showcase counter-parallax (`.home-image-slot`).
 * 4. Welcome video viewport focus expand (`scale(0.92 -> 1)` + opacity settle).
 * 5. 4-Step timeline continuous scroll-scrubbed line + sequential circle pops (desktop > 1080px).
 * 6. Reviews `4.9` score asymmetric drift & CTA finale scale settle.
 *
 * Uses cached geometry + direct GPU `transform`/`opacity` writes on <= 2 visible
 * containers per scroll frame so 4x CPU scroll stays > 50 fps with CLS = 0.
 */
export function useHomeScrollEffects() {
  useEffect(() => {
    if (typeof window === "undefined" || prefersReducedMotion()) return;

    const main = document.querySelector<HTMLElement>("main");
    if (!main) return;

    const progressBar = document.querySelector<HTMLElement>(".m-scroll-progress");
    const hcSlides = main.querySelector<HTMLElement>(".home-hero .hc-slides");
    const heroCenter = main.querySelector<HTMLElement>(".home-hero .hero-center");
    const stepsSection = main.querySelector<HTMLElement>(".steps-section");
    const stepsLine = main.querySelector<HTMLElement>(".steps-line");
    const stepNodes = Array.from(main.querySelectorAll<HTMLElement>(".steps-section .step"));

    let entries: CachedEntry[] = [];
    let viewH = window.innerHeight || 900;
    let docMaxY = 1;
    let heroH = 700;
    let isPhone = window.matchMedia("(max-width: 640px)").matches;
    let isDesktopSteps = window.matchMedia("(min-width: 1081px)").matches;
    let lastPageProg = -1;
    let lastHeroP = -1;
    let lastStepP = -1;

    const collect = () => {
      const y = window.scrollY;
      viewH = window.innerHeight || 900;
      docMaxY = Math.max(1, document.documentElement.scrollHeight - viewH);
      isPhone = window.matchMedia("(max-width: 640px)").matches;
      isDesktopSteps = window.matchMedia("(min-width: 1081px)").matches;

      const heroEl = main.querySelector<HTMLElement>(".home-hero");
      if (heroEl) heroH = Math.max(320, heroEl.getBoundingClientRect().height);

      const specs: Array<[HTMLElement | null, SectionKind]> = [
        [main.querySelector<HTMLElement>(".why-panel .home-image-slot"), "whySlot"],
        [main.querySelector<HTMLElement>(".welcome-video"), "welcome"],
        [stepsSection, "steps"],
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
      document.documentElement.classList.toggle("has-scroll-steps", isDesktopSteps && Boolean(stepsSection));
    };

    const updateFrame = () => {
      raf = 0;
      const y = window.scrollY;

      // 1. Page scroll progress hairline
      const pageProg = r3(clamp(y / docMaxY, 0, 1));
      if (progressBar && Math.abs(pageProg - lastPageProg) > 0.002) {
        lastPageProg = pageProg;
        progressBar.style.transform = `scaleX(${pageProg})`;
      }

      // 2. Hero exit parallax (`0` at top -> `1` once hero leaves viewport)
      const heroP = r3(clamp(y / heroH, 0, 1));
      if (Math.abs(heroP - lastHeroP) > 0.002) {
        lastHeroP = heroP;
        const heroActive = heroP > 0 && heroP < 1;
        if (hcSlides) {
          hcSlides.style.willChange = !isPhone && heroActive ? "transform" : "";
          hcSlides.style.transform =
            !isPhone && heroP > 0 ? `translate3d(0, ${r1(heroP * 32)}px, 0)` : "";
        }
        if (heroCenter) {
          if (heroP > 0) {
            const lift = r1(heroP * (isPhone ? -14 : -20));
            const op = heroP > 0.12 ? r3(1 - ((heroP - 0.12) / 0.88) * (isPhone ? 0.38 : 0.72)) : 1;
            heroCenter.style.willChange = heroActive ? "transform, opacity" : "";
            heroCenter.style.transform = `translate3d(0, ${lift}px, 0)`;
            heroCenter.style.opacity = op < 0.999 ? String(op) : "";
          } else {
            heroCenter.style.willChange = "";
            heroCenter.style.transform = "";
            heroCenter.style.opacity = "";
          }
        }
      }

      // 3. Section-level transforms (cached arithmetic only)
      const viewCenter = y + viewH * 0.5;
      const viewBottom = y + viewH;

      for (const item of entries) {
        if (item.kind === "steps") {
          if (isDesktopSteps && stepsSection && stepsLine) {
            const raw = (y + viewH * 0.76 - item.top) / Math.max(220, viewH * 0.44);
            const spStep = r3(clamp(raw, 0, 1));
            if (Math.abs(spStep - lastStepP) > 0.003) {
              lastStepP = spStep;
              stepsLine.style.transform = `scaleX(${spStep})`;
              const thresholds = [0.04, 0.34, 0.67, 0.96];
              stepNodes.forEach((node, idx) => {
                node.classList.toggle("is-step-reached", spStep >= thresholds[idx]);
              });
            }
          }
          continue;
        }

        // Clamp settled elements once scrolled past above viewport
        if (item.top + item.height < y - viewH * 0.35) {
          if ((item.kind === "welcome" || item.kind === "cta") && item.lastB !== 1) {
            item.lastB = 1;
            item.el.style.transform = "";
            if (item.kind === "welcome") item.el.style.opacity = "1";
          }
          continue;
        }

        // Skip distant below-viewport elements
        if (item.top > viewBottom + viewH * 0.35) {
          if ((item.kind === "welcome" || item.kind === "cta") && item.lastB !== 0) {
            item.lastB = 0;
            const s0 = item.kind === "welcome" ? (isPhone ? 0.96 : 0.92) : isPhone ? 0.985 : 0.965;
            item.el.style.transform = `scale(${s0})`;
            if (item.kind === "welcome") item.el.style.opacity = isPhone ? "0.88" : "0.78";
          }
          continue;
        }

        const elCenter = item.top + item.height * 0.5;
        const span = Math.max(1, (viewH + item.height) * 0.5);
        const centered = r3(clamp((viewCenter - elCenter) / span, -1, 1));
        const settled = r3(clamp(1 + centered * 1.18, 0, 1));

        if (item.kind === "welcome") {
          if (Math.abs(settled - item.lastB) > 0.003) {
            item.lastB = settled;
            const sc = r3((isPhone ? 0.96 : 0.92) + settled * (isPhone ? 0.04 : 0.08));
            const op = r3((isPhone ? 0.88 : 0.78) + settled * (isPhone ? 0.12 : 0.22));
            const moving = settled > 0 && settled < 1;
            item.el.style.willChange = moving ? "transform, opacity" : "";
            item.el.style.transform = sc >= 0.999 ? "" : `scale(${sc})`;
            item.el.style.opacity = op >= 0.999 ? "1" : String(op);
          }
        } else if (item.kind === "cta") {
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
    document.fonts?.ready?.then(remeasure).catch(() => {});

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
      if (stepsLine) stepsLine.style.transform = "";
      document.documentElement.classList.remove("has-scroll-steps");
      stepNodes.forEach(node => node.classList.remove("is-step-reached"));
      for (const item of entries) {
        item.el.style.willChange = "";
        item.el.style.transform = "";
        item.el.style.opacity = "";
      }
    };
  }, []);
}
