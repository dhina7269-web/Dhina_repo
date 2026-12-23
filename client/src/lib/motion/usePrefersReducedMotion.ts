import { useEffect, useState } from "react";

const REDUCED_QUERY = "(prefers-reduced-motion: reduce)";

// One live MediaQueryList (its .matches follows OS changes): scroll handlers
// call prefersReducedMotion() often, and matchMedia() builds a new one each call.
let reducedMql: MediaQueryList | null = null;

/** Synchronous check for prefers-reduced-motion. Safe during SSR. */
export function prefersReducedMotion(): boolean {
  if (typeof window === "undefined" || !window.matchMedia) return false;
  reducedMql ??= window.matchMedia(REDUCED_QUERY);
  return reducedMql.matches;
}

/** React hook that tracks OS / emulated `prefers-reduced-motion: reduce`. */
export function usePrefersReducedMotion(): boolean {
  const [reduced, setReduced] = useState<boolean>(prefersReducedMotion);

  useEffect(() => {
    if (typeof window === "undefined" || !window.matchMedia) return;
    const mq = window.matchMedia(REDUCED_QUERY);
    setReduced(mq.matches);
    const onChange = (e: MediaQueryListEvent) => setReduced(e.matches);
    mq.addEventListener("change", onChange);
    return () => mq.removeEventListener("change", onChange);
  }, []);

  return reduced;
}
