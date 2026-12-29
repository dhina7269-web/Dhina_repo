import { Fragment, useEffect, useLayoutEffect, useMemo, useRef, useState, type CSSProperties, type ReactNode } from "react";
import {
  ArrowRight,
  ArrowUpRight,
  Award,
  Calendar,
  FileText,
  Globe,
  Layers,
  LayoutGrid,
  Play,
  ShieldCheck,
} from "lucide-react";
import { Link } from "wouter";
import { HeroCarousel, heroSlidesFor } from "@/components/HeroCarousel";
import { Words } from "@/components/Words";
import { WelcomeLogo } from "./sections/WelcomeLogo";
import { DotField, MoleculeField } from "@/lib/dotField";
import { meta } from "@/lib/meta";
import { useHomeScrollEffects } from "@/lib/motion/useHomeScrollEffects";
import { usePrefersReducedMotion } from "@/lib/motion/usePrefersReducedMotion";
import { useDevice, useHome, type Home } from "@/lib/homeContent";
import { PhoneFilmCard } from "@/pages/Home/sections/PhoneFilmCard";
import { BrandStorySection } from "@/pages/Home/sections/BrandStorySection";
import { FeaturedGallery } from "@/pages/Home/sections/FeaturedGallery";
import { HomeCategories } from "@/pages/Home/sections/HomeCategories";
import { HomeIntro } from "@/pages/Home/sections/HomeIntro";
import { ReviewPhone } from "@/pages/Home/sections/ReviewPhone";
import { SearchHero } from "@/pages/Home/sections/SearchHero";
import { SourceBackdrop, SourceSky } from "@/pages/Home/sections/SourceBackdrop";
import type { Movable } from "@shared/homeContent";
import "./HomePage.css";

const videosOf = ({ ht, isOriginal }: Home) =>
  ["1", "2", "3"]
    .map(n => ({ key: `videos.${n}.image`, id: ht(`videos.${n}.id`), name: ht(`videos.${n}.title`), originalVideo: isOriginal(`videos.${n}.id`) }))
    .filter(v => v.id)
    // A new video without its own picture shows YouTube's still, not the old video's picture.
    .map(v => ({ ...v, thumb: isOriginal(v.key) && !v.originalVideo ? `https://i.ytimg.com/vi/${v.id}/hqdefault.jpg` : ht(v.key) }));
const FACT_ICONS = [Calendar, LayoutGrid, ShieldCheck, Globe] as const;

// The facts stay still: a year or a count ticking up looked wrong ("1870").
function FactValue({ label }: { label: string }) {
  return <b>{label}</b>;
}

/**
 * The page has a desktop and a mobile version with their own texts, pictures
 * and layout (Admin → Site content → Home page). Going from one to the other
 * draws the page anew, so every scroll effect is set up for what is there.
 */
export function HomePage() {
  const device = useDevice();
  return (
    <>
      <HomeIntro />
      <HomeVersion key={device} />
    </>
  );
}

