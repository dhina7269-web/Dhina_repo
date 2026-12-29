import { useEffect, useRef, useState } from "react";
import { ChevronLeft, ChevronRight, Pause, Play } from "lucide-react";
import { homeContent } from "@/lib/homeContent";
import { setHeroTone } from "@/lib/pageMarks";
import phoneHero from "../data/phone-hero.json";
import slidesData from "../data/hero-slides.json";
import type { Device } from "@shared/homeContent";
import "./HeroCarousel.css";

/**
 * Background image carousel for the home hero. Slides are listed in
 * data/hero-slides.json; a slide with "image": null shows an upload-ready
 * placeholder. "tone" says whether the slide is dark (white text) or light
 * (navy text); the carousel sets it on the hero as data-tone.
 */
export type HeroSlide = {
  image: string | null;
  tone: "dark" | "light";
  position?: string;
  /** Headline shown over the slide; "em" is its italic ending. */
  title: string;
  em: string;
  subtitle: string;
};

/** Shown if every slide of a version is hidden: the page needs a headline. */
const FALLBACK: HeroSlide[] = [
  {
    image: "/images/hero-eye-screen-v2.webp",
    tone: "dark",
    position: "50% 30%",
    title: "Tools for the work behind every",
    em: "discovery.",
    subtitle: "Biotech kits, ELISA kits, reagents and laboratory equipment for research and institutional teams.",
  },
];
/** The banner of one version; the mobile one has its own list once either was changed. */
export function heroSlidesFor(device: Device): HeroSlide[] {
  const own = device === "mobile" ? (homeContent.mobile?.slides as HeroSlide[] | undefined) : undefined;
  const list = own ?? (slidesData as HeroSlide[]);
  return list.length ? list : FALLBACK;
}
const INTERVAL = 6000;
/** The slide cut to what a phone shows of it (scripts/phone-images.mjs), if there is one. */
const phoneImage = (s: HeroSlide) =>
  (phoneHero as Record<string, string>)[`${s.image} ${s.position || "50% 50%"}`];

const reducedMotion = () =>
  typeof window !== "undefined" && window.matchMedia?.("(prefers-reduced-motion: reduce)").matches;

export function HeroCarousel({ slides, onChange }: { slides: HeroSlide[]; onChange?: (index: number) => void }) {
  const n = slides.length;
  const root = useRef<HTMLDivElement>(null);
  const [index, setIndex] = useState(0);
  const [paused, setPaused] = useState(false); // paused with the button
  const [busy, setBusy] = useState(false); // focus is inside the hero (e.g. typing a search)
  const [onScreen, setOnScreen] = useState(true);
  // The home page holds the hero still (is-scroll-held) while the Why OPRL photo zooms.
  const [held, setHeld] = useState(false);
  // Only load a slide's photo once it is shown or next up.
  const [loaded, setLoaded] = useState<Set<number>>(() => new Set([0, 1 % n]));

  const go = (k: number) => setIndex(((k % n) + n) % n);

  useEffect(() => {
    setLoaded(prev => {
      const next = (index + 1) % n;
      if (prev.has(index) && prev.has(next)) return prev;
      const s = new Set(prev);
      s.add(index);
      s.add(next);
      return s;
    });
    const hero = root.current?.closest<HTMLElement>(".home-hero");
    if (hero) hero.dataset.tone = slides[index].tone;
    setHeroTone(slides[index].tone);
    onChange?.(index);
  }, [index, n, onChange, slides]);

  useEffect(() => {
    if (reducedMotion()) setPaused(true);
    const hero = root.current?.closest<HTMLElement>(".home-hero");
    if (!hero) return;
    const onIn = () => setBusy(true);
    const onOut = (e: FocusEvent) => {
      if (!hero.contains(e.relatedTarget as Node | null)) setBusy(false);
    };
    hero.addEventListener("focusin", onIn);
    hero.addEventListener("focusout", onOut);
    const io = new IntersectionObserver(([entry]) => setOnScreen(entry.isIntersecting), { threshold: 0.2 });
    io.observe(hero);
    const mo = new MutationObserver(() => setHeld(hero.classList.contains("is-scroll-held")));
    mo.observe(hero, { attributes: true, attributeFilter: ["class"] });
    return () => {
      hero.removeEventListener("focusin", onIn);
      hero.removeEventListener("focusout", onOut);
      io.disconnect();
      mo.disconnect();
    };
  }, []);

  useEffect(() => {
    if (paused || busy || !onScreen || held) return;
    const t = window.setTimeout(() => {
      if (document.visibilityState === "visible") go(index + 1);
    }, INTERVAL);
    return () => window.clearTimeout(t);
  }, [index, paused, busy, onScreen, held]);

  return (
    <div ref={root} className="hero-carousel">
      <div className="hc-slides" aria-hidden="true">
        {slides.map((s, k) => (
          <div
            key={k}
            className={`hc-slide hc-${s.tone}${s.image ? "" : " hc-placeholder"}${k === index ? " is-active" : ""}`}
          >
            {s.image && loaded.has(k) && (
              <picture>
                {phoneImage(s) && <source media="(max-width: 480px)" srcSet={phoneImage(s)} />}
                <img
                  className="hc-slide-img"
                  src={s.image}
                  alt=""
                  decoding="async"
                  loading={k <= 1 ? "eager" : "lazy"}
                  style={{
                    objectPosition: s.position || "50% 50%",
                    transformOrigin: s.position || "50% 50%",
                  }}
                />
              </picture>
            )}
            {!s.image && (
              <span className="hc-slot">
                Upload-ready · Hero image {k + 1} of {n}
              </span>
            )}
          </div>
        ))}
      </div>
      <div className="hc-controls" role="group" aria-label="Hero images">
        <button type="button" className="hc-btn" onClick={() => go(index - 1)} aria-label="Previous image">
          <ChevronLeft size={16} />
        </button>
        <div className="hc-dots">
          {slides.map((_, k) => (
            <button
              key={k}
              type="button"
              className={`hc-dot${k === index ? " is-active" : ""}`}
              onClick={() => go(k)}
              aria-label={`Show image ${k + 1} of ${n}`}
              aria-current={k === index ? "true" : undefined}
            />
          ))}
        </div>
        <button type="button" className="hc-btn" onClick={() => go(index + 1)} aria-label="Next image">
          <ChevronRight size={16} />
        </button>
        <button
          type="button"
          className="hc-btn"
          onClick={() => setPaused(p => !p)}
          aria-label={paused ? "Play slideshow" : "Pause slideshow"}
          aria-pressed={paused}
        >
          {paused ? <Play size={14} /> : <Pause size={14} />}
        </button>
      </div>
    </div>
  );
}
