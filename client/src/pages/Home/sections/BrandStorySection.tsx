import { useEffect, useMemo, useRef } from "react";
import { gsap } from "gsap";
import { ScrollTrigger } from "gsap/ScrollTrigger";
import catalogue from "virtual:home-catalogue";
import { refreshScroll } from "@/lib/motion/refreshScroll";
import { whenPageShown } from "@/lib/motion/phoneCover";
import { usePrefersReducedMotion } from "@/lib/motion/usePrefersReducedMotion";
import { useHome, type Home } from "@/lib/homeContent";
import "./BrandStorySection.css";
import { scrubTo } from "@/lib/motion/scrubTo";

gsap.registerPlugin(ScrollTrigger);

// The line of names under the cards: real category names from the catalogue.
const RANGE_NAMES = catalogue.tiles.map(t => t.name);

// Soft blur and colour are baked into these files. Wide holds only the middle
// of the portrait clip, which is all a landscape screen shows.
const BG_WIDE = "/videos/science-bubbles-wide.mp4";
const BG_TALL = "/videos/science-bubbles-tall.mp4";
const BG_POSTER = "/videos/science-bubbles-poster.webp";
const FILM_SRC = "/videos/home-film-720.mp4";
const FILM_POSTER = "/videos/home-film-poster.webp";

/** The three cards. The middle one is the film. */
function orbsOf({ ht, isOriginal }: Home) {
  /** A picture chosen in the admin panel has one size and no known description. */
  const orbImage = <T extends object>(key: string, original: T) =>
    isOriginal(key) ? original : { ...original, src: ht(key), srcSet: undefined, alt: "" };
  return [
  {
    key: "equipment",
    title: ht("range.1.title"),
    text: ht("range.1.text"),
    img: orbImage("range.1.image", {
      src: "/images/lab-microscopes-800.webp",
      srcSet: "/images/lab-microscopes-800.webp 800w, /images/lab-microscopes-1600.webp 1600w",
      alt: "Row of laboratory microscopes on a bench with coloured reagent flasks",
      w: 800,
      h: 1422,
    }),
  },
  {
    key: "film",
    title: ht("range.2.title"),
    text: ht("range.2.text"),
  },
  {
    key: "diagnostics",
    title: ht("range.3.title"),
    text: ht("range.3.text"),
    img: orbImage("range.3.image", {
      src: "/images/lab-analyzer-800.webp",
      srcSet:
        "/images/lab-analyzer-800.webp 800w, /images/lab-analyzer-1600.webp 1600w, /images/lab-analyzer-2400.webp 2400w",
      alt: "Haematology analyzer with blood sample tubes and a microscope on a lab bench",
      w: 1200,
      h: 800,
    }),
  },
] as const;
}

/** Layout position of `el` from the top of `root`, ignoring transforms. */
function topIn(el: HTMLElement, root: HTMLElement) {
  let y = 0;
  let node: HTMLElement | null = el;
  while (node && node !== root) {
    y += node.offsetTop;
    node = node.offsetParent as HTMLElement | null;
  }
  return y;
}

/**
 * "Science, well supplied": brand section after Browse by category.
 *
 * The bubbles video stays still on the screen (CSS) and the content scrolls
 * over it, on every screen size: the cards slide in from the sides, straighten
 * and settle, the photos drift in their frames, and all of it plays back when
 * scrolling up.
 *
 * Desktop / tablet: a large film card with the two photo cards beside it, and
 * a line of category names that glides with the scroll.
 * Phone: one panel with three rows, photo melting into the caption side; the
 * whole section fits one screen. No film (it is a card of
 * the Why OPRL deck there); a still photo takes its place.
 */
