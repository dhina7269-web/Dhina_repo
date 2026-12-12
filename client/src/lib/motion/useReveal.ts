import { useEffect } from "react";
import { MOTION } from "./tokens";
import { prefersReducedMotion } from "./usePrefersReducedMotion";

/**
 * Scroll-triggered reveal observer (Effect 1).
 * Observes major sections, their heading blocks, and staggered child cards.
 * - Never hides `.home-hero` or content already inside/above the initial viewport.
 * - Uses threshold 0.15 + rootMargin "0px 0px -8% 0px", adding `.is-in` once and unobsering.
 * - Caps per-group sibling stagger (`--i`) at 6 items (indices 0..5).
 * - Applies `will-change` only during active entrance (`is-animating`), then sets `is-settled`
 *   so idle GPU memory stays low and subsequent `:hover` / 3D tilt transforms stay instant.
 */

const SECTION_HEAD_SELECTOR = [
  "main > section:not(.home-hero) .section-head",
  "main > section:not(.home-hero) .panel-head",
  "main > section:not(.home-hero) .callout-head",
  ".about-lead-head",
  ".about-grid-head",
  ".gst-copy",
  ".section-soft > .wrap > .eyebrow",
  ".section-soft > .wrap > h2",
  ".why-panel > .welcome-copy",
  ".welcome-panel .welcome-copy",
  ".welcome-video-section",
  ".cta-band .cta-content",
  ".live-video",
].join(",");

const STAGGER_GROUPS: Array<{ container: string; child: string; perRowCap?: boolean; rowTrigger?: boolean }> = [
  { container: ".why-panel .why-list", child: ":scope > div" },
  { container: ".category-mosaic", child: ":scope > .mosaic-tile" },
  { container: ".shelf-track", child: ":scope > .shelf-card", rowTrigger: true },
  { container: ".video-grid", child: ":scope > .video-card", rowTrigger: true },
  { container: ".review-slider .review-strip", child: ":scope > .review-card", rowTrigger: true },
  { container: ".about-cards", child: ":scope > .about-card" },
  { container: ".about-lead-body", child: ":scope > p" },
  { container: ".profile-grid", child: ":scope > div" },
  { container: ".contact-layout", child: ":scope > div" },
  { container: ".career-layout", child: ":scope > article" },
  { container: ".detail-layout", child: ":scope > div" },
  { container: ".detail-content", child: ":scope > div, :scope > aside" },
  { container: ".product-grid", child: ":scope > .product-card", perRowCap: true },
  { container: ".photo-gallery", child: ":scope > .photo-card", perRowCap: true },
  { container: ".review-list", child: ":scope > .review-row", perRowCap: true },
  { container: ".sitemap", child: ":scope > a", perRowCap: true },
  { container: ".welcome-panel .welcome-facts", child: ":scope > dl > div" },
];

const SINGLE_BLOCKS = [
  ".rating-overview",
  ".gst-card",
  ".welcome-facts",
  ".all-categories",
  ".filters",
].join(",");

