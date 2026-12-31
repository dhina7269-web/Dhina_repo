import { useEffect, useRef } from "react";
import { Clock, Mail, MapPin, MessageCircle, Phone } from "lucide-react";
import { Link } from "wouter";
import { phoneHref, shows, siteSettings, whatsappHref } from "@/lib/settings";
import { WORD_H, WORDMARK_GLYPHS } from "@/lib/oprlWordmark";
import "./Footer.css";

/* Looping blue-field video behind the footer. It loads only when the footer
   comes near the screen, uses the smaller file on phones and stays a still
   image for people who prefer reduced motion. */
const FOOTER_VIDEO_RATE = 0.65;

function FooterVideo() {
  const ref = useRef<HTMLVideoElement>(null);
  useEffect(() => {
    const video = ref.current;
    if (!video) return;
    if (window.matchMedia("(prefers-reduced-motion: reduce)").matches) return;
    const applyRate = () => {
      video.defaultPlaybackRate = FOOTER_VIDEO_RATE;
      video.playbackRate = FOOTER_VIDEO_RATE;
    };
    applyRate();
    video.addEventListener("loadedmetadata", applyRate);
    const io = new IntersectionObserver(
      ([entry]) => {
        if (entry.isIntersecting) {
          if (!video.src) {
            video.src = window.matchMedia("(max-width: 640px)").matches
              ? "/videos/blue-field-mobile.mp4"
              : "/videos/blue-field.mp4";
          }
          applyRate();
          video.play().catch(() => {});
        } else if (video.src) {
          video.pause();
        }
      },
      { rootMargin: "300px 0px" },
    );
    io.observe(video);
    return () => {
      video.removeEventListener("loadedmetadata", applyRate);
      io.disconnect();
    };
  }, []);
  return (
    <video
      ref={ref}
      className="footer-video"
      poster="/images/blue-field-poster.jpg"
      muted
      loop
      playsInline
      preload="none"
      aria-hidden="true"
      tabIndex={-1}
    />
  );
}

export function Footer() {
  return (
    <footer className="footer">
      <FooterVideo />
      <div className="footer-video-shade" aria-hidden="true" />
      <div className="wrap footer-grid">
        <div className="footer-about">
          <Link className="footer-brand" href="/">
            <img src="/images/oprl-logo.png" alt="" width={48} height={48} loading="lazy" /> Oprl Biosciences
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
          {shows("track") && <Link href="/track">Track your request</Link>}
        </div>
        <div>
          <h4>Company</h4>
          <Link href="/about">About us</Link>
          <Link href="/reviews">Reviews</Link>
          <Link href="/careers">Careers</Link>
          <Link href="/contact">Contact</Link>
          <Link href="/terms">Terms & Privacy</Link>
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
          {whatsappHref && (
            <a className="footer-line" href={whatsappHref} target="_blank" rel="noreferrer">
              <MessageCircle size={17} aria-hidden="true" />
              <span>WhatsApp {siteSettings.whatsapp}</span>
            </a>
          )}
          {siteSettings.email && (
            <a className="footer-line" href={`mailto:${siteSettings.email}`}>
              <Mail size={17} aria-hidden="true" />
              <span>{siteSettings.email}</span>
            </a>
          )}
          <p className="footer-line small">
            <Clock size={17} aria-hidden="true" />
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
