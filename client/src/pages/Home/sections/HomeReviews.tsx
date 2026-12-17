import type { CSSProperties } from "react";
import { ArrowRight, BadgeCheck, MapPin, Package, Quote, Star } from "lucide-react";
import { Link } from "wouter";
import { reviewRows } from "@/lib/reviews";
import { CountUpValue } from "@/lib/motion/CountUpValue";
import { MOTION } from "@/lib/motion/tokens";
import "./HomeReviews.css";

type Review = {
  name: string;
  place: string;
  when: string;
  stars: number;
  product: string;
  comment: string;
  liked: string[];
};

const MONTHS: Record<string, string> = {
  january: "Jan", february: "Feb", march: "Mar", april: "Apr", may: "May", june: "Jun",
  july: "Jul", august: "Aug", september: "Sep", october: "Oct", november: "Nov", december: "Dec",
};

/** "27-July-26" → "Jul 2026". */
function shortDate(raw: string): string {
  const [, month, year] = raw.split("-");
  const m = MONTHS[(month || "").toLowerCase()];
  if (!m || !year) return raw;
  return `${m} ${year.length === 2 ? `20${year}` : year}`;
}

const all: Review[] = reviewRows.map(([name, place, when, stars, product, comment, liked]) => ({
  name: name.trim(),
  place: place.trim(),
  when: shortDate(when),
  stars: Number(stars) || 0,
  product: (product || "").trim(),
  comment: (comment || "").trim(),
  liked: (liked || "").split("/").map(s => s.trim()).filter(Boolean),
}));

// Star-only ratings (no product, comment or praise) still count in the totals,
// but would be empty cards, so the strip shows only ratings that say something.
const shown = all.filter(r => r.product || r.comment || r.liked.length);
const rows = [shown.filter((_, i) => i % 2 === 0), shown.filter((_, i) => i % 2 === 1)];

const total = all.length;
const fourPlus = all.filter(r => r.stars >= 4).length;
const fiveStar = all.filter(r => r.stars === 5).length;
const regions = new Set(all.map(r => r.place.split(",").pop()!.trim()).filter(Boolean)).size;

const AVATAR_TONES = ["#1f6fb2", "#0f8a7e", "#c2621a", "#6b4fbb", "#2c7a3f", "#b0365a"];
const tone = (name: string) => AVATAR_TONES[[...name].reduce((a, c) => a + c.charCodeAt(0), 0) % AVATAR_TONES.length];

function Stars({ value, animate }: { value: number; animate?: boolean }) {
  return (
    <span className={`hr-stars${animate ? " hr-stars-animate" : ""}`} aria-label={`${value} out of 5 stars`}>
      {Array.from({ length: 5 }, (_, i) => (
        <Star key={i} aria-hidden="true" className={i < value ? "is-on" : undefined} style={{ "--i": i } as CSSProperties} />
      ))}
    </span>
  );
}

function ReviewCard({ r }: { r: Review }) {
  return (
    <article className="hr-card">
      <header className="hr-card-head">
        <b className="hr-avatar" style={{ background: tone(r.name) }} aria-hidden="true">
          {r.name.charAt(0).toUpperCase()}
        </b>
        <div className="hr-who">
          <span className="hr-name">{r.name}</span>
          <span className="hr-place">
            <MapPin aria-hidden="true" />
            {r.place}
          </span>
        </div>
      </header>
      <div className="hr-rating">
        <Stars value={r.stars} />
        <time>{r.when}</time>
      </div>
      {r.comment && (
        <p className="hr-quote">
          <Quote aria-hidden="true" />
          {r.comment}
        </p>
      )}
      {r.product && (
        <p className="hr-product">
          <Package aria-hidden="true" />
          <span>
            Bought <b>{r.product}</b>
          </span>
        </p>
      )}
      {r.liked.length > 0 && (
        <ul className="hr-liked" aria-label="What they liked">
          {r.liked.map(l => (
            <li key={l}>
              <BadgeCheck aria-hidden="true" />
              {l}
            </li>
          ))}
        </ul>
      )}
    </article>
  );
}

/** One row of cards scrolling sideways; the copy after it makes the loop seamless. */
function Marquee({ items, reverse }: { items: Review[]; reverse?: boolean }) {
  return (
    <div className={`hr-row${reverse ? " hr-row-reverse" : ""}`} style={{ "--hr-dur": `${items.length * 5}s` } as CSSProperties}>
      <div className="hr-track">
        {items.map((r, i) => (
          <ReviewCard key={i} r={r} />
        ))}
        <div className="hr-copy" aria-hidden="true">
          {items.map((r, i) => (
            <ReviewCard key={i} r={r} />
          ))}
        </div>
      </div>
    </div>
  );
}

export function HomeReviews({ starsReady, onCounted }: { starsReady: boolean; onCounted: () => void }) {
  return (
    <section className={`section home-reviews${starsReady ? " is-stars-ready" : ""}`} aria-labelledby="home-reviews-title">
      <div className="wrap hr-top">
        <div className="hr-intro">
          <div className="eyebrow light">
            <span />
            CUSTOMER FEEDBACK
          </div>
          <div className="hr-score-line">
            <div className="hr-score" aria-label="4.9 out of 5">
              <span className="hr-score-num">
                <CountUpValue target={4.9} decimals={1} duration={MOTION.reviewCountDuration} ariaLabel="4.9" onComplete={onCounted} />
              </span>
              <span className="hr-score-of" aria-hidden="true">/5</span>
            </div>
            <div>
              <Stars value={5} animate />
              <h2 id="home-reviews-title">Trusted by labs across India and abroad</h2>
              <p className="hr-sub">Ratings from {total} buyers on our IndiaMART listing.</p>
            </div>
          </div>
        </div>
        <div className="hr-side">
          <dl className="hr-stats">
            <div>
              <dt>{Math.round((fourPlus / total) * 100)}%</dt>
              <dd>rated 4 or 5 stars</dd>
            </div>
            <div>
              <dt>{fiveStar}</dt>
              <dd>five-star ratings</dd>
            </div>
            <div>
              <dt>{regions}</dt>
              <dd>states &amp; countries</dd>
            </div>
          </dl>
          <Link className="button button-outline hr-all" href="/reviews">
            Read all {total} reviews <ArrowRight size={16} />
          </Link>
        </div>
      </div>
      <div className="hr-wall" aria-label="Recent customer ratings">
        <Marquee items={rows[0]} />
        <Marquee items={rows[1]} reverse />
      </div>
    </section>
  );
}
