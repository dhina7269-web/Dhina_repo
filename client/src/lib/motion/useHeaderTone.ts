import { useLayoutEffect } from "react";

/** Parts of the site that are dark, or light, behind the header. */
const DARK = [
  ".home-hero",
  '.page-intro[data-tone="dark"] > .page-banner',
  ".page-intro.has-video-banner > .page-banner",
  ".brand-story-section",
  ".steps-pin-stage",
  ".review-phone",
  ".cta-band",
  ".contact-info",
  ".contact-map-panel",
  ".contact-support-band",
  ".about-card",
  ".footer",
];
const LIGHT = [".home-categories-section", ".watch-band"];

/**
 * Sets data-over="dark" or "light" on the header, for the part of the page
 * behind it. The colours (Header.css) keep the logo, links and icons readable.
 */
export function useHeaderTone(pageKey: string) {
  useLayoutEffect(() => {
    const header = document.querySelector<HTMLElement>(".header");
    if (!header) return;
    const zones = Array.from(document.querySelectorAll<HTMLElement>([...DARK, ...LIGHT].join(",")));
    const hero = document.querySelector<HTMLElement>(".home-hero");
    // Home sits on dark blue, every other page on a light background.
    const base = hero ? "dark" : "light";
    const isLight = LIGHT.join(",");
    // Zones now behind the header, and how wide each one was on arriving.
    const behind = new Map<Element, number>();
    let wide = 0;
    const update = () => {
      let over = base;
      // Later sections slide over earlier ones, so the last match counts.
      for (const zone of zones) {
        const width = behind.get(zone);
        // A narrow card (half the screen on desktop) does not set the colour.
        if (width === undefined || width < wide) continue;
        over = zone.matches(isLight) || (zone === hero && hero.dataset.tone === "light") ? "light" : "dark";
      }
      if (header.dataset.over !== over) header.dataset.over = over;
    };
    // The browser reports which zones cross a line through the middle of the
    // header. Measuring them all on every scrolled frame slowed the scroll.
    let io: IntersectionObserver | null = null;
    const watch = () => {
      io?.disconnect();
      behind.clear();
      // The bar's resting place: it may be sliding out of or into view.
      const y = Math.round(parseFloat(getComputedStyle(header).top) + header.offsetHeight / 2);
      // 1360: the width of the page content; on PC the header is wider.
      wide = Math.min(header.offsetWidth, 1360) * 0.75;
      for (const zone of zones) {
        const r = zone.getBoundingClientRect();
        if (r.top <= y && r.bottom > y) behind.set(zone, r.width);
      }
      update();
      io = new IntersectionObserver(
        entries => {
          for (const e of entries) {
            if (e.isIntersecting) behind.set(e.target, e.boundingClientRect.width);
            else behind.delete(e.target);
          }
          update();
        },
        { rootMargin: `${-y}px 0px ${-(window.innerHeight - y - 1)}px 0px` }
      );
      zones.forEach(zone => io?.observe(zone));
    };
    let frame = 0;
    const schedule = () => {
      frame ||= requestAnimationFrame(() => {
        frame = 0;
        watch();
      });
    };
    watch();
    // The hero slides can be dark or light.
    const mo = new MutationObserver(update);
    if (hero) mo.observe(hero, { attributes: true, attributeFilter: ["data-tone"] });
    window.addEventListener("resize", schedule);
    return () => {
      mo.disconnect();
      io?.disconnect();
      window.removeEventListener("resize", schedule);
      cancelAnimationFrame(frame);
    };
  }, [pageKey]);
}
