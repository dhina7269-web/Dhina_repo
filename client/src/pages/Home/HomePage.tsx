import {
  ArrowRight,
  ArrowUpRight,
  FlaskConical,
  Play,
} from "lucide-react";
import { Link } from "wouter";
import { useState } from "react";
import { HeroCarousel, heroSlides } from "@/components/HeroCarousel";
import { ImagePlaceholderSlot } from "@/components/ImagePlaceholderSlot";
import { Words } from "@/components/Words";
import { DotField, MoleculeField } from "@/lib/dotField";
import { meta } from "@/lib/meta";
import { facts } from "@/lib/site";
import { homeImageSlots } from "@/pages/Home/homeData";
import { FeaturedGallery } from "@/pages/Home/sections/FeaturedGallery";
import { HomeCategories } from "@/pages/Home/sections/HomeCategories";
import { LiveVideo } from "@/pages/Home/sections/LiveVideo";
import { ReviewSlider } from "@/pages/Home/sections/ReviewSlider";
import { SearchHero } from "@/pages/Home/sections/SearchHero";
import "./HomePage.css";

export function HomePage() {
  meta(
    "Biotech kits, ELISA kits & lab equipment",
    "Browse biotech kits, ELISA kits, reagents and electrophoresis equipment from Oprl Biosciences, Chennai."
  );
  const [slide, setSlide] = useState(0);
  const copy = heroSlides[slide];
  const titleWords = copy.title.split(" ").length;
  return (
    <>
      <main>
        <section className="hero home-hero">
          <HeroCarousel onChange={setSlide} />
          <MoleculeField />
          <div className="wrap hero-center">
            <div className="eyebrow">
              <span />
              CHENNAI · INDIA · EST. 2012
            </div>
            <h1 key={`h-${slide}`}>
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
            <div className="hero-note hero-rise hero-rise-3">
              <FlaskConical size={15} /> Browse the catalogue. Ask us for a
              quote.
            </div>
          </div>
        </section>
        <section className="facts wrap home-facts">
          {facts.map((f, i) => (
            <div className="fact" key={f}>
              <span>0{i + 1}</span>
              <b>{f}</b>
            </div>
          ))}
        </section>
        <section className="section wrap">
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
              <ImagePlaceholderSlot slot={homeImageSlots.whyOprlShowcase} />
            </div>
            <div className="why-list">
              <div>
                <span>01</span>
                <b>Product range</b>
                <p>
                  46 categories, from molecular biology to electrophoresis
                  equipment.
                </p>
              </div>
              <div>
                <span>02</span>
                <b>Made in India</b>
                <p>
                  Country of origin is shown in product data where supplied.
                </p>
              </div>
              <div>
                <span>03</span>
                <b>Quote-led supply</b>
                <p>
                  Share the product and requirements to request a quotation.
                </p>
              </div>
            </div>
          </div>
        </section>
        <HomeCategories />
        <section className="welcome-video-section open-band">
          <div className="welcome-media welcome-video">
            <video
              src="/videos/home-welcome.mp4"
              poster="/videos/home-welcome-poster.webp"
              autoPlay={
                typeof window === "undefined" ||
                !window.matchMedia("(prefers-reduced-motion: reduce)").matches
              }
              muted
              loop
              playsInline
              preload="metadata"
              aria-label="Orange, Oprl Biosciences: reliable, ready, built for real labs"
            />
          </div>
        </section>
        <section className="section steps-section" data-tint="lavender">
          <div className="wrap">
            <div className="panel-head">
              <div className="eyebrow">
                <span />A CLEARER WAY TO SOURCE
              </div>
              <h2 className="scroll-words">
                <Words text="Search. Compare. Connect. Quote." />
              </h2>
            </div>
            <div className="steps-grid">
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
          <LiveVideo />
          </div>
        </section>
        <section className="section wrap open-section review-callout review-open">
          <div className="callout-head">
            <div>
              <div className="rating-big" aria-hidden="true">
                4.9<small>/5</small>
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
          <ReviewSlider />
        </section>
        <section className="cta-band">
          <div className="wrap cta-content">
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
