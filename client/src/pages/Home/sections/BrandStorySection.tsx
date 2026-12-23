import { useEffect, useRef } from "react";
import { gsap } from "gsap";
import { ScrollTrigger } from "gsap/ScrollTrigger";
import { usePrefersReducedMotion } from "@/lib/motion/usePrefersReducedMotion";
import "./BrandStorySection.css";

gsap.registerPlugin(ScrollTrigger);

const SECTION_HEADING_TEXT = "Science, well supplied";
const SECTION_HEADING_WORDS = SECTION_HEADING_TEXT.split(" ");

const PHOTO_1_ALT =
  "Row of laboratory microscopes on a bench with coloured reagent flasks";
const PHOTO_2_ALT =
  "Haematology analyzer with blood sample tubes and a microscope on a lab bench";

const FILM_SRC = "/videos/home-after-why.mp4";
const FILM_POSTER = "/videos/home-after-why-poster.webp";
const FILM_RATIO = 16 / 9;

/**
 * Full-screen brand-blue pinned section directly after Browse by category.
 *
 * Desktop / tablet (pinned): heading word reveal and multi-speed text parallax,
 * Photo 1 -> Photo 2 in the left 4:5 slot, then the Home film takes over the
 * slot and travels to the centre of the section, growing into a 16:9 card
 * (never full screen). The film uses the native `poster` only, so no still
 * frame is ever layered over the playing video.
 *
 * Phone: no pin; heading -> text -> photo 1 -> photo 2 -> film card.
 */
