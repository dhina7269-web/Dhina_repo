import { useEffect, useState, type RefObject } from "react";

/**
 * Header scroll state (Effect 3, simplified).
 * - scrolled (> 10px): the see-through top glass switches to the normal bar.
 * - compact (> 80px): a more opaque frosted backing fades in (opacity only).
 * The header never hides, moves or changes size: the earlier hide-on-scroll
 * and scale tricks made it jump and lag while scrolling, so they were removed.
 * `hidden` is kept in the return value (always false) so callers don't break.
 */
export function useHeaderScroll(
  _headerRef: RefObject<HTMLElement | null>,
  suspended: boolean
) {
  const read = () => {
    const y = typeof window === "undefined" ? 0 : window.scrollY;
    return { scrolled: y > 10, compact: !suspended && y > 80, hidden: false };
  };
  const [state, setState] = useState(read);

  useEffect(() => {
    if (typeof window === "undefined") return;
    // Read the scroll position directly in the event (cheap), so the state
    // is never a frame behind; React skips the render when nothing changed.
    const update = () =>
      setState(prev => {
        const next = read();
        return prev.scrolled === next.scrolled && prev.compact === next.compact ? prev : next;
      });
    update();
    window.addEventListener("scroll", update, { passive: true });
    window.addEventListener("resize", update, { passive: true });
    return () => {
      window.removeEventListener("scroll", update);
      window.removeEventListener("resize", update);
    };
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [suspended]);

  return state;
}
