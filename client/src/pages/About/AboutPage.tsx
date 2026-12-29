import {
  ArrowRight,
  BadgeCheck,
  Building,
  Building2,
  CreditCard,
  DoorOpen,
  Factory,
  Gauge,
  Globe,
  Hammer,
  Handshake,
  HardHat,
  Landmark,
  Layers,
  type LucideIcon,
  MapPin,
  Megaphone,
  Ruler,
  ShieldCheck,
  Truck,
  UserRound,
  Users,
  Wrench,
  Zap,
} from "lucide-react";
import { Link } from "wouter";
import { PageIntro } from "@/components/PageIntro";
import { WelcomeSection } from "@/components/WelcomeSection";
import { meta } from "@/lib/meta";
import { useAboutParallax } from "@/lib/motion/useAboutParallax";
import "./AboutPage.css";

const qualities: [string, LucideIcon][] = [
  ["Durability", ShieldCheck],
  ["Efficiency", Gauge],
  ["Reliability", BadgeCheck],
  ["Resistance", Layers],
  ["Performance", Zap],
];

const team: [string, LucideIcon][] = [
  ["Engineers", HardHat],
  ["Technicians", Wrench],
  ["Laborers", Hammer],
  ["Marketing staff", Megaphone],
  ["Sales staff", Handshake],
  ["Production unit", Factory],
];

