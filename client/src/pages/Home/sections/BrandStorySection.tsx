import { useEffect, useRef } from "react";
import { gsap } from "gsap";
import { ScrollTrigger } from "gsap/ScrollTrigger";
import { refreshScroll } from "@/lib/motion/refreshScroll";
import { usePrefersReducedMotion } from "@/lib/motion/usePrefersReducedMotion";
import "./BrandStorySection.css";
import { scrubTo } from "@/lib/motion/scrubTo";

gsap.registerPlugin(ScrollTrigger);

const SECTION_HEADING_TEXT = "Science, well supplied";
const SECTION_HEADING_WORDS = SECTION_HEADING_TEXT.split(" ");

// Soft blur and colour are baked into these files. Wide holds only the middle
// of the portrait clip, which is all a landscape screen shows.
const BG_WIDE = "/videos/science-bubbles-wide.mp4";
const BG_TALL = "/videos/science-bubbles-tall.mp4";
const BG_POSTER = "/videos/science-bubbles-poster.webp";
const FILM_SRC = "/videos/home-after-why-720.mp4";
const FILM_POSTER = "/videos/home-after-why-poster.webp";
const FILM_RATIO = 16 / 9;

/** The three circles, left to right. The middle one is the film. */
const ORBS = [
  {
    key: "equipment",
    title: "Equipment for every bench",
    text: "Electrophoresis systems, power supplies, blotting apparatus and labware, built for everyday lab work.",
    img: {
      src: "/images/lab-microscopes-800.webp",
      srcSet: "/images/lab-microscopes-800.webp 800w, /images/lab-microscopes-1600.webp 1600w",
      alt: "Row of laboratory microscopes on a bench with coloured reagent flasks",
      w: 800,
      h: 1422,
    },
  },
  {
    key: "film",
    title: "One trusted source",
    text: "Biotech kits, teaching kits, reagents and equipment from Chennai, under the Orange brand.",
  },
  {
    key: "diagnostics",
    title: "For research and diagnostics",
    text: "ELISA kits, extraction kits and reagents for research, diagnostics and education.",
    img: {
      src: "/images/lab-analyzer-800.webp",
      srcSet:
        "/images/lab-analyzer-800.webp 800w, /images/lab-analyzer-1600.webp 1600w, /images/lab-analyzer-2400.webp 2400w",
      alt: "Haematology analyzer with blood sample tubes and a microscope on a lab bench",
      w: 1200,
      h: 800,
    },
  },
] as const;

/** Layout position of `el` inside `root`, ignoring transforms. */
function offsetIn(el: HTMLElement, root: HTMLElement) {
  let x = 0;
  let y = 0;
  let node: HTMLElement | null = el;
  while (node && node !== root) {
    x += node.offsetLeft;
    y += node.offsetTop;
    node = node.offsetParent as HTMLElement | null;
  }
  return { x, y };
}

/**
 * "Science, well supplied": brand section after Browse by category.
 *
 * A muted bubbles video fills the background. In front: heading, a short
 * lead, then three circles in a row (photo, film, photo), each with a
 * caption underneath.
 *
 * Desktop / tablet (pinned): as you scroll, the side circles, captions and
 * heading move away and the centre film circle zooms to the middle of the
 * screen while opening into a 16:9 rectangle, then the pin releases.
 * Phone: no pin and no film (it is a card of the Why OPRL deck there); three
 * compact cards, photo beside caption, with a still photo in the film's place.
 * The bubbles stay still on the screen (CSS) while the content scrolls over
 * them; the cards slide in from alternate sides and settle as they rise.
 */
