import { useEffect, useRef } from "react";
import { usePrefersReducedMotion } from "@/lib/motion/usePrefersReducedMotion";

/**
 * Phones only: the Oprl film as the 2nd card of the Why OPRL deck (hidden on
 * wider screens by CSS, so nothing loads there). Plays while it is on screen.
 */
export function PhoneFilmCard() {
  const ref = useRef<HTMLVideoElement>(null);
  const reduced = usePrefersReducedMotion();

  useEffect(() => {
    const video = ref.current;
    if (!video || reduced || !("IntersectionObserver" in window)) return;
    const io = new IntersectionObserver(([e]) => {
      if (e.isIntersecting) video.play().catch(() => {});
      else video.pause();
    });
    io.observe(video);
    return () => io.disconnect();
  }, [reduced]);

  return (
    <div className="stack-card-film-m">
      <div className="video-stack-panel">
        <div className="stack-card-dim" aria-hidden="true" />
        <video
          ref={ref}
          className="after-why-video-media"
          src="/videos/home-after-why-720.mp4"
          poster="/videos/home-after-why-poster.webp"
          muted
          loop
          playsInline
          preload="none"
          controls={reduced}
          aria-label="Oprl Biosciences film"
        />
      </div>
    </div>
  );
}
