import { Link } from "wouter";
import { phoneHref, siteSettings } from "@/lib/settings";
import "./Footer.css";

export function Footer() {
  return (
    <footer className="footer">
      <div className="wrap footer-grid">
        <div>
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
        <div>
          <h4>Chennai, Tamil Nadu</h4>
          <p>
            {siteSettings.address.map((line, i) => (
              <span key={i}>
                {i > 0 && <br />}
                {line}
              </span>
            ))}
          </p>
          {siteSettings.phone && (
            <a href={phoneHref}>{siteSettings.phone}</a>
          )}
          <p className="small">90% Response Rate</p>
        </div>
      </div>
      <div className="wrap footer-bottom">
        <span>© Oprl Biosciences Pvt. Ltd.</span>
        <span>Trading as Orange · Made in India</span>
      </div>
    </footer>
  );
}
