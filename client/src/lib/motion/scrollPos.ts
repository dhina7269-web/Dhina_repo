/**
 * The page's scroll position, read once per scroll event before anything else
 * runs. Reading window.scrollY later in the frame, after other code has
 * changed styles, makes the browser work the styles out one more time.
 */
let y = 0;
let at = -Infinity;

if (typeof window !== "undefined") {
  y = window.scrollY;
  window.addEventListener(
    "scroll",
    () => {
      y = window.scrollY;
      at = performance.now();
    },
    { passive: true, capture: true }
  );
}

/** Position at the latest scroll event. */
export const scrollPos = () => y;

/** True while the page is being scrolled. */
export const isScrolling = () => performance.now() - at < 120;