export function BrandStorySection() {
  const home = useHome();
  const { ht, isOriginal } = home;
  const orbCards = useMemo(() => orbsOf(home), [home]);
  const sectionRef = useRef<HTMLElement>(null);
  const headRef = useRef<HTMLDivElement>(null);
  const filmRef = useRef<HTMLVideoElement>(null);
  const bgRef = useRef<HTMLVideoElement>(null);
  const bgCanvasRef = useRef<HTMLCanvasElement>(null);
  const reduced = usePrefersReducedMotion();

  // Paint the background clip into a small canvas and hide the video itself:
  // with two videos on screen Chrome drops the whole page to about half its
  // frame rate. Browsers without frame callbacks keep the plain video.
  useEffect(() => {
    const video = bgRef.current;
    const canvas = bgCanvasRef.current;
    const ctx = canvas?.getContext("2d", { alpha: false });
    if (!video || !canvas || !ctx || !("requestVideoFrameCallback" in video)) return;
    let id = 0;
    let painted = false;
    const paint = () => {
      const w = Math.min(480, video.videoWidth);
      const h = Math.round((w * video.videoHeight) / (video.videoWidth || 1));
      if (w && h) {
        if (canvas.width !== w || canvas.height !== h) {
          canvas.width = w;
          canvas.height = h;
        }
        ctx.drawImage(video, 0, 0, w, h);
        if (!painted) {
          painted = true;
          canvas.parentElement?.classList.add("is-painted");
        }
      }
      id = video.requestVideoFrameCallback(paint);
    };
    id = video.requestVideoFrameCallback(paint);
    return () => {
      video.cancelVideoFrameCallback(id);
      canvas.parentElement?.classList.remove("is-painted");
    };
  }, []);

  useEffect(() => whenPageShown(() => {
    const section = sectionRef.current;
    const head = headRef.current;
    const film = filmRef.current;
    const bg = bgRef.current;
    if (!section || !head || typeof window === "undefined") return;

    const imgs = Array.from(section.querySelectorAll<HTMLImageElement>("img"));
    // Refreshing measures the whole page (a visible pause on a phone), so only
    // when a picture really changed the layout. Theirs is reserved: normally never.
    let height = section.offsetHeight;
    const onImage = () => {
      if (section.offsetHeight === height) return;
      height = section.offsetHeight;
      refreshScroll();
    };
    imgs.forEach(img => {
      if (!img.complete) img.addEventListener("load", onImage, { once: true });
    });
    document.fonts?.ready?.then(refreshScroll).catch(() => {});

    // Both videos play only while the section is on screen.
    const videos = [film, bg].filter((v): v is HTMLVideoElement => !!v);
    const setPlaying = (play: boolean) => {
      videos.forEach(v => {
        // The film is hidden on phones, so it must not play there.
        if (play && !document.hidden && !reduced && v.offsetParent) {
          if (v.preload !== "auto") v.preload = "auto";
          v.play().catch(() => {});
        } else if (!v.paused) {
          v.pause();
        }
      });
    };
    const io = new IntersectionObserver(([e]) => setPlaying(e.isIntersecting), {
      rootMargin: "120px 0px",
    });
    io.observe(section);
    const isOnScreen = () => {
      const r = section.getBoundingClientRect();
      return r.bottom > 0 && r.top < window.innerHeight;
    };
    const onVisibility = () => setPlaying(!document.hidden && isOnScreen());
    document.addEventListener("visibilitychange", onVisibility);

    const mm = gsap.matchMedia();
    const words = Array.from(section.querySelectorAll<HTMLElement>(".bs-sh-word"));
    // Elements that read --bs-in (see the CSS). The value is set on each of
    // them and not inherited, so a scroll step restyles only these.
    const lines = Array.from(
      head.querySelectorAll<HTMLElement>(".bs-eyebrow, .bs-section-heading, .bs-lead")
    );
    const orbs = section.querySelector<HTMLElement>(".bs-orbs");
    const cards = Array.from(section.querySelectorAll<HTMLElement>(".bs-orb"));
    const range = section.querySelector<HTMLElement>(".bs-range");
    const rangeTrack = section.querySelector<HTMLElement>(".bs-range-track");

    /** Everything tied to the scroll position. Returns a cleanup function. */
    const build = () => {
      const vh = window.innerHeight;
      const phone = window.innerWidth < 768;
      const stops = [
        scrubTo(
          gsap.fromTo(lines, { "--bs-in": 0 }, { "--bs-in": 1, ease: "none", paused: true }),
          { trigger: head, start: "top bottom", end: "top 45%", scrub: 0.5 }
        ),
        // The heading fades as it goes up under the header.
        scrubTo(
          gsap.fromTo(head, { opacity: 1 }, { opacity: 0.1, ease: "none", paused: true }),
          { trigger: head, start: "top 14%", end: "bottom 6%", scrub: 0.3 }
        ),
      ];

      // One timeline for the cards, 1 unit = 1px of scroll, starting when the
      // first card reaches the bottom of the screen. Positions come from the
      // layout, which the cards' own movement does not change.
      if (orbs && cards.length) {
        const tl = gsap.timeline({ paused: true, defaults: { ease: "none" } });
        const shift = phone ? 56 : 120;
        cards.forEach((card, i) => {
          const at = topIn(card, orbs);
          const h = card.offsetHeight;
          // Phone: alternate sides. Wider: the film from the left, photos from the right.
          const isFilm = card.classList.contains("bs-orb-film");
          const side = phone ? (i % 2 ? 1 : -1) : isFilm ? -1 : 1;
          tl.fromTo(
            card,
            { x: shift * side, y: 60, scale: 0.86, rotation: 3 * side, opacity: 0 },
            { x: 0, y: 0, scale: 1, rotation: 0, opacity: 1, duration: vh * 0.36, ease: "power2.out" },
            at
          );
          tl.fromTo(
            card.querySelectorAll(".bs-orb-cap h3, .bs-orb-cap p"),
            { "--bs-in": 0 },
            { "--bs-in": 1, duration: vh * 0.42 },
            at
          );
          // The photo drifts inside its frame all the way up the screen.
          tl.fromTo(
            card.querySelectorAll(".bs-orb-disc img, .bs-film-still img"),
            { yPercent: -9, scale: 1.2 },
            { yPercent: 9, scale: 1.2, duration: vh + h },
            at
          );
          // It eases back as it leaves at the top.
          tl.to(card, { scale: 0.92, opacity: 0.3, duration: h }, at + vh * (phone ? 0.88 : 0.94));
        });
        stops.push(
          scrubTo(tl, { trigger: orbs, start: "top bottom", end: `+=${Math.round(tl.duration())}`, scrub: 0.4 })
        );
      }

      if (range && rangeTrack && range.offsetHeight) {
        const travel = Math.min(rangeTrack.scrollWidth - range.offsetWidth, window.innerWidth * 0.6);
        stops.push(
          scrubTo(
            gsap.fromTo(rangeTrack, { x: 0 }, { x: -Math.max(0, travel), ease: "none", paused: true }),
            { trigger: range, start: "top bottom", end: "bottom top", scrub: 0.6 }
          )
        );
      }
      return () => stops.forEach(stop => stop());
    };

    mm.add("(prefers-reduced-motion: no-preference)", () => {
      gsap.fromTo(
        words,
        { yPercent: 110, opacity: 0 },
        {
          yPercent: 0,
          opacity: 1,
          duration: 0.8,
          stagger: 0.09,
          ease: "power3.out",
          scrollTrigger: { trigger: head, start: "top 88%", toggleActions: "play none none reverse" },
        }
      );
      let stop = build();
      // The distances depend on the window size. A phone's address bar moving
      // changes only the height a little, which needs no rebuild.
      let w = window.innerWidth;
      let h = window.innerHeight;
      let timer = 0;
      const onResize = () => {
        window.clearTimeout(timer);
        timer = window.setTimeout(() => {
          if (window.innerWidth === w && Math.abs(window.innerHeight - h) < 160) return;
          w = window.innerWidth;
          h = window.innerHeight;
          stop();
          gsap.set([head, ...cards, ...(rangeTrack ? [rangeTrack] : [])], { clearProps: "transform,opacity" });
          stop = build();
          refreshScroll();
          // The film shows only from tablet width up: start it if it just appeared.
          onVisibility();
        }, 250);
      };
      window.addEventListener("resize", onResize);
      return () => {
        window.clearTimeout(timer);
        window.removeEventListener("resize", onResize);
        stop();
      };
    });

    return () => {
      imgs.forEach(img => img.removeEventListener("load", onImage));
      document.removeEventListener("visibilitychange", onVisibility);
      io.disconnect();
      mm.revert();
      videos.forEach(v => !v.paused && v.pause());
    };
  }), [reduced]);

  return (
    <section ref={sectionRef} className="brand-story-section" aria-label="Our range">
      {/* Background: muted bubbles video under a brand-blue tint (decorative) */}
      <div className="bs-bg" aria-hidden="true">
        <video
          ref={bgRef}
          className="bs-bg-video"
          poster={BG_POSTER}
          muted
          loop
          playsInline
          preload="metadata"
          tabIndex={-1}
        >
          <source src={BG_WIDE} type="video/mp4" media="(min-aspect-ratio: 4/3)" />
          <source src={BG_TALL} type="video/mp4" />
        </video>
        <canvas ref={bgCanvasRef} className="bs-bg-canvas" />
        <div className="bs-bg-tint" />
        <div className="bs-bg-vignette" />
      </div>

      <div className="bs-stage">
        <div ref={headRef} className="bs-head">
          <div className="bs-eyebrow">
            <span>{ht("range.eyebrow")}</span>
          </div>
          <h2 className="bs-section-heading">
            {ht("range.heading").split(/\s+/).map((word, idx) => (
              <span className="bs-sh-mask" key={`${word}-${idx}`}>
                <span className={`bs-sh-word${idx ? " is-accent" : ""}`}>{word}</span>
              </span>
            ))}
          </h2>
          <p className="bs-lead">
            {ht("range.text")}
          </p>
        </div>

        <div className="bs-orbs">
          {orbCards.map(o => {
            const isFilm = o.key === "film";
            const disc = (
              <div className="bs-orb-disc">
                {"img" in o ? (
                  <img
                    src={o.img.src}
                    srcSet={o.img.srcSet}
                    sizes="(max-width: 767px) 50vw, 320px"
                    width={o.img.w}
                    height={o.img.h}
                    alt={o.img.alt}
                    loading="lazy"
                    decoding="async"
                  />
                ) : (
                  <video
                    ref={filmRef}
                    src={FILM_SRC}
                    poster={FILM_POSTER}
                    muted
                    loop
                    playsInline
                    preload="metadata"
                    controls={reduced}
                    aria-label="Oprl Biosciences film"
                  />
                )}
              </div>
            );
            return (
              <figure
                key={o.key}
                className={`bs-orb ${isFilm ? "bs-orb-film" : "bs-orb-side"}`}
              >
                {isFilm ? (
                  <>
                    <div className="bs-film-slot">{disc}</div>
                    {/* Phones only, instead of the film */}
                    <div className="bs-film-still">
                      <img
                        src={ht("range.2.image")}
                        srcSet={isOriginal("range.2.image") ? "/images/phone/home-why-oprl.webp 800w, /images/home-why-oprl.webp 1200w" : undefined}
                        sizes="50vw"
                        width={1200}
                        height={750}
                        alt={isOriginal("range.2.image") ? "Pipettes, reagent bottles and a centrifuge on a bright lab bench" : ""}
                        loading="lazy"
                        decoding="async"
                      />
                    </div>
                  </>
                ) : (
                  disc
                )}
                <figcaption className="bs-orb-cap">
                  <h3>{o.title}</h3>
                  <p>{o.text}</p>
                </figcaption>
              </figure>
            );
          })}
        </div>
      </div>

      {/* Decorative: the same names are links in Browse by category above. */}
      <div className="bs-range" aria-hidden="true">
        <div className="bs-range-track">
          {RANGE_NAMES.map(name => (
            <span key={name}>{name}</span>
          ))}
        </div>
      </div>
    </section>
  );
}
