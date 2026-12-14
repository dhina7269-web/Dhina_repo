import { useEffect, type RefObject } from "react";
import { prefersReducedMotion } from "./usePrefersReducedMotion";

/**
 * Types real search terms into an input's placeholder, holds each one, deletes
 * it and moves to the next: "Search Elisa Kit", "Search UV Transilluminator", …
 *
 * - Writes the placeholder attribute straight to the DOM (no React re-render per letter).
 * - Stops and shows `fallback` while the input has focus or has text in it.
 * - Pauses while the input is off screen or the tab is hidden.
 * - Reduced motion: never runs, the input keeps `fallback`.
 * Give the input a fixed aria-label so screen readers never hear the moving text.
 */
export function useTypedPlaceholder(
  ref: RefObject<HTMLInputElement | null>,
  terms: string[],
  { prefix = "Search ", fallback = "", startDelay = 1400 } = {}
) {
  useEffect(() => {
    const input = ref.current;
    if (!input || !terms.length || typeof window === "undefined" || prefersReducedMotion()) return;

    const TYPE_MS = 55;
    const DELETE_MS = 28;
    const HOLD_MS = 1700;
    const GAP_MS = 380;

    let term = 0;
    let chars = 0;
    let deleting = false;
    let timer = 0;
    let onScreen = true;

    const busy = () => document.activeElement === input || input.value !== "";
    const show = (text: string) => {
      if (input.placeholder !== text) input.placeholder = text;
    };

    const stop = () => {
      if (timer) window.clearTimeout(timer);
      timer = 0;
    };

    const tick = () => {
      timer = 0;
      if (busy()) {
        show(fallback);
        return;
      }
      const word = terms[term];
      let wait = TYPE_MS;
      if (!deleting) {
        chars += 1;
        if (chars >= word.length) {
          chars = word.length;
          deleting = true;
          wait = HOLD_MS;
        }
      } else {
        chars -= 1;
        wait = DELETE_MS;
        if (chars <= 0) {
          chars = 0;
          deleting = false;
          term = (term + 1) % terms.length;
          wait = GAP_MS;
        }
      }
      show(prefix + word.slice(0, chars));
      timer = window.setTimeout(tick, wait);
    };

    const resume = (delay = TYPE_MS) => {
      if (timer || !onScreen || document.hidden || busy()) return;
      timer = window.setTimeout(tick, delay);
    };

    const onFocus = () => {
      stop();
      show(fallback);
    };
    const onBlur = () => {
      if (input.value === "") {
        chars = 0;
        deleting = false;
        resume(600);
      }
    };
    const onVisibility = () => (document.hidden ? stop() : resume());

    const io =
      "IntersectionObserver" in window
        ? new IntersectionObserver(([entry]) => {
            onScreen = entry.isIntersecting;
            if (onScreen) resume();
            else stop();
          })
        : null;
    io?.observe(input);

    input.addEventListener("focus", onFocus);
    input.addEventListener("blur", onBlur);
    document.addEventListener("visibilitychange", onVisibility);
    show(prefix);
    resume(startDelay);

    return () => {
      stop();
      io?.disconnect();
      input.removeEventListener("focus", onFocus);
      input.removeEventListener("blur", onBlur);
      document.removeEventListener("visibilitychange", onVisibility);
      input.placeholder = fallback;
    };
  }, [ref, terms, prefix, fallback, startDelay]);
}
