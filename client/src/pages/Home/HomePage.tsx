import {
  ArrowRight,
  ArrowUpRight,
  Check,
  FlaskConical,
  Play,
} from "lucide-react";
import { Link } from "wouter";
import { HeroCarousel } from "@/components/HeroCarousel";
import { ImagePlaceholderSlot } from "@/components/ImagePlaceholderSlot";
import { Words } from "@/components/Words";
import { DotField, MoleculeField } from "@/lib/dotField";
import { meta } from "@/lib/meta";
import { facts } from "@/lib/site";
import { homeImageSlots } from "@/pages/Home/homeData";
import { FeaturedGallery } from "@/pages/Home/sections/FeaturedGallery";
import { HomeCategories } from "@/pages/Home/sections/HomeCategories";
import { ReviewSlider } from "@/pages/Home/sections/ReviewSlider";
import { SearchHero } from "@/pages/Home/sections/SearchHero";
import "./HomePage.css";

export function HomePage() {
  meta(
    "Biotech kits, ELISA kits & lab equipment",
    "Browse biotech kits, ELISA kits, reagents and electrophoresis equipment from Oprl Biosciences, Chennai."
  );
  return (
    <>
      <main>
        <section className="hero home-hero">
          <HeroCarousel />
          <MoleculeField />
          <div className="wrap hero-center">
            <div className="eyebrow">
              <span />
              CHENNAI · INDIA · EST. 2012
            </div>
            <h1>
              <Words text="Tools for the work behind every" />{" "}
              <em>
                <Words text="discovery." start={6} />
              </em>
            </h1>
            <p className="hero-rise">
              Biotech kits, ELISA kits, reagents and laboratory equipment for
              research and institutional teams.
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
        <section className="section wrap section-card" data-tint="peach">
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
        <section className="section wrap welcome-panel">
          <div className="welcome-copy">
            <div className="eyebrow">
              <span />
              WELCOME
            </div>
            <h2 className="scroll-words">
              <Words text="Welcome to" />
              <br />
              <Words text="Oprl Biosciences Pvt. Ltd." start={2} />
            </h2>
            <p>
              Since our inception in the year <b>2012</b>, we <b>"Orange"</b>,
              have made our identity as a finest most manufacturer, supplier and
              retailer of Industrial Equipment. The offered range is made from
              the finest raw components and includes{" "}
              <b>Horizontal and vertical Electrophoresis System</b>,{" "}
              <b>Electrophoresis Power Supply</b> (programmable &amp; Digital),{" "}
              <b>Blotting Apparatus</b>, and <b>Teaching kits</b> like{" "}
              <b>
                Molecular biology Teaching kits, Immunology teaching kits,
                Extraction kits, Labware
              </b>
              .
            </p>
            <p className="welcome-lead-sub">
              There is great demand for our products in the market sphere
              because of their precise quality standards. We work in abidance to
              the set industry norms &amp; guidelines which helps us to maintain
              supreme level of quality in our provided facilities. These
              products are widely acclaimed for the commendable functionality
              and superior service life.
            </p>
            <details className="welcome-more">
              <summary>Read the full introduction</summary>
              <p>
                For the attainment of our organization goals & objectives, we
                provide the best facilities to our customers. We have an
                advanced state-of-the-art infrastructural facility that is
                parted into several small units. Additionally, we work to
                provide full customer satisfaction for that we have enabled
                better management operations in our business facility. Also,
                with the help of experts we manage this facility in a supreme
                most manner. In addition to this, we regularly upgraded the
                entire infrastructure facility as per the latest industry norms.
              </p>
            </details>
            <Link className="text-link pill-link" href="/about">
              more... <ArrowRight size={16} />
            </Link>
          </div>
          <div className="welcome-facts">
            <dl>
              <div>
                <dt>Nature of Business</dt>
                <dd>Manufacturer</dd>
              </div>
              <div>
                <dt>Total Number of Employees</dt>
                <dd>11 to 25 People</dd>
              </div>
              <div>
                <dt>GST Registration Date</dt>
                <dd>28-01-2019</dd>
              </div>
              <div>
                <dt>Legal Status of Firm</dt>
                <dd>Limited Company</dd>
              </div>
              <div>
                <dt>Annual Turnover</dt>
                <dd>40 L - 1.5 Cr</dd>
              </div>
              <div>
                <dt>Import Export Code (IEC)</dt>
                <dd>AACCO7364A</dd>
              </div>
              <div>
                <dt>GST No.</dt>
                <dd>33AACCO7364A1ZS</dd>
              </div>
              <div>
                <dt>CIN No.</dt>
                <dd>U29100TN2018PTC123374</dd>
              </div>
            </dl>
            <div className="welcome-badges">
              <span>
                <Check size={15} /> IndiaMART TrustSeal Verified
              </span>
              <span>
                <Check size={15} /> Payment Protected
              </span>
            </div>
          </div>
          <div className="welcome-media">
            <ImagePlaceholderSlot slot={homeImageSlots.welcomeFacilityMain} />
            <ImagePlaceholderSlot slot={homeImageSlots.welcomeQualityLab} />
          </div>
        </section>
        <section className="section wrap section-card" data-tint="aqua">
          <div className="section-head">
            <div>
              <div className="eyebrow">
                <span />
                PRODUCT VIDEOS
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
        </section>
        <section className="section wrap review-callout">
          <div className="callout-head">
            <div>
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
