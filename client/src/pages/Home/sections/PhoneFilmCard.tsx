import { useEffect, useRef } from "react";
import { usePrefersReducedMotion } from "@/lib/motion/usePrefersReducedMotion";

/**
 * Phones only: the Oprl film as the 3rd card of the Why OPRL deck (hidden on
 * wider screens by CSS, so nothing loads there). Plays while it is on screen.
 * Its own file: the film with taller edges, so the card does not cut its words.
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
          src="/videos/home-film-phone.mp4"
          poster="/videos/home-film-phone-poster.webp"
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
