import { useEffect, useLayoutEffect, useRef, useState, type CSSProperties } from "react";
import {
  ArrowRight,
  ArrowUpRight,
  Award,
  Calendar,
  FileText,
  FlaskConical,
  Globe,
  Layers,
  LayoutGrid,
  Play,
  ShieldCheck,
} from "lucide-react";
import { Link } from "wouter";
import { catPath } from "@/lib/catalog";
import { HeroCarousel, heroSlides } from "@/components/HeroCarousel";
import { ImagePlaceholderSlot } from "@/components/ImagePlaceholderSlot";
import { Words } from "@/components/Words";
import { DotField, MoleculeField } from "@/lib/dotField";
import { meta } from "@/lib/meta";
import { CountUpValue } from "@/lib/motion/CountUpValue";
import { MOTION } from "@/lib/motion/tokens";
import { useHomeScrollEffects } from "@/lib/motion/useHomeScrollEffects";
import { usePrefersReducedMotion } from "@/lib/motion/usePrefersReducedMotion";
import { facts } from "@/lib/site";
import { homeImageSlots } from "@/pages/Home/homeData";
import { FeaturedGallery } from "@/pages/Home/sections/FeaturedGallery";
import { HomeCategories } from "@/pages/Home/sections/HomeCategories";
import { HomeIntro } from "@/pages/Home/sections/HomeIntro";
import { ReviewSlider } from "@/pages/Home/sections/ReviewSlider";
import { SearchHero } from "@/pages/Home/sections/SearchHero";
import "./HomePage.css";

const FACT_ICONS = [Calendar, LayoutGrid, ShieldCheck, Globe] as const;

const HERO_QUICK_CATEGORIES: [string, string][] = [
  ["Elisa Kit", "ELISA Kits"],
  ["DNA Extraction Kit", "DNA Extraction"],
  ["Horizontal Gel Electrophoresis Equipment", "Electrophoresis"],
  ["UV Transilluminator", "UV Transilluminator"],
];

// The facts stay still: a year or a count ticking up looked wrong ("1870").
function FactValue({ label }: { label: string }) {
  return <b>{label}</b>;
}

