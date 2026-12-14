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

    const scanAll = () => {
      root.querySelectorAll<HTMLImageElement>(TARGET_IMAGES).forEach(wire);
    };

    scanAll();

    // Only inspect newly added DOM subtrees containing images or `src` attribute changes;
    // ignore unrelated text updates (like 60fps count-up live `<var>` writes) to keep scroll smooth.
    const dirtyImgs = new Set<HTMLImageElement>();
    let queued = 0;
    const flush = () => {
      queued = 0;
      if (!dirtyImgs.size) return;
      dirtyImgs.forEach(wire);
      dirtyImgs.clear();
    };
    const queueFlush = () => {
      if (!queued && dirtyImgs.size) queued = requestAnimationFrame(flush);
    };

    const mo = new MutationObserver(mutations => {
      for (const m of mutations) {
        if (m.type === "attributes") {
          if (m.target instanceof HTMLImageElement && m.target.matches(TARGET_IMAGES)) {
            dirtyImgs.add(m.target);
          }
          continue;
        }
        m.addedNodes.forEach(node => {
          if (node.nodeType !== 1) return;
          const el = node as Element;
          if (el instanceof HTMLImageElement) {
            if (el.matches(TARGET_IMAGES)) dirtyImgs.add(el);
          } else if (el.firstElementChild) {
            el.querySelectorAll<HTMLImageElement>(TARGET_IMAGES).forEach(img => dirtyImgs.add(img));
          }
        });
      }
      queueFlush();
    });
    mo.observe(root, { childList: true, subtree: true, attributes: true, attributeFilter: ["src"] });

    return () => {
      mo.disconnect();
      if (queued) cancelAnimationFrame(queued);
      dirtyImgs.clear();
    };
  }, [pageKey]);
}
