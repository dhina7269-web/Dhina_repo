import { ScrollTrigger } from "gsap/ScrollTrigger";

let frame = 0;

/**
 * Measure every scroll animation again, once, on the next frame. Each refresh
 * re-measures the whole page, so sections that ask at the same moment (all of
 * them do when Home opens) share one.
 */
export function refreshScroll() {
  frame ||= requestAnimationFrame(() => {
    frame = 0;
    ScrollTrigger.refresh();
  });
}
