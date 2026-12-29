import {
  ArrowRight,
  Award,
  Clock,
  FlaskConical,
  Globe,
  Mail,
  MapPin,
  MessageCircle,
  Phone,
  ShieldCheck,
  Star,
} from "lucide-react";
import { Link } from "wouter";
import { ContactForm } from "@/components/ContactForm";
import { PageIntro } from "@/components/PageIntro";
import { phoneHref, siteSettings, whatsappHref } from "@/lib/settings";
import { meta } from "@/lib/meta";
import { ContactMap } from "./ContactMap";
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
          file: "/images/contact-tree.webp",
          ready: true,
          tone: "dark",
          position: "50% 40%",
          mobilePosition: "50% 45%",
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

            {whatsappHref && (
              <a
                className="contact-meta-item"
                href={whatsappHref}
                target="_blank"
                rel="noreferrer"
              >
                <span className="contact-icon-badge" aria-hidden="true">
                  <MessageCircle size={16} />
                </span>
                <div>
                  <small>WhatsApp</small>
                  <strong>{siteSettings.whatsapp}</strong>
                </div>
              </a>
            )}

            {siteSettings.email && (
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
            )}

            <div className="contact-meta-item">
              <span className="contact-icon-badge" aria-hidden="true">
                <Award size={16} />
              </span>
              <div>
                <small>Point of Contact</small>
                <strong>Nagajothi · Manager</strong>
              </div>
            </div>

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
            <h3>Branch Offices</h3>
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

      <ContactMap />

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