export function HomePage() {
  meta(
    "Biotech kits, ELISA kits & lab equipment",
    "Browse biotech kits, ELISA kits, reagents and electrophoresis equipment from Oprl Biosciences, Chennai."
  );
  const reduced = usePrefersReducedMotion();
  const [slide, setSlide] = useState(0);
  const [sweepOnce, setSweepOnce] = useState(true);
  const didLeaveFirstSlide = useRef(false);
  const [starsReady, setStarsReady] = useState(reduced);
  const [stepsIn, setStepsIn] = useState(reduced);
  const stepsRef = useRef<HTMLElement>(null);
  const stepsGridRef = useRef<HTMLDivElement>(null);
  const [lineStyle, setLineStyle] = useState<CSSProperties>({});
  useHomeScrollEffects();

  useEffect(() => {
    if (reduced) {
      setStarsReady(true);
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
  return (
    <>
      <HomeIntro />
      <div className="m-scroll-progress" aria-hidden="true" />
      <main>
        <section className="hero home-hero">
          <HeroCarousel onChange={handleSlideChange} />
          <MoleculeField />
          <div className="wrap hero-center">
            <div className="eyebrow">
              <span />
              CHENNAI · INDIA · EST. 2012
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
              <div className="hero-quick-links" aria-label="Popular product categories">
                {HERO_QUICK_CATEGORIES.map(([catName, label]) => (
                  <Link key={catName} href={catPath(catName)} className="hero-quick-pill">
                    {label}
                  </Link>
                ))}
              </div>
            </div>
            <div className="hero-note hero-rise hero-rise-3">
              <FlaskConical size={15} /> Browse the catalogue. Ask us for a
              quote.
            </div>
          </div>
        </section>
        <section className="facts wrap home-facts">
          {facts.map((f, i) => {
            const Icon = FACT_ICONS[i % FACT_ICONS.length];
            return (
              <div className="fact" key={f}>
                <span aria-hidden="true">
                  <Icon size={17} strokeWidth={2.1} />
                </span>
                <FactValue label={f} />
              </div>
            );
          })}
        </section>
        <div className="why-expand-stage">
          <section className="section why-section">
            <div className="wrap">
              <div className="why-panel" data-tint="sky">
                <DotField variant="panel" ambient />
                <div className="why-expand-media" aria-hidden="true">
                  <img
                    src={homeImageSlots.whyOprlShowcase.src || homeImageSlots.whyOprlShowcase.targetPath}
                    alt=""
                    decoding="async"
                  />
                </div>
            <div className="why-top">
              <div className="panel-head">
                <div className="eyebrow">
                  <span />
                  CHENNAI · INDIA · EST. 2012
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
                  <div className="hero-quick-links" aria-label="Popular product categories">
                    {HERO_QUICK_CATEGORIES.map(([catName, label]) => (
                      <Link key={catName} href={catPath(catName)} className="hero-quick-pill">
                        {label}
                      </Link>
                    ))}
                  </div>
                </div>
                <div className="hero-note hero-rise hero-rise-3">
                  <FlaskConical size={15} /> Browse the catalogue. Ask us for a
                  quote.
                </div>
              </div>
            </section>
            <section className="facts wrap home-facts">
              {facts.map((f, i) => {
                const Icon = FACT_ICONS[i % FACT_ICONS.length];
                return (
                  <div className="fact" key={f}>
                    <span aria-hidden="true">
                      <Icon size={17} strokeWidth={2.1} />
                    </span>
                    <FactValue label={f} />
                  </div>
                );
              })}
            </section>
            <section className="section why-section">
              <div className="wrap">
                <div className="why-panel" data-tint="sky">
                  <DotField variant="panel" ambient />
                  <div className="why-top">
                    <div className="panel-head">
                      <div className="eyebrow">
                        <span />
                        WHY OPRL
                      </div>
                      <h2 className="scroll-words">
                        <Words text="Built around your" />
                        <br />
                        <Words text="laboratory needs." start={3} />
                      </h2>
                      <p>
                        Oprl Biosciences supplies research and laboratory products to
                        institutional buyers. The catalogue brings together teaching
                        kits, assay kits, reagents and lab equipment.
                      </p>
                      <Link className="text-link" href="/about">
                        About the company <ArrowRight size={16} />
                      </Link>
                    </div>
                    <div className="why-showcase-wrap">
                      <ImagePlaceholderSlot slot={homeImageSlots.whyOprlShowcase} />
                      <div className="why-trust-pill">
                        <ShieldCheck size={14} aria-hidden="true" />
                        <span>IndiaMART TrustSeal Verified · Est. 2012</span>
                      </div>
                    </div>
                  </div>
                  <div className="why-list">
                    <div>
                      <span aria-hidden="true">
                        <Layers size={19} strokeWidth={2} />
                      </span>
                      <b>Product range</b>
                      <p>
                        46 categories, from molecular biology to electrophoresis
                        equipment.
                      </p>
                    </div>
                    <div>
                      <span aria-hidden="true">
                        <Award size={19} strokeWidth={2} />
                      </span>
                      <b>Made in India</b>
                      <p>
                        Country of origin is shown in product data where supplied.
                      </p>
                    </div>
                    <div>
                      <span aria-hidden="true">
                        <FileText size={19} strokeWidth={2} />
                      </span>
                      <b>Quote-led supply</b>
                      <p>
                        Share the product and requirements to request a quotation.
                      </p>
                    </div>
                  </div>
                </div>
              </div>
            </section>
            {/* Video after Why OPRL: part of the pinned frame, so the category
              sheet only slides over once this video is fully on screen. */}
            <section className="after-why-video" aria-label="Oprl Biosciences film">
              <div className="wrap">
                <video
                  className="after-why-video-media"
                  src="/videos/home-after-why.mp4"
                  autoPlay={
                    typeof window === "undefined" ||
                    !window.matchMedia("(prefers-reduced-motion: reduce)").matches
                  }
                  muted
                  loop
                  playsInline
                  preload="metadata"
                  aria-label="Oprl Biosciences film"
                />
              </div>
              <div>
                <span aria-hidden="true">
                  <Award size={19} strokeWidth={2} />
                </span>
                <b>Made in India</b>
                <p>
                  Country of origin is shown in product data where supplied.
                </p>
              </div>
              <div>
                <span aria-hidden="true">
                  <FileText size={19} strokeWidth={2} />
                </span>
                <b>Quote-led supply</b>
                <p>
                  Share the product and requirements to request a quotation.
                </p>
              </div>
            </div>
              </div>
            </div>
          </section>
        </div>
        {/* Video after Why OPRL pins until Browse by category slides over it. */}
        <div className="why-cat-stack">
        <div className="home-pin">
          <div className="why-dim" aria-hidden="true" />
          <section className="after-why-video" aria-label="Oprl Biosciences film">
            <div className="wrap">
              <video
                className="after-why-video-media"
                src="/videos/home-after-why.mp4"
                autoPlay={
                  typeof window === "undefined" ||
                  !window.matchMedia("(prefers-reduced-motion: reduce)").matches
                }
                muted
                loop
                playsInline
                preload="metadata"
                aria-label="Oprl Biosciences film"
              />
            </div>
          </section>
        </div>
          <HomeCategories />
        </div>
        <section
          ref={stepsRef}
          className={stepsIn ? "section steps-section is-steps-in" : "section steps-section"}
          data-tint="lavender"
        >
          <div className="wrap">
            <div className="panel-head">
              <div className="eyebrow">
                <span />A CLEARER WAY TO SOURCE
              </div>
              <h2 className="scroll-words">
                <Words text="Search. Compare. Connect. Quote." />
              </h2>
            </div>
            <div ref={stepsGridRef} className="steps-grid">
              {[
                [
                  "01",
                  "Search",
                  "Find products by name, category or catalogue number.",
                ],
                [
                  "02",
                  "Compare",
                  "Review the specifications and available product information.",
                ],
                ["03", "Connect", "Tell us your application and requirements."],
                [
                  "04",
                  "Quote",
                  "Request pricing and supply details from our team.",
                ],
              ].map(s => (
                <div className="step" key={s[0]}>
                  <span>{s[0]}</span>
                  <div className="step-circle">
                    <h3>{s[1]}</h3>
                    <p>{s[2]}</p>
                  </div>
                </div>
              ))}
              <div className="steps-line" aria-hidden="true" style={lineStyle} />
            </div>
          </div>
        </section>
        <section className="section wrap open-section featured-open">
          <div className="section-head">
            <div>
              <div className="eyebrow">
                <span />
                SELECTED PRODUCTS
              </div>
              <h2 className="scroll-words">
                <Words text="Featured products" />
              </h2>
            </div>
            <Link className="text-link pill-link" href="/products">
              Browse all products <ArrowRight size={16} />
            </Link>
          </div>
          <FeaturedGallery />
        </section>
        <section className="watch-band">
          <div className="wrap">
            <div className="section-head">
              <div>
                <div className="eyebrow light">
                  <span />
                  WATCH · PRODUCT VIDEOS
                </div>
                <h2 className="scroll-words">
                  <Words text="See selected products" />
                </h2>
              </div>
            </div>
            <div className="video-grid">
              {[
                [
                  "oRfK85gPAVA",
                  "Pro TechEx-Genomic DNA Extraction from Plant Teaching Kit",
                  "/images/video-plant-dna.jpg",
                ],
                [
                  "G-H0NQVkXig",
                  "Pro TechEx-Genomic DNA Extraction from Plant Using CTAB Method Teaching Kit",
                  "/images/video-ctab-dna.jpg",
                ],
                [
                  "n7Z5-mRB_gI",
                  "Pro TechEx-Study of Calf Intestine Alkaline Phosphatase Activity Teaching Kit",
                  "/images/video-alkaline-phosphatase.jpg",
                ],
              ].map(([id, name, thumb]) => (
                <a
                  href={`https://www.youtube.com/watch?v=${id}`}
                  target="_blank"
                  rel="noreferrer"
                  className="video-card"
                  key={id}
                >
                  <div className="video-thumb">
                    <img src={thumb} alt={name} loading="lazy" decoding="async" />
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
        <section className="section wrap open-section review-callout review-open">
          <div className="callout-head">
            <div>
              <div className="rating-big" aria-label="4.9 out of 5">
                <CountUpValue
                  target={4.9}
                  decimals={1}
                  duration={MOTION.reviewCountDuration}
                  ariaLabel="4.9"
                  onComplete={() => setStarsReady(true)}
                />
                <small aria-hidden="true">/5</small>
              </div>
              <div className="eyebrow">
                <span />
                CUSTOMER FEEDBACK
              </div>
              <h2>Rated 4.9 out of 5</h2>
              <p>Ratings from our IndiaMART listing · 40 users</p>
            </div>
            <Link className="button button-outline" href="/reviews">
              Read the reviews <ArrowRight size={16} />
            </Link>
          </div>
          <ReviewSlider starsReady={starsReady} />
        </section>
        <section className="cta-band">
          <div className="wrap cta-content home-cta-card">
            <div>
              <div className="eyebrow light">
                <span />
                TELL US WHAT YOU NEED
              </div>
              <h2 className="scroll-words">
                <Words text="Looking for a product" />
                <br />
                <Words text="or a supply quote?" start={4} />
              </h2>
              <p>Share your requirements with Oprl Biosciences.</p>
            </div>
            <Link className="button button-light" href="/contact#enquiry">
              Request a quote <ArrowRight size={16} />
            </Link>
          </div>
        </section>
      </main>
    </>
  );
}
