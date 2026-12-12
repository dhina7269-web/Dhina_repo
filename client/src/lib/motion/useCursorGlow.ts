import { useEffect } from "react";
import { prefersReducedMotion } from "./usePrefersReducedMotion";

const GLOW_SELECTOR = [
  ".watch-band",
  ".contact-info",
  ".contact-form-panel",
  ".about-grid .about-card",
].join(",");

/**
 * Soft 320px radial cursor glow (#9ec9f0 at 10%) on dark sections & cards (Effect 11).
 * Desktop fine-pointer only; uses rAF to update `--mx` / `--my` on pointer move.
 */
export function useCursorGlow(pageKey: string) {
  useEffect(() => {
    if (typeof window === "undefined" || prefersReducedMotion()) return;
    if (!window.matchMedia("(hover: hover) and (pointer: fine)").matches) return;

    const hosts = Array.from(document.querySelectorAll<HTMLElement>(GLOW_SELECTOR));
    if (!hosts.length) return;

    const cleanups: Array<() => void> = [];

    hosts.forEach(host => {
      let layer = host.querySelector<HTMLElement>(":scope > .m-cursor-glow");
      if (!layer) {
        layer = document.createElement("span");
        layer.className = "m-cursor-glow";
        layer.setAttribute("aria-hidden", "true");
        host.prepend(layer);
      }
      host.classList.add("has-cursor-glow");

      let raf = 0;
      let mx = 0;
      let my = 0;

      const update = () => {
        raf = 0;
        host.style.setProperty("--mx", `${mx}px`);
        host.style.setProperty("--my", `${my}px`);
      };

      const onMove = (e: PointerEvent) => {
        if (e.pointerType !== "mouse") return;
        const r = host.getBoundingClientRect();
        mx = e.clientX - r.left;
        my = e.clientY - r.top;
        host.classList.add("is-glow-active");
        if (!raf) raf = requestAnimationFrame(update);
      };

      const onLeave = () => {
        host.classList.remove("is-glow-active");
      };

      host.addEventListener("pointermove", onMove, { passive: true });
      host.addEventListener("pointerleave", onLeave);

      cleanups.push(() => {
        if (raf) cancelAnimationFrame(raf);
        host.removeEventListener("pointermove", onMove);
        host.removeEventListener("pointerleave", onLeave);
        host.classList.remove("has-cursor-glow", "is-glow-active");
        host.style.removeProperty("--mx");
        host.style.removeProperty("--my");
        layer?.remove();
      });
    });

    return () => cleanups.forEach(fn => fn());
  }, [pageKey]);
}