export function BrandStorySection() {
  const sectionRef = useRef<HTMLElement>(null);
  const headRef = useRef<HTMLDivElement>(null);
  const filmSlotRef = useRef<HTMLDivElement>(null);
  const filmDiscRef = useRef<HTMLDivElement>(null);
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

  useEffect(() => {
    const section = sectionRef.current;
    const head = headRef.current;
    const slot = filmSlotRef.current;
    const disc = filmDiscRef.current;
    const film = filmRef.current;
    const bg = bgRef.current;
    if (!section || !head || !slot || !disc || typeof window === "undefined") return;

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
    const sideOrbs = Array.from(section.querySelectorAll<HTMLElement>(".bs-orb-side"));
    // Elements that read --bs-in / --bs-out (see the CSS). The values are set
    // on each of them and not inherited, so a scroll step restyles only these.
    const PARALLAX = ".bs-eyebrow, .bs-section-heading, .bs-lead, .bs-orbs, .bs-orb-cap h3, .bs-orb-cap p";
    const parallax = Array.from(section.querySelectorAll<HTMLElement>(PARALLAX));
    const captions = Array.from(section.querySelectorAll<HTMLElement>(".bs-orb-cap"));

    // Desktop & tablet: pinned zoom of the centre film circle.
    mm.add("(min-width: 768px) and (prefers-reduced-motion: no-preference)", () => {
      // Heading words and circles arrive as the section comes up.
      const enter = gsap.timeline({ paused: true });
      ScrollTrigger.create({
        trigger: section,
        start: "top 78%",
        onEnter: () => enter.play(),
        onLeaveBack: () => enter.reverse(),
      });
      enter.fromTo(
        words,
        { yPercent: 110, opacity: 0 },
        { yPercent: 0, opacity: 1, duration: 0.7, stagger: 0.08, ease: "power3.out" },
        0
      );
      // Entrance and pinned zoom never animate the same element: on a fast
      // scroll they overlap and would overwrite each other's opacity.
      enter.fromTo(
        section.querySelectorAll(".bs-orb-side .bs-orb-disc, .bs-orb-film"),
        { y: 48, opacity: 0, scale: 0.9 },
        { y: 0, opacity: 1, scale: 1, duration: 0.8, stagger: 0.1, ease: "power3.out" },
        0.15
      );

      // Text parallax on the way in: every line rises at its own speed and
      // they line up as the section fills the screen. The distances are in
      // the CSS ("Text parallax"); only the 0 -> 1 progress is set here.
      const stopIn = scrubTo(
        gsap.fromTo(parallax, { "--bs-in": 0 }, { "--bs-in": 1, ease: "none", paused: true }),
        { trigger: section, start: "top bottom", end: "top top", scrub: 0.6 }
      );

      // The film is laid out once at its final size (a 16:9 rectangle centred
      // on screen) and only scaled, moved and clipped from there. Changing its
      // width and height instead snaps to whole pixels on every frame, which
      // made the picture shiver while it grew.
      const zoom = { p: 0 };
      let geo = { d: 0, w: 0, h: 0, x: 0, y: 0 };
      const drawZoom = () => {
        const { d, w, h, x, y } = geo;
        if (!d || !h) return;
        const at = gsap.utils.interpolate;
        const p = zoom.p;
        const scale = at(d / h, 1, p);
        // Circle at 0 (as wide as it is high), full rectangle at 1.
        const side = (w - at(d, w, p) / scale) / 2;
        const radius = at(d / 2, 24, p) / scale;
        disc.style.transform = `translate3d(${x * p}px, ${y * p}px, 0) scale(${scale})`;
        disc.style.clipPath = `inset(0px ${side}px round ${radius}px)`;
      };
      const measureZoom = () => {
        const pos = offsetIn(slot, section);
        const d = slot.offsetWidth;
        const w = Math.round(
          Math.min(section.clientWidth * 0.86, section.clientHeight * 0.8 * FILM_RATIO)
        );
        const h = Math.round(w / FILM_RATIO);
        geo = {
          d,
          w,
          h,
          x: section.clientWidth / 2 - (pos.x + d / 2),
          y: section.clientHeight / 2 - (pos.y + d / 2),
        };
        Object.assign(disc.style, {
          width: `${w}px`,
          height: `${h}px`,
          left: `${(d - w) / 2}px`,
          top: `${(d - h) / 2}px`,
        });
        drawZoom();
      };
      slot.classList.add("is-zoom");
      measureZoom();
      ScrollTrigger.addEventListener("refresh", measureZoom);

      const tl = gsap.timeline({ defaults: { ease: "power2.inOut" }, paused: true });
      // Text parallax on the way out: the lines fan apart as they fade.
      tl.fromTo(parallax, { "--bs-out": 0 }, { "--bs-out": 1, duration: 0.9 }, 0.15);
      // Captions and heading leave first, side circles drift outward.
      tl.fromTo(captions, { opacity: 1, y: 0 }, { opacity: 0, y: 24, duration: 0.5 }, 0.2);
      tl.fromTo(head, { opacity: 1, y: 0 }, { opacity: 0, y: -60, duration: 0.8 }, 0.25);
      sideOrbs.forEach((orb, i) => {
        tl.fromTo(
          orb,
          { xPercent: 0, opacity: 1, scale: 1 },
          { xPercent: i === 0 ? -60 : 60, opacity: 0, scale: 0.8, duration: 1 },
          0.3
        );
      });
      // The film zooms to the middle, opening from circle to rectangle.
      tl.fromTo(zoom, { p: 0 }, { p: 1, duration: 1.6, onUpdate: drawZoom }, 0.35);
      // The circle's ring leaves as it starts, the rectangle's frame arrives.
      tl.fromTo(slot, { "--bs-ring": 1 }, { "--bs-ring": 0, duration: 0.4, ease: "none" }, 0.35);
      tl.fromTo(slot, { "--bs-frame": 0 }, { "--bs-frame": 1, duration: 0.4, ease: "none" }, 1.55);
      // Short hold on the zoomed film before the pin lets go.
      tl.to({}, { duration: 0.6 });
      const stopZoom = scrubTo(tl, {
        trigger: section,
        start: "top top",
        scrub: 1,
        hold: () => window.innerHeight * 1.8,
        anticipatePin: 1,
        invalidateOnRefresh: true,
      });
      return () => {
        stopIn();
        stopZoom();
        ScrollTrigger.removeEventListener("refresh", measureZoom);
        slot.classList.remove("is-zoom");
        disc.removeAttribute("style");
      };
    });

    // Phone: no pin; the content moves over the still background.
    mm.add("(max-width: 767px) and (prefers-reduced-motion: no-preference)", () => {
      const stops = [
        scrubTo(
          gsap.fromTo(
            head.querySelectorAll(PARALLAX),
            { "--bs-in": 0 },
            { "--bs-in": 1, ease: "none", paused: true }
          ),
          { trigger: head, start: "top bottom", end: "top 45%", scrub: 0.5 }
        ),
        // The heading fades as it goes up under the header.
        scrubTo(
          gsap.fromTo(head, { opacity: 1 }, { opacity: 0.1, ease: "none", paused: true }),
          { trigger: head, start: "top 14%", end: "bottom 6%", scrub: 0.3 }
        ),
      ];

      // One timeline for the three cards, 1 unit = 1px of scroll, starting when
      // the first card reaches the bottom of the screen. Positions come from the
      // layout (offsetTop), which the cards' own movement does not change.
      const orbs = section.querySelector<HTMLElement>(".bs-orbs");
      const cards = Array.from(section.querySelectorAll<HTMLElement>(".bs-orb"));
      if (orbs && cards.length) {
        const vh = window.innerHeight;
        const tl = gsap.timeline({ paused: true, defaults: { ease: "none" } });
        cards.forEach((card, i) => {
          const at = card.offsetTop - cards[0].offsetTop;
          const h = card.offsetHeight;
          tl.fromTo(
            card,
            { x: i % 2 ? 56 : -56, y: 60, scale: 0.86, rotation: i % 2 ? 3 : -3, opacity: 0 },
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
            card.querySelectorAll(".bs-orb-side .bs-orb-disc img, .bs-film-still img"),
            { yPercent: -9, scale: 1.2 },
            { yPercent: 9, scale: 1.2, duration: vh + h },
            at
          );
          // It eases back as it leaves under the header.
          tl.to(card, { scale: 0.92, opacity: 0.3, duration: h }, at + vh * 0.88);
        });
        stops.push(
          scrubTo(tl, { trigger: orbs, start: "top bottom", end: `+=${Math.round(tl.duration())}`, scrub: 0.4 })
        );
      }
      gsap.fromTo(
        words,
        { yPercent: 110, opacity: 0 },
        {
          yPercent: 0,
          opacity: 1,
          duration: 0.65,
          stagger: 0.08,
          ease: "power3.out",
          scrollTrigger: { trigger: head, start: "top 88%", toggleActions: "play none none reverse" },
        }
      );
      return () => stops.forEach(stop => stop());
    });

    return () => {
      imgs.forEach(img => img.removeEventListener("load", onImage));
      document.removeEventListener("visibilitychange", onVisibility);
      io.disconnect();
      mm.revert();
      videos.forEach(v => !v.paused && v.pause());
    };
  }, [reduced]);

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
            <span>Our range</span>
          </div>
          <h2 className="bs-section-heading">
            {SECTION_HEADING_WORDS.map((word, idx) => (
              <span className="bs-sh-mask" key={`${word}-${idx}`}>
                <span className="bs-sh-word">{word}</span>
              </span>
            ))}
          </h2>
          <p className="bs-lead">
            Everything your lab needs from one source, with the capacity to meet
            bulk orders for institutions, colleges and laboratories.
          </p>
        </div>

        <div className="bs-orbs">
          {ORBS.map(o => {
            const isFilm = o.key === "film";
            const disc = (
              <div ref={isFilm ? filmDiscRef : undefined} className="bs-orb-disc">
                {"img" in o ? (
                  <img
                    src={o.img.src}
                    srcSet={o.img.srcSet}
                    sizes="(max-width: 767px) 36vw, 280px"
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
                    <div ref={filmSlotRef} className="bs-film-slot">
                      {disc}
                    </div>
                    {/* Phones only, instead of the film */}
                    <div className="bs-film-still">
                      <img
                        src="/images/home-why-oprl.webp"
                        srcSet="/images/phone/home-why-oprl.webp 800w, /images/home-why-oprl.webp 1200w"
                        sizes="60vw"
                        width={1200}
                        height={750}
                        alt="Pipettes, reagent bottles and a centrifuge on a bright lab bench"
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
    </section>
  );
}