function HomeVersion() {
  const home = useHome();
  const { device, ht, isOriginal, order, shows, spaceCss } = home;
  const heroSlides = useMemo(() => heroSlidesFor(device), [device]);
  const videos = useMemo(() => videosOf(home), [home]);
  meta(
    "Biotech kits, ELISA kits & lab equipment",
    "Browse biotech kits, ELISA kits, reagents and electrophoresis equipment from Oprl Biosciences, Chennai."
  );
  const reduced = usePrefersReducedMotion();
  const [slide, setSlide] = useState(0);
  const [sweepOnce, setSweepOnce] = useState(true);
  const didLeaveFirstSlide = useRef(false);
  const [stepsIn, setStepsIn] = useState(reduced);
  const stepsRef = useRef<HTMLElement>(null);
  const stepsGridRef = useRef<HTMLDivElement>(null);
  const [lineStyle, setLineStyle] = useState<CSSProperties>({});
  const whyMorphRef = useRef(0);
  const welcomeSilkRef = useRef(0);
  useHomeScrollEffects(whyMorphRef, undefined, welcomeSilkRef);

  useEffect(() => {
    if (reduced) {
      setStepsIn(true);
    }
  }, [reduced]);

  useEffect(() => {
    if (reduced || stepsIn) return;
    // Watch the row of circles (not the whole section), and start only once
    // they are fully inside the middle part of the screen, so the line draws
    // while the visitor is actually looking at it.
    const el = stepsGridRef.current ?? stepsRef.current;
    if (!el || typeof window === "undefined" || !("IntersectionObserver" in window)) {
      setStepsIn(true);
      return;
    }
    if (el.getBoundingClientRect().bottom <= 0) {
      setStepsIn(true);
      return;
    }
    const io = new IntersectionObserver(
      entries => {
        if (entries.some(e => e.isIntersecting)) {
          setStepsIn(true);
          io.disconnect();
        }
      },
      { threshold: 0.6, rootMargin: "0px 0px -22% 0px" }
    );
    io.observe(el);
    return () => io.disconnect();
  }, [reduced, stepsIn]);

  useLayoutEffect(() => {
    const grid = stepsGridRef.current;
    if (!grid) return;
    const layoutCenter = (el: HTMLElement) => {
      let x = el.offsetWidth / 2;
      let y = el.offsetHeight / 2;
      let cur: HTMLElement | null = el;
      while (cur && cur !== grid) {
        x += cur.offsetLeft;
        y += cur.offsetTop;
        cur = cur.offsetParent as HTMLElement | null;
      }
      return { x, y };
    };
    const measure = () => {
      const circles = grid.querySelectorAll<HTMLElement>(".step-circle");
      if (circles.length < 2) return;
      const first = layoutCenter(circles[0]);
      const last = layoutCenter(circles[circles.length - 1]);
      setLineStyle({
        left: `${first.x}px`,
        width: `${Math.max(0, last.x - first.x)}px`,
        top: `${first.y}px`,
      });
    };
    measure();
    const ro = new ResizeObserver(measure);
    ro.observe(grid);
    return () => ro.disconnect();
  }, []);

  const handleSlideChange = (next: number) => {
    if (next !== 0) {
      didLeaveFirstSlide.current = true;
      setSweepOnce(false);
    } else if (didLeaveFirstSlide.current) {
      setSweepOnce(false);
    }
    setSlide(next);
  };

  const copy = heroSlides[slide];
  const titleWords = copy.title.split(" ").length;
  // The sections under the opening, in the order chosen for this version. The
  // four steps and Featured products are one block: they share the backdrop.
  const sections: Record<Movable, ReactNode> = {
    categories: shows("categories") && <HomeCategories />,
    range: shows("range") && <BrandStorySection />,
    steps: (shows("steps") || shows("featured")) && (
        <div className="steps-pin-stage">
          <SourceSky />
          <div className="steps-pin-frame">
            <SourceBackdrop />
            {shows("steps") && (
            <section
              ref={stepsRef}
              className={stepsIn ? "section steps-section is-steps-in" : "section steps-section"}
              data-tint="lavender"
            >
              <div className="wrap">
                <div className="panel-head">
                  <div className="eyebrow">
                    <span />
                    {ht("steps.eyebrow")}
                  </div>
                  <h2 className="scroll-words">
                    <Words text={ht("steps.heading")} />
                  </h2>
                </div>
                <div ref={stepsGridRef} className="steps-grid">
                  {["1", "2", "3", "4"].map(n => [`0${n}`, ht(`steps.${n}.title`), ht(`steps.${n}.text`)]).map(s => (
                    <div className="step" key={s[0]}>
                      <span>{s[0]}</span>
                      <div className="step-circle">
                        <h3>{s[1]}</h3>
                        <p>{s[2]}</p>
                        {/* Shown while the four circles are still one (this
                            one is on top); fades as they split. */}
                        {s[0] === "01" && (
                          <div className="steps-core" aria-hidden="true">
                            <img src="/images/oprl-logo-white.png" alt="" />
                            <b>From search to quote</b>
                            <small>in four steps</small>
                          </div>
                        )}
                      </div>
                    </div>
                  ))}
                  <div className="steps-line" aria-hidden="true" style={lineStyle} />
                </div>
              </div>
            </section>
            )}
            {shows("featured") && (
            <section className="section wrap open-section featured-open">
              <div className="section-head">
                <div>
                  <div className="eyebrow">
                    <span />
                    {ht("featured.eyebrow")}
                  </div>
                  <h2 className="scroll-words">
                    <Words text={ht("featured.heading")} />
                  </h2>
                </div>
                <Link className="text-link pill-link" href="/products">
                  Browse all products <ArrowRight size={16} />
                </Link>
              </div>
              <FeaturedGallery />
            </section>
            )}
          </div>
          <div className="steps-pin-runway" aria-hidden="true" />
        </div>
    ),
    videos: shows("videos") && videos.length > 0 && (
        <section className="watch-band">
          <div className="wrap">
            <div className="section-head">
              <div>
                <div className="eyebrow light">
                  <span />
                  {ht("videos.eyebrow")}
                </div>
                <h2 className="scroll-words">
                  <Words text={ht("videos.heading")} />
                </h2>
              </div>
            </div>
            <div className="video-grid">
              {videos.map(({ key, id, name, thumb }) => (
                <a
                  href={`https://www.youtube.com/watch?v=${id}`}
                  target="_blank"
                  rel="noreferrer"
                  className="video-card"
                  key={key}
                >
                  <div className="video-thumb">
                    <picture>
                      {isOriginal(key) && thumb.startsWith("/images/") && (
                        <source
                          media="(max-width: 640px)"
                          srcSet={thumb.replace("/images/", "/images/phone/").replace(".jpg", ".webp")}
                        />
                      )}
                      <img src={thumb} alt={name} loading="lazy" decoding="async" />
                    </picture>
                    <div className="video-badge" aria-hidden="true">
                      YouTube Demo
                    </div>
                    <div className="video-play" aria-hidden="true">
                      <Play size={18} fill="currentColor" />
                    </div>
                  </div>
                  <span>
                    <b>{name}</b>
                    <ArrowUpRight size={15} />
                  </span>
                </a>
              ))}
            </div>
          </div>
        </section>
    ),
    reviews: shows("reviews") && <ReviewPhone />,
    cta: shows("cta") && (
        <section className="cta-band">
          <div className="wrap cta-content home-cta-card">
            <div>
              <div className="eyebrow light">
                <span />
                {ht("cta.eyebrow")}
              </div>
              <h2 className="scroll-words">
                <Words text={ht("cta.heading1")} />
                <br />
                <Words text={ht("cta.heading2")} start={ht("cta.heading1").split(" ").length} />
              </h2>
              <p>{ht("cta.text")}</p>
            </div>
            <Link className="button button-light" href="/contact#enquiry">
              {ht("cta.button")} <ArrowRight size={16} />
            </Link>
          </div>
        </section>
    ),
  };

  return (
    <>
      {spaceCss && <style>{spaceCss}</style>}
      <div className="m-scroll-progress" aria-hidden="true" />
      <main>
        {/* Phones: the stats stay pinned under the header, with the foot of the hero
            photo behind them, while the cards below stack up; this box is the
            stretch they are pinned for. */}
        <div className={`facts-deck${shows("facts") ? "" : " no-facts"}${shows("why") ? "" : " no-why"}`}>
          <section className="hero home-hero">
            <HeroCarousel slides={heroSlides} onChange={handleSlideChange} />
            <MoleculeField />
            <div className="wrap hero-center">
              <div className="eyebrow">
                <span />
                {ht("hero.eyebrow")}
              </div>
              <h1 key={`h-${slide}`} className={sweepOnce && !reduced ? "is-sweeping" : undefined}>
                <Words text={copy.title} />{" "}
                <em>
                  <Words text={copy.em} start={titleWords} />
                </em>
              </h1>
              <p key={`p-${slide}`} className={`hero-rise${slide ? " hero-swap" : ""}`}>
                {copy.subtitle}
              </p>
              <div className="hero-rise hero-rise-2">
                <SearchHero />
              </div>
            </div>
          </section>
          {shows("facts") && (
          <section className="facts wrap home-facts">
            {["1", "2", "3", "4"].map(n => ht(`facts.${n}`)).map((f, i) => {
              const Icon = FACT_ICONS[i % FACT_ICONS.length];
              return (
                <div className="fact" key={i}>
                  <span aria-hidden="true">
                    <Icon size={17} strokeWidth={2.1} />
                  </span>
                  <FactValue label={f} />
                </div>
              );
            })}
          </section>
          )}
          {/* Welcome to OPRL / Why OPRL deck (sticky card + runway) */}
          {shows("why") && (
          <div className="why-cat-stack">
            <section className="section why-section stack-card stack-card-why">
              <div className="wrap">
                <div className="why-panel" data-tint="sky">
                  <div className="stack-card-dim" aria-hidden="true" />
                  <DotField variant="panel" ambient />
                  <WelcomeLogo progressRef={whyMorphRef} silkRef={welcomeSilkRef} reducedMotion={reduced} />
                  <div className="why-top">
                    <div className="why-intro-card">
                      <div className="m-stack-dim" aria-hidden="true" />
                      <div className="panel-head">
                        <div className="why-lab-bg" aria-hidden="true">
                          {/* lazy: hidden on phones, which then never download it */}
                          <img src={ht("why.image")} alt="" loading="lazy" decoding="async" />
                        </div>
                        <div className="eyebrow">
                          <span />
                          {ht("why.eyebrow")}
                        </div>
                        <h2 className="scroll-words">
                          <Words text={ht("why.heading1")} />
                          <br />
                          <Words text={ht("why.heading2")} start={ht("why.heading1").split(" ").length} />
                        </h2>
                        <p>
                          {ht("why.text")}
                        </p>
                        <Link className="text-link" href="/about">
                          About the company <ArrowRight size={16} />
                        </Link>
                      </div>
                    </div>
                  </div>
                  <div className="why-list-card">
                    <div className="m-stack-dim" aria-hidden="true" />
                    <div className="why-list">
                      <div>
                        <span aria-hidden="true">
                          <Layers size={19} strokeWidth={2} />
                        </span>
                        <b>{ht("why.1.title")}</b>
                        <p>
                          {ht("why.1.text")}
                        </p>
                      </div>
                      <div>
                        <span aria-hidden="true">
                          <Award size={19} strokeWidth={2} />
                        </span>
                        <b>{ht("why.2.title")}</b>
                        <p>
                          {ht("why.2.text")}
                        </p>
                      </div>
                      <div>
                        <span aria-hidden="true">
                          <FileText size={19} strokeWidth={2} />
                        </span>
                        <b>{ht("why.3.title")}</b>
                        <p>
                          {ht("why.3.text")}
                        </p>
                      </div>
                    </div>
                  </div>
                </div>
              </div>
            </section>
            <PhoneFilmCard />
            <div className="why-video-runway" aria-hidden="true" />
          </div>
          )}
        </div>
        {order.map(id => (
          <Fragment key={id}>{sections[id]}</Fragment>
        ))}
      </main>
    </>
  );
}
