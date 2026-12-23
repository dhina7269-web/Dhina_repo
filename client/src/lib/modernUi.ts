// Small UI behaviours for the modern layer: scroll-reveal, header shrink, back-to-top visibility.
import { useEffect, useState } from "react";

const REVEAL_SELECTOR = [
  ".section-head", ".fact", ".category-tile", ".showcase-grid figure", ".video-card", ".why-grid > div",
  ".why-list > div", ".step", ".review-callout", ".cta-content", ".product-card", ".category-links a",
  ".page-intro", ".detail-main", ".related", ".about-lead > *", ".profile-grid > div", ".gst-certificate",
  ".about-grid > *", ".photo-grid img", ".rating-overview", ".review-row", ".contact-info", ".contact-form-panel",
  ".job-card", ".job-form-panel", ".legal-copy", ".sitemap a", ".scroll-words",
].join(",");

const reducedMotion = () => typeof window !== "undefined" && window.matchMedia("(prefers-reduced-motion: reduce)").matches;

/** Fade/slide elements in as they enter the viewport. Runs once per page view. */
export function useReveal(pageKey: string) {
  useEffect(() => {
    if (reducedMotion() || !("IntersectionObserver" in window)) return;
    const els = Array.from(document.querySelectorAll<HTMLElement>(REVEAL_SELECTOR));
    const observer = new IntersectionObserver(entries => {
      for (const entry of entries) {
        if (entry.isIntersecting) { entry.target.classList.add("in"); observer.unobserve(entry.target); }
      }
    }, { rootMargin: "0px 0px 12% 0px", threshold: 0 });
    const viewH = window.innerHeight;
    els.forEach(el => {
      const box = el.getBoundingClientRect();
      // Anything already on screen (or above it, e.g. after Back) stays visible without animating.
      if (box.top < viewH && box.bottom > 0) return;
      if (box.bottom <= 0) return;
      const siblings = el.parentElement ? Array.from(el.parentElement.children) : [];
      el.style.setProperty("--reveal-delay", `${Math.min(siblings.indexOf(el) % 4, 3) * 0.07}s`);
      el.classList.add("reveal");
      observer.observe(el);
    });
    return () => {
      observer.disconnect();
      els.forEach(el => { el.classList.remove("reveal", "in"); el.style.removeProperty("--reveal-delay"); });
    };
  }, [pageKey]);
}

/** True once the page has scrolled past `offset` pixels. */
export function useScrolledPast(offset: number) {
  const [past, setPast] = useState(false);
  useEffect(() => {
    const onScroll = () => setPast(window.scrollY > offset);
    onScroll();
    window.addEventListener("scroll", onScroll, { passive: true });
    return () => window.removeEventListener("scroll", onScroll);
  }, [offset]);
  return past;
}

/**
 * Tint the header to match the section scrolled beneath it. Sections opt in with
 * data-tint="name"; the colour comes from that element's CSS --tint value.
 */
export function useHeaderTint(pageKey: string) {
  useEffect(() => {
    const header = document.querySelector<HTMLElement>(".header");
    if (!header) return;
    const zones = Array.from(document.querySelectorAll<HTMLElement>("[data-tint]"));
    if (!zones.length) { header.style.removeProperty("--header-tint"); return; }
    let frame = 0, current = "";
    // Each zone's --tint comes from the stylesheet and does not change while
    // scrolling: read it once per zone instead of a getComputedStyle per frame.
    const tints = new Map<HTMLElement, string>();
    const tintOf = (z: HTMLElement) => {
      let t = tints.get(z);
      if (t === undefined) { t = getComputedStyle(z).getPropertyValue("--tint").trim(); tints.set(z, t); }
      return t;
    };
    const update = () => {
      frame = 0;
      const probe = header.getBoundingClientRect().bottom + 6;
      const hit = zones.find(z => { const r = z.getBoundingClientRect(); return r.top <= probe && r.bottom >= probe; });
      const tint = hit ? tintOf(hit) : "";
      if (tint === current) return;
      current = tint;
      if (tint) header.style.setProperty("--header-tint", tint); else header.style.removeProperty("--header-tint");
    };
    const onScroll = () => { if (!frame) frame = requestAnimationFrame(update); };
    update();
    window.addEventListener("scroll", onScroll, { passive: true });
    window.addEventListener("resize", onScroll);
    return () => {
      window.removeEventListener("scroll", onScroll);
      window.removeEventListener("resize", onScroll);
      if (frame) cancelAnimationFrame(frame);
      header.style.removeProperty("--header-tint");
    };
  }, [pageKey]);
}
