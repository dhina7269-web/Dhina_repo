import { useEffect, type RefObject } from "react";

/**
 * Plays a muted video only while it is on screen. It starts from the
 * beginning when at least `threshold` of it comes into view, pauses when
 * it scrolls away, and starts over if it left the screen completely.
 * Does nothing when `disabled` (for example, reduced motion).
 */
export function usePlayInView(
  ref: RefObject<HTMLVideoElement | null>,
  { threshold = 0.5, disabled = false }: { threshold?: number; disabled?: boolean } = {}
) {
  useEffect(() => {
    const video = ref.current;
    if (!video || disabled || typeof IntersectionObserver === "undefined") return;
    let leftScreen = true;
    const observer = new IntersectionObserver(
      ([entry]) => {
        if (entry.isIntersecting && entry.intersectionRatio >= threshold) {
          if (leftScreen) {
            video.currentTime = 0;
            leftScreen = false;
          }
          video.play().catch(() => {});
        } else {
          video.pause();
          if (!entry.isIntersecting) leftScreen = true;
        }
      },
      { threshold: [0, threshold] }
    );
    observer.observe(video);
    return () => {
      observer.disconnect();
      video.pause();
    };
  }, [ref, threshold, disabled]);
}