export function AboutPage() {
  useAboutParallax();
  meta(
    "About",
    "Company profile, facilities, quality assurance and manufacturing information for Oprl Biosciences Pvt. Ltd."
  );
  const profile: [string, string, LucideIcon][] = [
    ["Additional business", "Factory / Manufacturing", Factory],
    ["Company CEO", "Nagajothi Jothi", UserRound],
    [
      "Registered address",
      "Plot No. 3, Door No 3/5, 3rd Cross Street, Vigneshwara Nagar, Ullagaram, Madipakkam, Chennai – 600091, Tamil Nadu, India",
      MapPin,
    ],
    ["GST partners", "Narayanasamy Raguraman, Saravanakumar", Users],
    ["Export percentage", "Up to 20%", Globe],
    ["Location type", "Urban", Building2],
    ["Building infrastructure", "Permanent", Building],
    ["Size of premises", "3,000 square feet", Ruler],
    ["Space around", "Front porch", DoorOpen],
    ["Banker", "ICICI Bank, Canara Bank", Landmark],
    [
      "Payment mode",
      "RTGS, Wire Transfer, Online, DD, Cheque, Credit Card, Cash, Bank Transfer, Pay Order",
      CreditCard,
    ],
    ["Shipment mode", "By Road, By Air", Truck],
  ];
  return (
    <main className="has-about">
      <PageIntro
        fx="molecules"
        eyebrow="ABOUT OPRL"
        title="Products for laboratory work, from Chennai."
        body="Oprl Biosciences Pvt. Ltd. trades as Orange and supplies biotech kits, teaching kits, reagents and laboratory equipment."
      />
      <section className="wrap about-lead about-story">
        <div className="about-head">
          <div className="eyebrow">
            <span />
            COMPANY PROFILE
          </div>
          <h2>Introduction & Profiles</h2>
        </div>
        <div className="about-story-grid">
          <div className="about-story-copy">
            <p>
              Orange was established in <b>2012</b> to manufacture, supply and
              retail industrial and laboratory equipment. Every product is tested
              for performance and reliability before it reaches the market.
            </p>
            <p>
              Our team checks raw materials on arrival and inspects every
              finished product, and we take on bulk orders with dependable
              delivery times. The company is led by <b>Mr. Vijay</b>, who is also
              its public face.
            </p>
            <Link className="button" href="/contact">
              Contact Oprl <ArrowRight size={16} />
            </Link>
          </div>
          <div className="about-pills">
            <img src="/images/about-lab-1.webp" alt="OPRL Biosciences automated laboratory corridor" loading="lazy" />
            <img src="/images/about-lab-2.webp" alt="OPRL Biosciences reagent tubes and optical microscope" loading="lazy" />
            <img src="/images/about-lab-3.webp" alt="OPRL Biosciences analytical laboratory workbench" loading="lazy" />
          </div>
        </div>
      </section>
      <section className="about-values">
        <div className="wrap">
          <div className="about-head">
            <div className="eyebrow">
              <span />
              QUALITY & INFRASTRUCTURE
            </div>
            <h2>How we work</h2>
          </div>
          <ul className="about-values-band">
            {qualities.map(([label, Icon]) => (
              <li key={label}>
                <Icon size={26} strokeWidth={1.8} aria-hidden="true" />
                {label}
              </li>
            ))}
          </ul>
          <div className="about-values-card">
            <article>
              <h3>
                <ShieldCheck size={22} aria-hidden="true" /> Quality Assurance
              </h3>
              <p>
                We use quality raw materials and modern machinery, so our
                equipment is precise and built to last.
              </p>
            </article>
            <article>
              <h3>
                <BadgeCheck size={22} aria-hidden="true" /> Why Us?
              </h3>
              <p>
                We follow industry norms across our whole range, so our products
                work well and have a long service life.
              </p>
              <ul className="about-points">
                <li>Real-time experience</li>
                <li>Talented employees</li>
                <li>Potential to meet bulk orders</li>
                <li>Wide distribution network</li>
                <li>Transparent business policies</li>
                <li>Competitive prices</li>
              </ul>
            </article>
          </div>
        </div>
      </section>
      <section className="section wrap about-team">
        <div className="about-head">
          <h2>Our Team</h2>
          <p>
            Our engineers, technicians and production, sales and marketing
            staff are recruited for their skills and work in focused units,
            so orders are made to a high standard and on time.
          </p>
        </div>
        <ul className="about-team-grid">
          {team.map(([label, Icon]) => (
            <li key={label}>
              <span className="about-avatar">
                <Icon size={34} strokeWidth={1.6} aria-hidden="true" />
              </span>
              <b>{label}</b>
            </li>
          ))}
        </ul>
      </section>
      <section className="wrap about-infra">
        <article className="about-card">
          <h3>Infrastructure & Team</h3>
          <p>
            Experienced sourcing agents connect us with established makers of
            electrophoresis systems, power supplies, gel units and blotting
            systems that meet international quality standards, at fair
            prices and on time.
          </p>
        </article>
        <article className="about-card">
          <h3>Manufacturing Process</h3>
          <p>
            We manufacture <b>electrophoresis units</b> and{" "}
            <b>power supplies</b>, <b>UV transilluminators</b>, blotting
            apparatus, <b>teaching kits</b> (molecular biology, immunology
            and microbiology), <b>buffers</b>, <b>reagents</b>,{" "}
            <b>enzymes</b>, and DNA and protein markers.
          </p>
        </article>
        <p className="about-note">
          <b>Terms & Conditions:</b> No drug is sold without a valid
          prescription.
        </p>
      </section>
      <WelcomeSection />
      <section className="section about-profile">
        <div className="wrap">
          <div className="about-head">
            <div className="eyebrow">
              <span />
              COMPANY DETAILS
            </div>
            <h2>Company profile</h2>
          </div>
          <ul className="about-facts">
            {profile.map(([k, v, Icon]) => (
              <li key={k}>
                <span className="about-fact-icon">
                  <Icon size={20} strokeWidth={1.8} aria-hidden="true" />
                </span>
                <span className="about-fact-text">
                  <span>{k}</span>
                  <b>{v}</b>
                </span>
              </li>
            ))}
          </ul>
        </div>
      </section>
      <section className="section cta-band">
        <div className="wrap cta-content">
          <div>
            <div className="eyebrow light">
              <span />
              CONTACT OUR TEAM
            </div>
            <h2>
              Discuss a product
              <br />
              or quotation.
            </h2>
          </div>
          <Link className="button button-light" href="/contact">
            Contact Oprl <ArrowRight size={16} />
          </Link>
        </div>
      </section>
    </main>
  );
}
