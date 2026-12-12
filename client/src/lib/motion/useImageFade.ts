import { useLayoutEffect } from "react";
import { prefersReducedMotion } from "./usePrefersReducedMotion";

const TARGET_IMAGES = [
  ".product-visual img",
  ".mosaic-image img",
  ".shelf-visual img",
  ".photo-card-image img",
  ".detail-main-image img",
  ".thumb img",
].join(",");

/**
 * Smooth image entrance on load without flashing cached images (Effect 12):
 * Synchronously checks `img.complete` in useLayoutEffect before paint so cached
 * photos stay at opacity 1, while newly streamed images fade from 0 -> 1 over 240ms.
 */
export function useImageFade(pageKey: string) {
  useLayoutEffect(() => {
    if (typeof window === "undefined" || prefersReducedMotion()) return;
    const root = document.querySelector("main") || document.body;
    const listeners = new WeakSet<HTMLImageElement>();

    const wire = (img: HTMLImageElement) => {
      if (img.complete) {
        img.classList.remove("m-img-pending");
        img.classList.add("m-img-ready");
        return;
      }
      img.classList.add("m-img-pending");
      if (listeners.has(img)) return;
      listeners.add(img);
      const done = () => {
        img.classList.remove("m-img-pending");
        img.classList.add("m-img-ready");
      };
      img.addEventListener("load", done, { once: true });
      img.addEventListener("error", done, { once: true });
    };

    const scan = () => {
      root.querySelectorAll<HTMLImageElement>(TARGET_IMAGES).forEach(wire);
    };

    scan();

    // Watch pagination / filter / thumbnail swaps without re-wiring completed images
    // Batch DOM changes into one scan per frame (a busy page can make many
    // changes at once; scanning on each one wasted main-thread time).
    let queued = 0;
    const scheduleScan = () => {
      if (!queued) queued = requestAnimationFrame(() => { queued = 0; scan(); });
    };
    const mo = new MutationObserver(scheduleScan);
    mo.observe(root, { childList: true, subtree: true, attributes: true, attributeFilter: ["src"] });

    return () => {
      mo.disconnect();
      if (queued) cancelAnimationFrame(queued);
    };
  }, [pageKey]);
}
