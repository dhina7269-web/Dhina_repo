import { scrollPos } from "./scrollPos";
import { useEffect } from "react";
import { MOTION } from "./tokens";
import { prefersReducedMotion } from "./usePrefersReducedMotion";

/**
 * Scroll-triggered reveal observer (Effect 1).
 * Observes major sections, their heading blocks, and staggered child cards.
 * - Never hides `.home-hero`, `.why-section` (Why OPRL has no entrance) or content
 *   already inside/above the initial viewport.
 * - Uses threshold 0.15 + rootMargin "0px 0px -8% 0px", adding `.is-in` once and unobsering.
 * - Caps per-group sibling stagger (`--i`) at 6 items (indices 0..5).
 * - Adds a self-removing passive scroll sweep so fast scrollbar jumps never leave skipped
 *   or scrolled-past cards hidden at opacity 0.
 */

const SECTION_HEAD_SELECTOR = [
  ":is(main > section, .why-cat-stack > section, .steps-pin-stage > section, .steps-pin-frame > section):not(.home-hero):not(.home-categories-section) .section-head",
  ":is(main > section, .why-cat-stack > section, .steps-pin-stage > section, .steps-pin-frame > section):not(.home-hero):not(.why-section) .panel-head",
  ":is(main > section, .why-cat-stack > section, .steps-pin-stage > section, .steps-pin-frame > section):not(.home-hero) .callout-head",
  ".about-lead-head",
  ".about-grid-head",
  ".gst-copy",
  ".section-soft > .wrap > .eyebrow",
  ".section-soft > .wrap > h2",
  ".why-panel > .welcome-copy",
  ".welcome-panel .welcome-copy",
  ".cta-band .cta-content",
  ".live-video",
].join(",");

