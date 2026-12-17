import {
  ArrowRight,
  ArrowUpRight,
  Award,
  Clock,
  FlaskConical,
  Globe,
  Mail,
  MapPin,
  Phone,
  ShieldCheck,
  Star,
} from "lucide-react";
import { Link } from "wouter";
import { ContactForm } from "@/components/ContactForm";
import { PageIntro } from "@/components/PageIntro";
import { phoneHref, siteSettings } from "@/lib/settings";
import { meta } from "@/lib/meta";
import "./ContactPage.css";

const CREDENTIALS = [
  { icon: ShieldCheck, label: "IndiaMART TrustSeal" },
  { icon: Star, label: "4.9★ Rated (40 Users)" },
  { icon: Clock, label: "90% Response Rate" },
  { icon: FlaskConical, label: "554 Lab Products" },
  { icon: Globe, label: "Up to 20% Exports" },
] as const;

export function ContactPage() {
  meta(
    "Contact",
    "Contact Oprl Biosciences in Chennai to request a product quotation or share requirements."
  );

  const quotedProduct =
    typeof window !== "undefined"
      ? new URLSearchParams(window.location.search).get("product")
      : null;

  return (
    <main className="contact-page">
      <PageIntro
        fx="ripples"
        eyebrow="CONTACT"
        title="Tell us what you are looking for."
        body="Contact Oprl Biosciences for product information and quotation requests."
        banner={{
          file: "/images/contact-hero.webp",
          ready: true,
          position: "68% 48%",
          mobilePosition: "74% 48%",
        }}
      />

      <section className="wrap contact-layout">
        <div className="contact-info">
          <div className="contact-pill-accent">Our Office</div>
          <h2>Need product information? Get in touch.</h2>
          <p className="contact-intro-copy">
            Contact Oprl Biosciences Pvt. Ltd. in Chennai for specifications,
            bulk institutional pricing and formal quotations.
          </p>

          <div className="contact-meta-grid">
            {siteSettings.phone && (
              <a className="contact-meta-item" href={phoneHref}>
                <span className="contact-icon-badge" aria-hidden="true">
                  <Phone size={16} />
                </span>
                <div>
                  <small>Phone Number</small>
                  <strong>{siteSettings.phone}</strong>
                </div>
              </a>
            )}

            {siteSettings.email ? (
              <a
                className="contact-meta-item"
                href={`mailto:${siteSettings.email}`}
              >
                <span className="contact-icon-badge" aria-hidden="true">
                  <Mail size={16} />
                </span>
                <div>
                  <small>Email Address</small>
                  <strong>{siteSettings.email}</strong>
                </div>
              </a>
            ) : (
              <div className="contact-meta-item">
                <span className="contact-icon-badge" aria-hidden="true">
                  <Award size={16} />
                </span>
                <div>
                  <small>Point of Contact</small>
                  <strong>Nagajothi · Manager</strong>
                </div>
              </div>
            )}

            <div className="contact-meta-item is-wide">
              <span className="contact-icon-badge" aria-hidden="true">
                <MapPin size={16} />
              </span>
              <div>
                <small>Main Office Location · 90% Response Rate</small>
                <strong>
                  {siteSettings.address.map((line, i) => (
                    <span key={i}>
                      {i > 0 && " "}
                      {line}
                    </span>
                  ))}
                </strong>
              </div>
            </div>
          </div>

          <div className="other-contacts">
            <h3>Branch & Registered Offices</h3>
            <div className="other-contacts-list">
              <div className="office-card">
                <div className="office-card-head">
                  <b>Branch Office</b>
                  <span>Vijay</span>
                </div>
                <p>29A, Drowpathy Amman Koil Street, Madipakkam, India</p>
              </div>
              <div className="office-card">
                <div className="office-card-head">
                  <b>Branch Office</b>
                  <span>Vijay</span>
                </div>
                <p>
                  25, Mas Castle, Drowpathy amman Koil street, Ullagaram,
                  Chennai, India
                </p>
              </div>
              <div className="office-card is-wide">
                <div className="office-card-head">
                  <b>Regd. Office</b>
                </div>
                <p>
                  Plot No 3, Door No 3/5, 3rd cross street, Vigneshwara Nagar,
                  Ullagaram, Madipakkam, Chennai-600091, India
                </p>
              </div>
            </div>
          </div>
        </div>

        <div className="contact-form-panel">
          <div className="contact-pill-light">Get in touch</div>
          <h2>Send enquiry</h2>
          <p>
            Share your requirements below and our Chennai team will respond
            with technical details and formal pricing.
          </p>
          {quotedProduct && (
            <div className="contact-quoted-banner">
              <FlaskConical size={15} aria-hidden="true" />
              <span>
                Enquiring for: <strong>{quotedProduct}</strong>
              </span>
            </div>
          )}
          <div className="quote-hint-pills" aria-label="Helpful quote details">
            <span>Product name</span>
            <span>Specifications</span>
            <span>Application / Usage</span>
            <span>Order quantity</span>
          </div>
          <ContactForm />
        </div>
      </section>

      <section
        className="wrap contact-trust-strip"
        aria-label="Company credentials"
      >
        <div className="trust-lead">
          <b>Trusted since 2012</b>
          <span>46 laboratory categories</span>
        </div>
        <div className="trust-items">
          {CREDENTIALS.map(item => {
            const Icon = item.icon;
            return (
              <div className="trust-item" key={item.label}>
                <Icon size={17} aria-hidden="true" />
                <span>{item.label}</span>
              </div>
            );
          })}
        </div>
      </section>

      <section
        className="contact-map-band"
        aria-label="Office location in Madipakkam, Chennai"
      >
        <svg
          className="contact-map-art"
          viewBox="0 0 1440 360"
          preserveAspectRatio="xMidYMid slice"
          aria-hidden="true"
        >
          <rect width="1440" height="360" fill="#eef2f6" />
          {/* Park & water zones */}
          <path d="M980 0 H1220 L1180 120 H940 Z" fill="#e2ebdf" opacity="0.65" />
          <path d="M0 240 Q260 220 420 360 H0 Z" fill="#e2ebdf" opacity="0.55" />
          <path d="M1260 190 Q1350 250 1440 240 V360 H1180 Z" fill="#dbe6f2" opacity="0.7" />
          {/* Secondary urban block grid */}
          <g stroke="#e0e6ed" strokeWidth="2.5" fill="none">
            <path d="M80 0 V360 M210 0 V360 M340 0 V360 M490 0 V360 M630 0 V360 M820 0 V360 M960 0 V360 M1120 0 V360 M1290 0 V360" />
            <path d="M0 48 H1440 M0 118 H1440 M0 196 H1440 M0 278 H1440" />
          </g>
          {/* Major Chennai / Madipakkam corridors */}
          <g stroke="#d2dbe5" strokeWidth="9" strokeLinecap="round" fill="none">
            <path d="M-20 82 C340 94 640 148 920 178 C1150 202 1320 174 1460 156" />
            <path d="M560 -20 L685 182 L755 380" />
            <path d="M980 -20 L860 198 L720 380" />
            <path d="M220 380 L430 164 L540 -20" />
          </g>
          <g stroke="#ffffff" strokeWidth="4" strokeLinecap="round" fill="none" opacity="0.85">
            <path d="M-20 82 C340 94 640 148 920 178 C1150 202 1320 174 1460 156" />
            <path d="M560 -20 L685 182 L755 380" />
            <path d="M980 -20 L860 198 L720 380" />
          </g>
          {/* Subtle district & road labels */}
          <g fill="#7c8a99" fontFamily="Plus Jakarta Sans, sans-serif" fontSize="12" fontWeight="600" letterSpacing="0.04em">
            <text x="580" y="72">ULLAGARAM</text>
            <text x="895" y="128">VELACHERY MAIN RD</text>
            <text x="795" y="252">MADIPAKKAM</text>
            <text x="415" y="218">INNER RING RD</text>
            <text x="1085" y="295">PALLIKARANAI</text>
          </g>
        </svg>

        <a
          className="contact-map-pin"
          href="https://www.google.com/maps?q=12.9703,80.18997"
          target="_blank"
          rel="noreferrer"
          aria-label="Open Oprl Biosciences Madipakkam location in Google Maps"
        >
          <span className="contact-pin-pulse" aria-hidden="true" />
          <span className="contact-pin-dot" aria-hidden="true">
            <MapPin size={18} />
          </span>
          <span className="contact-pin-label">Oprl Biosciences · Vigneshwara Nagar</span>
        </a>

        <div className="wrap contact-map-overlay">
          <div className="contact-map-card">
            <div className="contact-map-head">
              <strong>Oprl Biosciences Pvt. Ltd.</strong>
              <span className="contact-map-rating">4.9 ★ · Verified</span>
            </div>
            <p>
              2nd, 3/5, 3rd Cross Street, Vigneshwara Nagar, Ullagaram,
              Madipakkam, Chennai – 600091
            </p>
            <div className="contact-map-foot">
              <span>12.9703, 80.18997</span>
              <a
                href="https://www.google.com/maps?q=12.9703,80.18997"
                target="_blank"
                rel="noreferrer"
              >
                Open Google Maps <ArrowUpRight size={15} />
              </a>
            </div>
          </div>
        </div>
      </section>

      <section
        className="contact-support-band"
        aria-label="Direct laboratory supply support"
      >
        <div className="wrap contact-support-inner">
          <div>
            <h2>Need urgent lab pricing or bulk supply support?</h2>
            <p>
              Browse our 554 products across 46 categories or call our Chennai
              desk directly.
            </p>
          </div>
          <div className="contact-support-actions">
            {siteSettings.phone && (
              <a className="button contact-support-call" href={phoneHref}>
                Call {siteSettings.phone}
              </a>
            )}
            <Link className="button contact-support-cta" href="/products">
              Explore catalogue <ArrowRight size={16} />
            </Link>
          </div>
        </div>
      </section>
    </main>
  );
}
