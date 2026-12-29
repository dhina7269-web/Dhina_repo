/**
 * Marks <html> and <body> with the kind of page on show (on-home, on-about...),
 * for styles that depend on it. The styles used to ask the page itself, with
 * html:has(main .home-hero) and the like. That made the browser restyle every
 * element each time anything was added or moved, about 20 times while Home
 * opened: the freeze after clicking the menu.
 *
 * In the CSS the mark is written :is(.on-home, main .home-hero). The second
 * part never matches; it keeps the rule exactly as strong as it was.
 */
import { useLayoutEffect } from "react";

const MARKS: Record<string, string> = {
  "on-home": "main .home-hero",
  "on-banner": "main > .page-intro.has-banner:first-child",
  "on-video-banner": "main > .page-intro.has-video-banner:first-child",
  "on-about": "main > .page-intro:first-child + .about-lead",
  "on-products": "main.products-main",
};

function markPage() {
  for (const [mark, selector] of Object.entries(MARKS)) {
    const on = document.querySelector(selector) !== null;
    for (const el of [document.documentElement, document.body])
      if (el.classList.contains(mark) !== on) el.classList.toggle(mark, on);
  }
  const tone = document.querySelector<HTMLElement>(".home-hero")?.dataset.tone;
  setHeroTone(tone);
}

/** Whether the hero slide on show is dark or light; undefined without a hero. */
export function setHeroTone(tone?: string) {
  if (document.body.dataset.heroTone === tone) return;
  if (tone) document.body.dataset.heroTone = tone;
  else delete document.body.dataset.heroTone;
}

/** Render this before the page, so the marks are set before the page measures itself. */
export function PageMarks({ pageKey }: { pageKey: string }) {
  useLayoutEffect(markPage, [pageKey]);
  // The page can also change without the address changing (e.g. "not found").
  useLayoutEffect(() => {
    const root = document.getElementById("root");
    if (!root) return;
    const mo = new MutationObserver(markPage);
    mo.observe(root, { childList: true });
    return () => mo.disconnect();
  }, []);
  return null;
}
