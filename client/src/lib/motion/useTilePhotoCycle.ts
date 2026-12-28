import { useEffect, useState, type RefObject } from "react";
import { prefersReducedMotion } from "./usePrefersReducedMotion";

const STEP_MS = 2800;
// How long the page must be still before the extra photos are added.
const STILL_MS = 300;
// Visit tiles in a scattered order so neighbours never change one after another.
const ORDER = [0, 5, 2, 7, 1, 4, 6, 3];

/**
 * "Living" category mosaic: every STEP_MS one tile crossfades to its next
 * product photo, so only one tile changes at a time.
 *
 * Returns `live`: false until the mosaic is on screen and scrolling has
 * paused. Adding all the extra photos takes a moment, which would show as a
 * hitch in the middle of a scroll.
 * - Runs only while the mosaic is on screen and the tab is visible.
 * - Skips tiles that are hidden, hovered, or whose next photo hasn't loaded.
 * - Reduced motion: never goes live; each tile keeps its first photo.
 * Photos are `img.mosaic-photo` inside each `.mosaic-tile`; the shown one has `.is-shown`.
 */
export function useTilePhotoCycle(ref: RefObject<HTMLElement | null>) {
  const [live, setLive] = useState(false);

  // 1. Go live once the mosaic is on screen and the page is still.
  useEffect(() => {
    const el = ref.current;
    if (!el || live || typeof window === "undefined" || prefersReducedMotion()) return;
    if (!("IntersectionObserver" in window)) return;
    let timer = 0;
    const wait = () => {
      window.clearTimeout(timer);
      timer = window.setTimeout(() => setLive(true), STILL_MS);
    };
    const io = new IntersectionObserver(([entry]) => {
      window.clearTimeout(timer);
      window.removeEventListener("scroll", wait);
      if (!entry.isIntersecting) return;
      window.addEventListener("scroll", wait, { passive: true });
      wait();
    });
    io.observe(el);
    return () => {
      window.clearTimeout(timer);
      window.removeEventListener("scroll", wait);
      io.disconnect();
    };
  }, [ref, live]);

  // 2. Once live, step one tile at a time while the mosaic is on screen.
  useEffect(() => {
    const el = ref.current;
    if (!el || !live) return;

    let timer = 0;
    let onScreen = false;
    let cursor = 0;

    const loaded = (img: HTMLImageElement) => img.complete && img.naturalWidth > 0;

    const advanceOne = () => {
      const tiles = Array.from(el.querySelectorAll<HTMLElement>(":scope > .mosaic-tile"));
      for (let tries = 0; tries < ORDER.length; tries++) {
        const tile = tiles[ORDER[cursor % ORDER.length]];
        cursor += 1;
        if (!tile || tile.offsetParent === null || tile.matches(":hover")) continue;
        const photos = Array.from(tile.querySelectorAll<HTMLImageElement>("img.mosaic-photo"));
        if (photos.length < 2) continue;
        const now = Math.max(0, photos.findIndex(p => p.classList.contains("is-shown")));
        const next = photos[(now + 1) % photos.length];
        if (!loaded(next)) continue;
        photos[now].classList.remove("is-shown");
        next.classList.add("is-shown");
        return;
      }
    };

    const stop = () => {
      if (timer) window.clearInterval(timer);
      timer = 0;
    };
    const start = () => {
      if (timer || !onScreen || document.hidden) return;
      timer = window.setInterval(advanceOne, STEP_MS);
    };

    const io = new IntersectionObserver(
      ([entry]) => {
        onScreen = entry.isIntersecting;
        if (onScreen) start();
        else stop();
      },
      { threshold: 0.2 }
    );
    io.observe(el);
    const onVisibility = () => (document.hidden ? stop() : start());
    document.addEventListener("visibilitychange", onVisibility);

    return () => {
      stop();
      io.disconnect();
      document.removeEventListener("visibilitychange", onVisibility);
    };
  }, [ref, live]);

  return live;
}