// The long lists (products, photos, reviews, site map) are left out on purpose:
// on a fast scroll their cards were on screen before the entrance could start,
// so visitors saw empty space.
const STAGGER_GROUPS: Array<{ container: string; child: string; rowTrigger?: boolean }> = [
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

    const pending = new Set<HTMLElement>();
    const stripContainers = new Map<HTMLElement, HTMLElement[]>();
    const settleQueue = new Set<HTMLElement>();
    let settleTimer = 0;
    let settleUntil = 0;

    const viewH = window.innerHeight;
    const isPhone = window.matchMedia("(max-width: 640px)").matches;
    const staggerMs = isPhone ? MOTION.staggerPhone : MOTION.stagger;

    const flushSettled = () => {
      settleTimer = 0;
      settleUntil = 0;
      if (!settleQueue.size) return;
      settleQueue.forEach(el => {
        el.classList.remove("is-animating");
        el.classList.add("is-settled");
      });
      settleQueue.clear();
    };

    const scheduleSettle = (el: HTMLElement, totalMs: number) => {
      settleQueue.add(el);
      // Coalesce will-change cleanup into a single DOM pass after all active
      // animations settle instead of firing dozens of mid-scroll recalcs.
      const targetAt = performance.now() + totalMs;
      if (targetAt > settleUntil || !settleTimer) {
        settleUntil = targetAt;
        if (settleTimer) window.clearTimeout(settleTimer);
        settleTimer = window.setTimeout(flushSettled, totalMs);
      }
    };

    const markInstant = (el: HTMLElement) => {
      el.classList.remove("is-animating");
      el.classList.add("is-in", "is-settled");
      el.querySelectorAll<HTMLElement>(".scroll-words").forEach(w => w.classList.add("reveal", "in"));
    };

    const markReady = (el: HTMLElement, totalMs: number) => {
      el.classList.add("is-in", "is-animating");
      el.querySelectorAll<HTMLElement>(".scroll-words").forEach(w => {
        w.classList.add("reveal", "in");
      });
      scheduleSettle(el, totalMs);
    };

    const isAlreadyVisibleOrAbove = (el: HTMLElement) => {
      const r = el.getBoundingClientRect();
      return r.top < viewH * 0.92;
    };

    // 1. Standalone section heads and single blocks
    const blocks = Array.from(
      new Set<HTMLElement>([
        ...document.querySelectorAll<HTMLElement>(SECTION_HEAD_SELECTOR),
        ...document.querySelectorAll<HTMLElement>(SINGLE_BLOCKS),
      ])
    );
    const blockVisible = blocks.map(el => Boolean(el.closest(".home-hero") || isAlreadyVisibleOrAbove(el)));

    const rowEntries: Array<{ parent: HTMLElement; items: HTMLElement[]; visible: boolean }> = [];
    const itemEntries: Array<{ item: HTMLElement; idx: number; visible: boolean }> = [];
    STAGGER_GROUPS.forEach(({ container, child, rowTrigger }) => {
      document.querySelectorAll<HTMLElement>(container).forEach(parent => {
        const items = Array.from(parent.querySelectorAll<HTMLElement>(child));
        if (!items.length) return;
        if (rowTrigger) {
          rowEntries.push({
            parent,
            items,
            visible: Boolean(parent.closest(".home-hero") || isAlreadyVisibleOrAbove(parent)),
          });
        } else {
          items.forEach((item, idx) => {
            itemEntries.push({
              item,
              idx,
              visible: Boolean(item.closest(".home-hero") || isAlreadyVisibleOrAbove(item)),
            });
          });
        }
      });
    });

    const looseWords = Array.from(document.querySelectorAll<HTMLElement>(".scroll-words"))
      .filter(w => !w.closest(".m-reveal") && !w.closest(".home-categories-section, .why-section"))
      .map(w => ({ w, visible: isAlreadyVisibleOrAbove(w) }));

    // Write phase after all geometry measurements (avoids mount layout thrashing)
    blocks.forEach((el, idx) => {
      if (blockVisible[idx]) {
        markInstant(el);
        return;
      }
      el.classList.add("m-reveal");
      el.style.setProperty("--i", "0");
      pending.add(el);
    });

    rowEntries.forEach(({ parent, items, visible }) => {
      if (visible) {
        items.forEach(markInstant);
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
      pending.add(parent);
    });

    itemEntries.forEach(({ item, idx, visible }) => {
      if (visible) {
        markInstant(item);
        return;
      }
      const capped = Math.min(idx, 5);
      item.classList.add("m-stagger");
      item.style.setProperty("--i", String(capped));
      pending.add(item);
    });

    looseWords.forEach(({ w, visible }) => {
      if (visible) w.classList.add("reveal", "in");
      else {
        w.classList.add("reveal");
        pending.add(w);
      }
    });

    const revealTarget = (el: HTMLElement, instant: boolean) => {
      if (!pending.has(el)) return;
      pending.delete(el);
      io.unobserve(el);

      const rowChildren = stripContainers.get(el);
      if (rowChildren) {
        rowChildren.forEach((item, pos) => {
          // Cards beyond the initial visible strip viewport (index >= 6) are off-screen horizontally;
          // settle them immediately instead of promoting 15+ invisible cards to GPU layers.
          if (instant || pos >= 6) {
            markInstant(item);
          } else {
            const idx = Number(item.style.getPropertyValue("--i") || "0");
            markReady(item, MOTION.durSlow + idx * staggerMs + 40);
          }
        });
        return;
      }

      if (el.classList.contains("scroll-words")) el.classList.add("in");
      if (instant) {
        markInstant(el);
      } else {
        const i = Number(el.style.getPropertyValue("--i") || "0");
        markReady(el, MOTION.durSlow + i * staggerMs + 40);
      }
    };

    const io = new IntersectionObserver(
      entries => {
        for (const entry of entries) {
          if (!entry.isIntersecting) continue;
          revealTarget(entry.target as HTMLElement, false);
        }
        if (pending.size === 0) window.removeEventListener("scroll", onScroll);
      },
      { threshold: 0.15, rootMargin: "0px 0px -8% 0px" }
    );

    pending.forEach(el => io.observe(el));

    // Fast scrolling: an entrance would start only after the block is already
    // on screen, leaving empty space. Blocks up to two and a half screens away
    // are then shown at once, before they arrive.
    const near = new Set<HTMLElement>();
    const nearIo = new IntersectionObserver(
      entries => {
        for (const e of entries) {
          const el = e.target as HTMLElement;
          if (!pending.has(el)) nearIo.unobserve(el);
          else if (e.isIntersecting) near.add(el);
          else near.delete(el);
        }
        if (fast) showNear();
      },
      { rootMargin: "250% 0px" }
    );
    pending.forEach(el => nearIo.observe(el));
    const showNear = () => {
      near.forEach(el => revealTarget(el, true));
      near.clear();
    };
    let fast = false;
    let lastY = window.scrollY;
    let lastT = performance.now();
    const onFast = () => {
      const now = performance.now();
      const dt = now - lastT;
      if (dt < 12) return;
      const y = scrollPos();
      // px per ms; a pause since the last event counts as slow.
      fast = dt < 400 && Math.abs(y - lastY) / dt > 2.2;
      lastY = y;
      lastT = now;
      if (fast) showNear();
    };

    let sweepTimer = 0;
    const sweep = () => {
      sweepTimer = 0;
      const thresholdY = window.innerHeight * 0.92;
      const hits: Array<[HTMLElement, boolean]> = [];
      for (const el of pending) {
        const r = el.getBoundingClientRect();
        if (r.bottom <= 0) {
          hits.push([el, true]);
        } else if (r.top < thresholdY) {
          hits.push([el, false]);
        }
      }
      for (const [el, instant] of hits) {
        revealTarget(el, instant);
      }
      if (pending.size === 0) window.removeEventListener("scroll", onScroll);
    };

    // Run fallback sweep only once scrolling pauses (140ms) so fast scrollbar
    // jumps catch skipped sections without forcing getBoundingClientRect reads on every scroll frame.
    const onScroll = () => {
      if (pending.size === 0) return;
      if (sweepTimer) window.clearTimeout(sweepTimer);
      sweepTimer = window.setTimeout(sweep, 140);
    };

    if (pending.size > 0) {
      window.addEventListener("scroll", onScroll, { passive: true });
      window.addEventListener("scroll", onFast, { passive: true });
    }

    return () => {
      io.disconnect();
      nearIo.disconnect();
      window.removeEventListener("scroll", onScroll);
      window.removeEventListener("scroll", onFast);
      if (sweepTimer) window.clearTimeout(sweepTimer);
      if (settleTimer) window.clearTimeout(settleTimer);
      settleQueue.clear();
      stripContainers.forEach(items => {
        items.forEach(item => {
          item.classList.remove("m-stagger", "is-in", "is-animating", "is-settled");
          item.style.removeProperty("--i");
        });
      });
      pending.forEach(el => {
        el.classList.remove("m-reveal", "m-stagger", "is-in", "is-animating", "is-settled");
        el.style.removeProperty("--i");
      });
    };
  }, [pageKey]);
}
