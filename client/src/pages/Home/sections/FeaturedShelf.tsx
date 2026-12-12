import { useRef } from "react";
import { Link } from "wouter";
import { ArrowLeft, ArrowRight } from "lucide-react";
import type { FeaturedItem } from "@/components/FeaturedSpotlight";

/**
 * Featured products as one sideways shelf: every product in a row of
 * cards that scrolls and snaps; the arrows move it by one screenful.
 * Card proportions follow the golden ratio (see HomePage.css).
 */
export function FeaturedShelf({
  items,
  label,
}: {
  items: FeaturedItem[];
  label: string;
}) {
  const track = useRef<HTMLDivElement>(null);
  const move = (dir: 1 | -1) => {
    const el = track.current;
    if (!el) return;
    const reduce = window.matchMedia("(prefers-reduced-motion: reduce)").matches;
    el.scrollBy({ left: dir * el.clientWidth * 0.9, behavior: reduce ? "auto" : "smooth" });
  };
  if (!items.length) return null;

  return (
    <div className="shelf" role="region" aria-label={label}>
      <div className="shelf-track" ref={track} tabIndex={0}>
        {items.map(item => (
          <article className="product-card shelf-card" key={item.key}>
            <Link href={item.href} className="shelf-visual">
              <img src={item.image} alt={item.alt} loading="lazy" decoding="async" />
            </Link>
            <div className="shelf-body">
              <span className="shelf-cat">{item.category}</span>
              <Link href={item.href} className="shelf-name">
                {item.title}
              </Link>
              <div className="shelf-foot">
                <span className="shelf-price">{item.price}</span>
                <Link className="button button-small shelf-quote" href={item.quoteHref}>
                  Get quote
                </Link>
              </div>
            </div>
          </article>
        ))}
      </div>
      <div className="shelf-nav">
        <button type="button" className="slider-arrow" aria-label="Previous products" onClick={() => move(-1)}>
          <ArrowLeft size={18} />
        </button>
        <button type="button" className="slider-arrow" aria-label="Next products" onClick={() => move(1)}>
          <ArrowRight size={18} />
        </button>
      </div>
    </div>
  );
}
