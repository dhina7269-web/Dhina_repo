import { MapPin, MessageCircle, Phone } from "lucide-react";
import { Link } from "wouter";
import { phoneHref, siteSettings } from "@/lib/settings";
import { WORD_H, WORDMARK_GLYPHS } from "@/lib/oprlWordmark";
import "./Footer.css";

export function Footer() {
  return (
    <footer className="footer">
      <div className="wrap footer-grid">
        <div className="footer-about">
          <Link className="footer-brand" href="/">
            <span className="mark">O</span> Oprl Biosciences
          </Link>
          <p>
            Exporter & manufacturer of biotech kits, reagents and laboratory
            equipment from Chennai, India.
          </p>
        </div>
        <div>
          <h4>Catalogue</h4>
          <Link href="/">Home</Link>
          <Link href="/products">All products</Link>
          <Link href="/photos">Photos</Link>
          <Link href="/site-map">Site map</Link>
        </div>
        <div>
          <h4>Company</h4>
          <Link href="/about">About us</Link>
          <Link href="/reviews">Reviews</Link>
          <Link href="/careers">Careers</Link>
          <Link href="/contact">Contact</Link>
          <Link href="/terms">Terms</Link>
          <Link href="/privacy-policy">Privacy</Link>
        </div>
        <div className="footer-contact">
          <h4>Chennai, Tamil Nadu</h4>
          <p className="footer-line">
            <MapPin size={17} aria-hidden="true" />
            <span>
              {siteSettings.address.map((line, i) => (
                <span key={i}>
                  {i > 0 && <br />}
                  {line}
                </span>
              ))}
            </span>
          </p>
          {siteSettings.phone && (
            <a className="footer-line" href={phoneHref}>
              <Phone size={17} aria-hidden="true" />
              <span>{siteSettings.phone}</span>
            </a>
          )}
          <p className="footer-line small">
            <MessageCircle size={17} aria-hidden="true" />
            <span>90% Response Rate</span>
          </p>
        </div>
      </div>
      <div className="wrap footer-word" aria-hidden="true">
        <svg width="0" height="0" className="footer-word-defs">
          <defs>
            <linearGradient id="footer-word-fill" x1="0" y1="0" x2="0" y2="1">
              <stop offset="0" stopColor="#fff" />
              <stop offset="1" stopColor="#fff" stopOpacity=".55" />
            </linearGradient>
          </defs>
        </svg>
        {WORDMARK_GLYPHS.map((g, i) => (
          <svg key={i} viewBox={`0 -1.5 ${g.w} ${WORD_H + 3}`} style={{ aspectRatio: `${g.w} / ${WORD_H + 3}` }}>
            <path
              d={g.path}
              fill="url(#footer-word-fill)"
              fillRule={g.evenOdd ? "evenodd" : undefined}
            />
          </svg>
        ))}
      </div>
      <div className="wrap footer-bottom">
        <span>© Oprl Biosciences Pvt. Ltd.</span>
        <span>Trading as Orange · Made in India</span>
      </div>
    </footer>
  );
}