export function useReveal(pageKey: string) {
  useEffect(() => {
    if (typeof window === "undefined" || prefersReducedMotion() || !("IntersectionObserver" in window)) {
      document.querySelectorAll<HTMLElement>(".m-reveal, .m-stagger").forEach(el => {
        el.classList.add("is-in", "is-settled");
        el.classList.remove("is-animating");
      });
      return;
    }

    const tracked: HTMLElement[] = [];
    const stripContainers = new Map<HTMLElement, HTMLElement[]>();
    const timers: number[] = [];

    const viewH = window.innerHeight;
    const isPhone = window.matchMedia("(max-width: 640px)").matches;
    const staggerMs = isPhone ? MOTION.staggerPhone : MOTION.stagger;

    const markReady = (el: HTMLElement, totalMs: number) => {
      el.classList.add("is-in", "is-animating");
      el.querySelectorAll<HTMLElement>(".scroll-words").forEach(w => {
        w.classList.add("reveal", "in");
      });
      const t = window.setTimeout(() => {
        el.classList.remove("is-animating");
        el.classList.add("is-settled");
      }, totalMs);
      timers.push(t);
    };

    const isAlreadyVisibleOrAbove = (el: HTMLElement) => {
      const r = el.getBoundingClientRect();
      return r.top < viewH * 0.92;
    };

    // 1. Standalone section heads and single blocks (hero is excluded; above-fold starts visible)
    const blocks = new Set<HTMLElement>([
      ...document.querySelectorAll<HTMLElement>(SECTION_HEAD_SELECTOR),
      ...document.querySelectorAll<HTMLElement>(SINGLE_BLOCKS),
    ]);

    blocks.forEach(el => {
      if (el.closest(".home-hero") || isAlreadyVisibleOrAbove(el)) {
        el.classList.add("is-in", "is-settled");
        el.querySelectorAll<HTMLElement>(".scroll-words").forEach(w => w.classList.add("reveal", "in"));
        return;
      }
      el.classList.add("m-reveal");
      el.style.setProperty("--i", "0");
      tracked.push(el);
    });

    // 2. Staggered siblings (capped at 6 items: index 0..5)
    STAGGER_GROUPS.forEach(({ container, child, perRowCap, rowTrigger }) => {
      document.querySelectorAll<HTMLElement>(container).forEach(parent => {
        const items = Array.from(parent.querySelectorAll<HTMLElement>(child));
        if (!items.length) return;

        if (rowTrigger) {
          if (parent.closest(".home-hero") || isAlreadyVisibleOrAbove(parent)) {
            items.forEach(item => item.classList.add("is-in", "is-settled"));
            return;
          }
          const stripItems: HTMLElement[] = [];
          items.forEach((item, idx) => {
            const capped = Math.min(idx, 5);
            item.classList.add("m-stagger");
            item.style.setProperty("--i", String(capped));
            stripItems.push(item);
          });
          stripContainers.set(parent, stripItems);
          tracked.push(parent);
          return;
        }

        items.forEach((item, idx) => {
          if (item.closest(".home-hero") || isAlreadyVisibleOrAbove(item)) {
            item.classList.add("is-in", "is-settled");
            return;
          }
          const capped = perRowCap ? Math.min(idx % 6, 5) : Math.min(idx, 5);
          item.classList.add("m-stagger");
          item.style.setProperty("--i", String(capped));
          tracked.push(item);
        });
      });
    });

    document.querySelectorAll<HTMLElement>(".scroll-words").forEach(w => {
      if (!w.closest(".m-reveal")) {
        if (isAlreadyVisibleOrAbove(w)) w.classList.add("reveal", "in");
        else {
          w.classList.add("reveal");
          tracked.push(w);
        }
      }
    });

    const io = new IntersectionObserver(
      entries => {
        for (const entry of entries) {
          if (!entry.isIntersecting) continue;
          const el = entry.target as HTMLElement;

          const rowChildren = stripContainers.get(el);
          if (rowChildren) {
            rowChildren.forEach(item => {
              const idx = Number(item.style.getPropertyValue("--i") || "0");
              markReady(item, MOTION.durSlow + idx * staggerMs + 40);
            });
            io.unobserve(el);
            continue;
          }

          if (el.classList.contains("scroll-words")) {
            el.classList.add("in");
          }
          const i = Number(el.style.getPropertyValue("--i") || "0");
          markReady(el, MOTION.durSlow + i * staggerMs + 40);
          io.unobserve(el);
        }
      },
      { threshold: 0.15, rootMargin: "0px 0px -8% 0px" }
    );

    tracked.forEach(el => io.observe(el));

    return () => {
      io.disconnect();
      timers.forEach(t => window.clearTimeout(t));
      stripContainers.forEach(items => {
        items.forEach(item => {
          item.classList.remove("m-stagger", "is-in", "is-animating", "is-settled");
          item.style.removeProperty("--i");
        });
      });
      tracked.forEach(el => {
        el.classList.remove("m-reveal", "m-stagger", "is-in", "is-animating", "is-settled");
        el.style.removeProperty("--i");
      });
    };
  }, [pageKey]);
}
