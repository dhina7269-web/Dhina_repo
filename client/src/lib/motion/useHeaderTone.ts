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
    let frame = 0;
    const update = () => {
      frame = 0;
      // The bar's resting place: it may be sliding out of or into view.
      const y = parseFloat(getComputedStyle(header).top) + header.offsetHeight / 2;
      // 1360: the width of the page content; on PC the header is wider.
      const wide = Math.min(header.offsetWidth, 1360) * 0.75;
      let over = base;
      // Later sections slide over earlier ones, so the last match counts.
      for (const zone of zones) {
        const r = zone.getBoundingClientRect();
        // A narrow card (half the screen on desktop) does not set the colour.
        if (r.top > y || r.bottom <= y || r.width < wide) continue;
        over = zone.matches(isLight) || (zone === hero && hero.dataset.tone === "light") ? "light" : "dark";
      }
      if (header.dataset.over !== over) header.dataset.over = over;
    };
    const schedule = () => {
      frame ||= requestAnimationFrame(update);
    };
    update();
    // The hero slides can be dark or light.
    const mo = new MutationObserver(schedule);
    if (hero) mo.observe(hero, { attributes: true, attributeFilter: ["data-tone"] });
    window.addEventListener("scroll", schedule, { passive: true });
    window.addEventListener("resize", schedule);
    return () => {
      mo.disconnect();
      window.removeEventListener("scroll", schedule);
      window.removeEventListener("resize", schedule);
      cancelAnimationFrame(frame);
    };
  }, [pageKey]);
}
