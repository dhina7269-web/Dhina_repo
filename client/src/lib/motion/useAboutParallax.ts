import { useEffect } from "react";
import { prefersReducedMotion } from "./usePrefersReducedMotion";
import { checkFinished, resetFinished } from "./pageFinish";

type ParallaxItem = {
  el: HTMLElement;
  top: number;
  height: number;
  amp: number;
  phoneAmp: number;
  lastDy: number;
};

/** Furthest parallax progress each element has reached (see below). */
type Reached = Map<HTMLElement, number>;

const clamp = (v: number, min: number, max: number) =>
  v < min ? min : v > max ? max : v;
const r1 = (v: number) => Math.round(v * 10) / 10;
const r3 = (v: number) => Math.round(v * 1000) / 1000;

const PARALLAX_SPECS: Array<{ selector: string; amp: number; phoneAmp: number }> = [
  { selector: ".about-story .about-head", amp: -16, phoneAmp: -8 },
  { selector: ".about-story-copy", amp: -20, phoneAmp: -10 },
  { selector: ".about-pills img:nth-child(1)", amp: 18, phoneAmp: 6 },
  { selector: ".about-pills img:nth-child(2)", amp: -22, phoneAmp: -10 },
  { selector: ".about-pills img:nth-child(3)", amp: 14, phoneAmp: 6 },
  { selector: ".about-values .about-head", amp: -16, phoneAmp: -8 },
  { selector: ".about-values-band", amp: 16, phoneAmp: 0 },
  { selector: ".about-team .about-head", amp: -18, phoneAmp: -8 },
  { selector: ".about-infra .about-card:nth-child(1)", amp: -12, phoneAmp: 0 },
  { selector: ".about-infra .about-card:nth-child(2)", amp: 12, phoneAmp: 0 },
  { selector: ".about-welcome .welcome-copy > h2", amp: -16, phoneAmp: -8 },
  { selector: ".about-welcome .welcome-copy > p:first-of-type", amp: -10, phoneAmp: -5 },
  { selector: ".about-profile .about-head", amp: -16, phoneAmp: -8 },
  { selector: ".cta-band .cta-content > div", amp: -18, phoneAmp: -8 },
];

/**
 * Scroll-driven text & visual parallax across About (`/about`):
 * - Hero intro copy lifts across stepped depth layers over the banner photo.
 * - Section headings, story copy, laboratory pill gallery, and CTA headlines
 *   glide at stepped GPU `translate3d` speeds relative to surrounding surfaces.
 * - Live until the very bottom of the page has been reached; from then on each
 *   element keeps its final place and the hero copy its normal look.
 */