export function BrandStorySection() {
  const sectionRef = useRef<HTMLElement>(null);
  const contentWrapRef = useRef<HTMLDivElement>(null);
  const sectionHeadingRef = useRef<HTMLHeadingElement>(null);
  const mediaColRef = useRef<HTMLDivElement>(null);
  const slotShellRef = useRef<HTMLDivElement>(null);
  const dividerLineRef = useRef<HTMLSpanElement>(null);
  const copyColRef = useRef<HTMLDivElement>(null);
  const eyebrowRef = useRef<HTMLDivElement>(null);
  const rightHeadingRef = useRef<HTMLHeadingElement>(null);
  const photo1Ref = useRef<HTMLDivElement>(null);
  const photo2Ref = useRef<HTMLDivElement>(null);
  const filmCardRef = useRef<HTMLDivElement>(null);
  const filmRef = useRef<HTMLVideoElement>(null);
  const bgOrbARef = useRef<HTMLDivElement>(null);
  const bgOrbBRef = useRef<HTMLDivElement>(null);
  const bgArtRef = useRef<HTMLDivElement>(null);
  const reduced = usePrefersReducedMotion();

  useEffect(() => {
    const section = sectionRef.current;
    const film = filmRef.current;
    if (!section || typeof window === "undefined") return;

    // A ScrollTrigger refresh re-measures every trigger and re-pins (moving
    // the pin spacer in the DOM, which restyles the whole page): costly, and
    // it used to run on every image load here, often mid-scroll. The images
    // have width/height and sit in fixed slots, so most loads change nothing.
    // Refresh only when the layout around the section really changed, at
    // most once per burst of loads.
    const layoutSig = () => {
      const anchor = section.parentElement?.classList.contains("pin-spacer") ? section.parentElement : section;
      return [
        Math.round(anchor.getBoundingClientRect().top + window.scrollY),
        anchor.offsetHeight,
        section.offsetHeight,
        document.documentElement.scrollHeight,
        window.innerWidth,
        window.innerHeight,
      ].join("|");
    };
    let lastSig = "";
    let refreshTimer = 0;
    const refresh = () => {
      if (refreshTimer) return;
      refreshTimer = window.setTimeout(() => {
        refreshTimer = 0;
        const sig = layoutSig();
        if (sig === lastSig) return;
        lastSig = sig;
        ScrollTrigger.refresh();
      }, 120);
    };
    const imgs = Array.from(section.querySelectorAll<HTMLImageElement>("img"));
    imgs.forEach(img => {
      if (!img.complete) img.addEventListener("load", refresh, { once: true });
    });
    document.fonts?.ready?.then(refresh).catch(() => {});

    // One place decides whether the film plays.
    let wantPlay = false;
    const setFilmPlaying = (play: boolean, fromStart = false) => {
      if (!film) return;
      const shouldPlay = play && !document.hidden;
      if (shouldPlay === wantPlay) return;
      wantPlay = shouldPlay;
      if (shouldPlay) {
        if (film.preload !== "auto") film.preload = "auto";
        if (fromStart) {
          try {
            film.currentTime = 0;
          } catch {
            // Seeking can fail before metadata has loaded; it then starts at 0 anyway.
          }
        }
        film.play().catch(() => {});
      } else if (!film.paused) {
        film.pause();
      }
    };
    const onVisibility = () => {
      if (document.hidden && film && !film.paused) {
        film.pause();
        wantPlay = false;
      }
    };
    document.addEventListener("visibilitychange", onVisibility);

    const mm = gsap.matchMedia();

    // Slow living background (desktop + tablet only).
    mm.add("(min-width: 768px) and (prefers-reduced-motion: no-preference)", () => {
      const orbTweens: gsap.core.Tween[] = [];
      if (bgOrbARef.current) {
        orbTweens.push(gsap.to(bgOrbARef.current, {
          xPercent: 6,
          yPercent: 5,
          duration: 20,
          ease: "sine.inOut",
          yoyo: true,
          repeat: -1,
        }));
      }
      if (bgOrbBRef.current) {
        orbTweens.push(gsap.to(bgOrbBRef.current, {
          xPercent: -5,
          yPercent: -6,
          duration: 24,
          ease: "sine.inOut",
          yoyo: true,
          repeat: -1,
        }));
      }
      // The orbs drift forever; only while the section can be seen (they
      // wrote styles every frame for the whole visit before).
      if (!orbTweens.length || !("IntersectionObserver" in window)) return;
      const io = new IntersectionObserver(
        ([entry]) => orbTweens.forEach(t => (entry.isIntersecting ? t.resume() : t.pause())),
        { rootMargin: "200px 0px" }
      );
      io.observe(section);
      return () => io.disconnect();
    });

    // Desktop & tablet (>= 768px): parallax + Photo 1 -> Photo 2 -> centred film
    mm.add(
      {
        isDesktop: "(min-width: 1024px) and (prefers-reduced-motion: no-preference)",
        isTablet:
          "(min-width: 768px) and (max-width: 1023px) and (prefers-reduced-motion: no-preference)",
      },
      ctx => {
        const { isTablet } = ctx.conditions ?? {};
        const pf = isTablet ? 0.6 : 1; // Tablet uses ~60% parallax distances.

        const contentWrap = contentWrapRef.current;
        const sectionHeading = sectionHeadingRef.current;
        const mediaCol = mediaColRef.current;
        const slotShell = slotShellRef.current;
        const dividerLine = dividerLineRef.current;
        const copyCol = copyColRef.current;
        const eyebrow = eyebrowRef.current;
        const rightHeading = rightHeadingRef.current;
        const p1 = photo1Ref.current;
        const p2 = photo2Ref.current;
        const card = filmCardRef.current;
        if (
          !contentWrap ||
          !sectionHeading ||
          !mediaCol ||
          !slotShell ||
          !copyCol ||
          !eyebrow ||
          !rightHeading ||
          !p1 ||
          !p2 ||
          !card
        ) {
          return;
        }

        const headingWords = Array.from(
          sectionHeading.querySelectorAll<HTMLElement>(".bs-sh-word")
        );
        const paragraphs = Array.from(copyCol.querySelectorAll<HTMLElement>(".bs-p"));
        const p2Inner = p2.querySelector<HTMLElement>(".bs-photo-img");
        const MEDIA_END_Y = 40 * pf; // mediaCol parallax end value

        // Where the 16:9 film card must sit so it exactly covers the 4:5 slot:
        // uniform scale (card height = slot height), horizontal clip to the slot
        // width, and a translate from the section centre to the slot centre.
        const slotState = () => {
          const sr = section.getBoundingClientRect();
          const mr = mediaCol.getBoundingClientRect();
          const currentY = Number(gsap.getProperty(mediaCol, "y")) || 0;
          const slotTop = mr.top - currentY + MEDIA_END_Y;
          const cw = card.offsetWidth || 1;
          const ch = card.offsetHeight || 1;
          const s = mr.height / ch;
          const side = Math.max(0, (cw - mr.width / s) / 2);
          const x = mr.left + mr.width / 2 - (sr.left + sr.width / 2);
          const y = slotTop + mr.height / 2 - (sr.top + sr.height / 2);
          const r = 22 / s;
          return {
            x: Math.round(x),
            y: Math.round(y),
            scale: s,
            clipPath: `inset(0px ${side.toFixed(1)}px 0px ${side.toFixed(1)}px round ${r.toFixed(1)}px)`,
          };
        };

        // Initial states
        gsap.set(p1, {
          clipPath: "inset(0% 0% 0% 0% round 22px)",
          opacity: 1,
          y: 0,
          scale: 1,
        });
        gsap.set(p2, {
          clipPath: "inset(100% 0% 0% 0% round 22px)",
          opacity: 0,
          y: 0,
          scale: 1,
        });
        if (p2Inner) gsap.set(p2Inner, { scale: 1.08 });
        gsap.set(card, { opacity: 0, ...slotState() });

        // 1. Word-by-word heading reveal, divider draw & subtle Photo 1 entrance
        const enterTl = gsap.timeline({
          scrollTrigger: {
            trigger: section,
            start: "top 82%",
            toggleActions: "play none none reverse",
          },
        });
        enterTl.fromTo(
          headingWords,
          { y: 40, opacity: 0 },
          { y: 0, opacity: 1, duration: 0.72, stagger: 0.08, ease: "power3.out" },
          0
        );
        enterTl.fromTo(
          slotShell,
          { opacity: 0, y: 24, scale: 0.97 },
          { opacity: 1, y: 0, scale: 1, duration: 0.8, ease: "power3.out" },
          0.08
        );
        if (dividerLine) {
          enterTl.fromTo(
            dividerLine,
            { scaleY: 0 },
            { scaleY: 1, duration: 0.92, ease: "power2.inOut" },
            0.12
          );
        }

        // 2. Scrubbed multi-speed parallax
        const parallaxTl = gsap.timeline({
          defaults: { ease: "none" },
          scrollTrigger: {
            trigger: section,
            start: "top 85%",
            end: () => `+=${Math.round(window.innerHeight * 1.25)}`,
            scrub: 1,
            invalidateOnRefresh: true,
          },
        });
        parallaxTl.fromTo(sectionHeading, { yPercent: 0 }, { yPercent: -30 * pf }, 0);
        parallaxTl.fromTo(
          eyebrow,
          { y: 60 * pf, opacity: 0 },
          { y: 0, opacity: 1, duration: 0.72 },
          0.05
        );
        parallaxTl.fromTo(
          rightHeading,
          { y: 100 * pf, opacity: 0 },
          { y: 0, opacity: 1, duration: 0.78 },
          0.1
        );
        parallaxTl.fromTo(
          paragraphs,
          { y: 140 * pf, opacity: 0 },
          { y: 0, opacity: 1, stagger: 0.14, duration: 0.72 },
          0.16
        );
        parallaxTl.fromTo(mediaCol, { y: -MEDIA_END_Y }, { y: MEDIA_END_Y }, 0);

        // 3. Pinned: Photo 1 -> Photo 2 -> film moves to the centre as a 16:9 card
        const TOTAL = 7.6;
        const FILM_IN = 3.45;
        const ZOOM_END = 3.9 + 2.3; // film has settled in the centre
        const pinTl = gsap.timeline({
          defaults: { ease: "power2.out" },
          scrollTrigger: {
            trigger: section,
            start: "top top",
            end: "+=290%",
            pin: true,
            pinSpacing: true,
            scrub: 1,
            anticipatePin: 1,
            invalidateOnRefresh: true,
          },
        });

        pinTl.to(
          p1,
          { opacity: 0, y: -18, scale: 0.96, duration: 0.65, ease: "power2.in" },
          1.45
        );
        // Explicit start (the state gsap.set gave p2 above): read back from
        // the computed style, Chrome shortens it to "inset(100% 0% 0% round
        // 22px)", the values no longer pair up with the target's, and gsap
        // converts units by inserting a probe element into the page, which
        // restyles the whole document.
        pinTl.fromTo(
          p2,
          { clipPath: "inset(100% 0% 0% 0% round 22px)", opacity: 0 },
          { clipPath: "inset(0% 0% 0% 0% round 22px)", opacity: 1, duration: 1.15, immediateRender: false },
          1.9
        );
        if (p2Inner) pinTl.to(p2Inner, { scale: 1, duration: 1.35 }, 1.9);

        // Film appears exactly over the slot (same shape as the photo card)
        pinTl.fromTo(
          card,
          { opacity: 0 },
          { opacity: 1, duration: 0.4, ease: "power1.out", immediateRender: false },
          FILM_IN
        );
        pinTl.to(p2, { opacity: 0, duration: 0.2, ease: "none" }, FILM_IN + 0.35);

        // Text, heading and divider fade out and drift up
        pinTl.to(
          contentWrap,
          { opacity: 0, y: -36, duration: 0.75, ease: "power2.inOut" },
          3.85
        );

        // Film travels from the slot to the centre and opens into a 16:9 card
        pinTl.fromTo(
          card,
          {
            x: () => slotState().x,
            y: () => slotState().y,
            scale: () => slotState().scale,
            clipPath: () => slotState().clipPath,
          },
          {
            x: 0,
            y: 0,
            scale: 1,
            clipPath: "inset(0px 0px 0px 0px round 24px)",
            duration: 2.3,
            ease: "power2.inOut",
            immediateRender: false,
          },
          3.9
        );

        // Faint line art drifts slowly for depth during the pin
        if (bgArtRef.current) {
          pinTl.fromTo(
            bgArtRef.current,
            { yPercent: 0 },
            { yPercent: -10, duration: TOTAL, ease: "none" },
            0
          );
        }

        // Hold the centred film, then release the pin
        pinTl.to({}, { duration: 1.4 }, TOTAL - 1.4);

        // Once the zoom has finished the film plays from the beginning, and it
        // keeps playing after the pin releases until the card scrolls away.
        const pinSt = pinTl.scrollTrigger;
        if (pinSt) {
          ScrollTrigger.create({
            start: () => pinSt.start + (pinSt.end - pinSt.start) * (ZOOM_END / TOTAL),
            end: () => pinSt.end + window.innerHeight * 0.85,
            invalidateOnRefresh: true,
            onEnter: () => setFilmPlaying(true, true),
            onEnterBack: () => setFilmPlaying(true),
            onLeave: () => setFilmPlaying(false),
            onLeaveBack: () => setFilmPlaying(false),
          });
        }
      }
    );

    // Phone (< 768px): no pin. Stack heading -> text -> photo 1 -> photo 2 -> film
    mm.add("(max-width: 767px) and (prefers-reduced-motion: no-preference)", () => {
      const sectionHeading = sectionHeadingRef.current;
      const copyCol = copyColRef.current;
      const p1 = photo1Ref.current;
      const p2 = photo2Ref.current;
      const card = filmCardRef.current;

      if (sectionHeading) {
        const words = Array.from(sectionHeading.querySelectorAll<HTMLElement>(".bs-sh-word"));
        gsap.fromTo(
          words,
          { y: 28, opacity: 0 },
          {
            y: 0,
            opacity: 1,
            duration: 0.65,
            stagger: 0.08,
            ease: "power3.out",
            scrollTrigger: { trigger: sectionHeading, start: "top 88%", once: true },
          }
        );
      }

      if (copyCol) {
        const lines = Array.from(copyCol.querySelectorAll<HTMLElement>(".bs-line"));
        gsap.fromTo(
          lines,
          { y: 28, opacity: 0 },
          {
            y: 0,
            opacity: 1,
            duration: 0.65,
            stagger: 0.08,
            ease: "power2.out",
            scrollTrigger: { trigger: copyCol, start: "top 88%", once: true },
          }
        );
      }

      [p1, p2].forEach(p => {
        if (!p) return;
        const img = p.querySelector<HTMLElement>(".bs-photo-img");
        gsap.fromTo(
          p,
          { y: 24, opacity: 0 },
          {
            y: 0,
            opacity: 1,
            duration: 0.65,
            ease: "power2.out",
            clearProps: "transform",
            scrollTrigger: { trigger: p, start: "top 88%", once: true },
          }
        );
        if (img) {
          gsap.fromTo(
            img,
            { scale: 1.08 },
            {
              scale: 1,
              ease: "none",
              scrollTrigger: { trigger: p, start: "top 92%", end: "center 50%", scrub: 0.5 },
            }
          );
        }
      });

      if (card) {
        gsap.fromTo(
          card,
          { y: 28, opacity: 0, scale: 0.96 },
          {
            y: 0,
            opacity: 1,
            scale: 1,
            duration: 0.7,
            ease: "power2.out",
            clearProps: "transform",
            scrollTrigger: { trigger: card, start: "top 90%", once: true },
          }
        );
        ScrollTrigger.create({
          trigger: card,
          start: "top 75%",
          end: "bottom 20%",
          onEnter: () => setFilmPlaying(true, true),
          onEnterBack: () => setFilmPlaying(true),
          onLeave: () => setFilmPlaying(false),
          onLeaveBack: () => setFilmPlaying(false),
        });
      }
    });

    // Layout as the triggers were just measured; refresh() compares to this.
    lastSig = layoutSig();

    return () => {
      if (refreshTimer) window.clearTimeout(refreshTimer);
      imgs.forEach(img => img.removeEventListener("load", refresh));
      document.removeEventListener("visibilitychange", onVisibility);
      mm.revert();
      if (film && !film.paused) film.pause();
    };
  }, [reduced]);

  return (
    <section
      ref={sectionRef}
      className="brand-story-section"
      aria-label="Our range"
    >
      {/* Layered premium background (decorative) */}
      <div className="bs-bg" aria-hidden="true">
        <div ref={bgOrbARef} className="bs-bg-orb bs-bg-orb-a" />
        <div ref={bgOrbBRef} className="bs-bg-orb bs-bg-orb-b" />
        <div className="bs-bg-grid" />
        <div ref={bgArtRef} className="bs-bg-art">
          <svg viewBox="0 0 600 600" preserveAspectRatio="xMidYMid slice">
            <defs>
              <pattern
                id="bs-hex"
                width="104"
                height="180"
                patternUnits="userSpaceOnUse"
                patternTransform="scale(0.9)"
              >
                <path
                  d="M52 0 L104 30 L104 90 L52 120 L0 90 L0 30 Z M52 120 L52 180"
                  fill="none"
                  stroke="currentColor"
                  strokeWidth="1.2"
                />
                <circle cx="52" cy="0" r="3" fill="currentColor" />
                <circle cx="104" cy="30" r="2.4" fill="currentColor" />
                <circle cx="104" cy="90" r="3" fill="currentColor" />
                <circle cx="52" cy="120" r="2.4" fill="currentColor" />
                <circle cx="0" cy="90" r="3" fill="currentColor" />
                <circle cx="0" cy="30" r="2.4" fill="currentColor" />
              </pattern>
            </defs>
            <rect width="600" height="600" fill="url(#bs-hex)" />
          </svg>
        </div>
        <div className="bs-bg-grain" />
        <div className="bs-bg-vignette" />
      </div>

      <div ref={contentWrapRef} className="bs-content-wrap">
        <h2 ref={sectionHeadingRef} className="bs-section-heading">
          {SECTION_HEADING_WORDS.map((word, idx) => (
            <span className="bs-sh-mask" key={`${word}-${idx}`}>
              <span className="bs-sh-word">{word}</span>
            </span>
          ))}
        </h2>

        <div className="bs-inner">
          {/* Shared single-card left slot: Photo 1 (microscopes) -> Photo 2 (analyzer) */}
          <div ref={mediaColRef} className="bs-media-col">
            <div ref={slotShellRef} className="bs-slot-shell">
              <div ref={photo1Ref} className="bs-photo-card bs-photo-1">
                <img
                  className="bs-photo-img bs-photo-img-1"
                  src="/images/lab-microscopes-800.webp"
                  srcSet="/images/lab-microscopes-800.webp 800w, /images/lab-microscopes-1600.webp 1600w"
                  sizes="(max-width: 767px) 100vw, (max-width: 1023px) 340px, 520px"
                  width={800}
                  height={1422}
                  alt={PHOTO_1_ALT}
                  loading="eager"
                  decoding="async"
                />
                <div className="bs-photo-tint" aria-hidden="true" />
              </div>

              <div ref={photo2Ref} className="bs-photo-card bs-photo-2">
                <img
                  className="bs-photo-img bs-photo-img-2"
                  src="/images/lab-analyzer-800.webp"
                  srcSet="/images/lab-analyzer-800.webp 800w, /images/lab-analyzer-1600.webp 1600w, /images/lab-analyzer-2400.webp 2400w"
                  sizes="(max-width: 767px) 100vw, (max-width: 1023px) 340px, 520px"
                  width={1200}
                  height={800}
                  alt={PHOTO_2_ALT}
                  loading="lazy"
                  decoding="async"
                />
                <div className="bs-photo-tint" aria-hidden="true" />
              </div>
            </div>
          </div>

          {/* Center thin vertical hairline that draws progressively top to bottom */}
          <div className="bs-divider" aria-hidden="true">
            <span ref={dividerLineRef} className="bs-divider-line" />
          </div>

          <div ref={copyColRef} className="bs-copy-col">
            <div ref={eyebrowRef} className="bs-eyebrow bs-line">
              <span>Our range</span>
            </div>

            <h3 ref={rightHeadingRef} className="bs-heading bs-line">
              Everything your lab needs, from one trusted source
            </h3>

            <p className="bs-body bs-line bs-p">
              From biotech kits and teaching kits to reagents and laboratory
              equipment, Oprl Biosciences brings the essentials for research,
              diagnostics and education together under the Orange brand.
            </p>

            <p className="bs-body bs-line bs-p">
              Based in Chennai, we work with a wide distribution network and have
              the capacity to meet bulk orders for institutions, colleges and
              laboratories.
            </p>

            <p className="bs-body bs-line bs-p">
              Clear specifications, transparent business policies and quick
              quotations, so you can compare, decide and order with confidence.
            </p>
          </div>
        </div>
      </div>

      {/* Home film: takes over the slot, then settles as a centred 16:9 card */}
      <div className="bs-film-stage">
        <div ref={filmCardRef} className="bs-film-card">
          <video
            ref={filmRef}
            className="bs-film"
            src={FILM_SRC}
            poster={FILM_POSTER}
            width={1920}
            height={Math.round(1920 / FILM_RATIO)}
            muted
            loop
            playsInline
            preload="metadata"
            controls={reduced}
            aria-label="Oprl Biosciences film"
          />
        </div>
      </div>
    </section>
  );
}
