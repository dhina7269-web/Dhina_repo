import { ArrowUpRight, MapPin, Phone } from "lucide-react";
import { Link } from "wouter";
import { OprlWordmark } from "@/components/OprlWordmark";
import { phoneHref, siteSettings } from "@/lib/settings";
import "./Footer.css";

const CATALOGUE = [
  ["/", "Home"],
  ["/products", "All products"],
  ["/photos", "Photos"],
  ["/site-map", "Site map"],
] as const;

const COMPANY = [
  ["/about", "About us"],
  ["/reviews", "Reviews"],
  ["/careers", "Careers"],
  ["/contact", "Contact"],
] as const;

export function Footer() {
  const year = new Date().getFullYear();
  return (
    <footer className="footer site-footer">
      <div className="wrap sf-top">
        <div className="sf-brand">
          <Link href="/" className="sf-logo" aria-label="Oprl Biosciences home">
            <OprlWordmark className="sf-word" title="OPRL" />
            <span className="sf-sub">BIOSCIENCES</span>
          </Link>
          <p>Exporter &amp; manufacturer of biotech kits, reagents and laboratory equipment from Chennai, India.</p>
        </div>

        <nav className="sf-col" aria-label="Catalogue">
          <h4>Catalogue</h4>
          {CATALOGUE.map(([href, label]) => (
            <Link key={href} href={href}>{label}</Link>
          ))}
        </nav>

        <nav className="sf-col" aria-label="Company">
          <h4>Company</h4>
          {COMPANY.map(([href, label]) => (
            <Link key={href} href={href}>{label}</Link>
          ))}
        </nav>

        <div className="sf-col sf-contact">
          <h4>Get in touch</h4>
          <p className="sf-line">
            <MapPin aria-hidden="true" />
            <span>
              {siteSettings.address.map((line, i) => (
                <span key={i}>
                  {i > 0 && <br />}
                  {line}
                </span>
              ))}
            </span>
          </p>
          {phoneHref && (
            <a className="sf-line sf-phone" href={phoneHref}>
              <Phone aria-hidden="true" />
              <span>{siteSettings.phone || siteSettings.phoneIntl}</span>
            </a>
          )}
          <span className="sf-rate">90% response rate</span>
          <Link className="sf-quote" href="/contact#enquiry">
            Request a quote <ArrowUpRight size={15} />
          </Link>
        </div>
      </div>

      <div className="wrap sf-bottom">
        <span>© {year} Oprl Biosciences Pvt. Ltd. · Trading as Orange · Made in India</span>
        <span className="sf-legal">
          <Link href="/terms">Terms</Link>
          <Link href="/privacy-policy">Privacy</Link>
        </span>
      </div>

    </footer>
  );
}