export function useAboutParallax() {
  useEffect(() => {
    if (typeof window === "undefined" || prefersReducedMotion()) return;

    const main = document.querySelector<HTMLElement>("main");
    if (!main) return;

    const intro = main.querySelector<HTMLElement>(":scope > .page-intro");
    const introEyebrow = intro?.querySelector<HTMLElement>(":scope > .eyebrow") ?? null;
    const introTitle = intro?.querySelector<HTMLElement>(":scope > h1") ?? null;
    const introBody = intro?.querySelector<HTMLElement>(":scope > p") ?? null;
    const introLayers: Array<{ el: HTMLElement | null; speed: number; phoneSpeed: number }> = [
      { el: introEyebrow, speed: -14, phoneSpeed: -8 },
      { el: introTitle, speed: -28, phoneSpeed: -14 },
      { el: introBody, speed: -20, phoneSpeed: -10 },
    ];

    let viewH = window.innerHeight || 900;
    let isPhone = window.matchMedia("(max-width: 640px)").matches;
    let heroH = 520;
    let lastHeroP = -1;
    let items: ParallaxItem[] = [];
    let heroDone = false;
    const reached: Reached = new Map();

    const collect = () => {
      const y = window.scrollY;
      viewH = window.innerHeight || 900;
      isPhone = window.matchMedia("(max-width: 640px)").matches;
      if (intro) {
        heroH = Math.max(280, intro.getBoundingClientRect().height);
      }

      const next: ParallaxItem[] = [];
      for (const spec of PARALLAX_SPECS) {
        const el = main.querySelector<HTMLElement>(spec.selector);
        if (!el) continue;
        const rect = el.getBoundingClientRect();
        next.push({
          el,
          top: rect.top + y,
          height: rect.height,
          amp: spec.amp,
          phoneAmp: spec.phoneAmp,
          lastDy: 999,
        });
      }
      items = next;
      lastHeroP = -1;
    };

    let raf = 0;
    const updateFrame = () => {
      raf = 0;
      const y = window.scrollY;
      const finished = checkFinished();
      const viewCenter = y + viewH * 0.5;
      const viewBottom = y + viewH;

      // 1. Hero banner text parallax
      if (finished && y > heroH) heroDone = true;
      const heroP = heroDone ? 0 : r3(clamp(y / heroH, 0, 1));
      if (Math.abs(heroP - lastHeroP) > 0.002) {
        lastHeroP = heroP;
        const active = heroP > 0 && heroP < 1;
        const op = heroP > 0.14 ? r3(1 - ((heroP - 0.14) / 0.86) * (isPhone ? 0.30 : 0.45)) : 1;
        for (const layer of introLayers) {
          if (!layer.el) continue;
          const lift = r1(heroP * (isPhone ? layer.phoneSpeed : layer.speed));
          if (heroP > 0) {
            layer.el.style.willChange = active ? "transform, opacity" : "";
            layer.el.style.transform = `translate3d(0, ${lift}px, 0)`;
            layer.el.style.opacity = op < 0.999 ? String(op) : "";
          } else {
            layer.el.style.willChange = "";
            layer.el.style.transform = "";
            layer.el.style.opacity = "";
          }
        }
      }

      // 2. Viewport-centered scroll parallax across About sections
      for (const item of items) {
        const amp = isPhone ? item.phoneAmp : item.amp;
        if (amp === 0) {
          if (item.lastDy !== 0) {
            item.lastDy = 0;
            item.el.style.willChange = "";
            item.el.style.transform = "";
          }
          continue;
        }
        if (item.top > viewBottom + viewH * 0.25) continue;
        const elCenter = item.top + item.height * 0.5;
        const span = Math.max(1, (viewH + item.height) * 0.5);
        const centered = Math.max(
          finished ? reached.get(item.el) ?? -1 : -1,
          clamp((viewCenter - elCenter) / span, -1, 1)
        );
        reached.set(item.el, centered);
        const dy = r1(centered * amp);
        if (Math.abs(dy - item.lastDy) < 0.2) continue;
        item.lastDy = dy;
        item.el.style.willChange = Math.abs(centered) < 0.98 ? "transform" : "";
        item.el.style.transform = dy === 0 ? "" : `translate3d(0, ${dy}px, 0)`;
      }
    };

    const schedule = () => {
      if (!raf) raf = requestAnimationFrame(updateFrame);
    };
    const remeasure = () => {
      collect();
      updateFrame();
    };

    collect();
    updateFrame();

    const ro = "ResizeObserver" in window ? new ResizeObserver(remeasure) : null;
    ro?.observe(main);
    window.addEventListener("scroll", schedule, { passive: true });
    window.addEventListener("resize", remeasure, { passive: true });
    document.fonts?.ready?.then(remeasure).catch(() => {});

    return () => {
      resetFinished();
      if (raf) cancelAnimationFrame(raf);
      ro?.disconnect();
      window.removeEventListener("scroll", schedule);
      window.removeEventListener("resize", remeasure);
      for (const layer of introLayers) {
        if (!layer.el) continue;
        layer.el.style.willChange = "";
        layer.el.style.transform = "";
        layer.el.style.opacity = "";
      }
      for (const item of items) {
        item.el.style.willChange = "";
        item.el.style.transform = "";
      }
    };
  }, []);
}
