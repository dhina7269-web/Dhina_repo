import { useRef, useState } from "react";
import { ArrowRight, ChevronDown, FlaskConical } from "lucide-react";
import { Link } from "wouter";
import { Words } from "@/components/Words";
import { cats, imgSrc, catPath } from "@/lib/catalog";
import { useDealCards } from "@/lib/motion/useDealCards";
import { useTilt } from "@/lib/motion/useTilt";
import { useTilePhotoCycle } from "@/lib/motion/useTilePhotoCycle";
import { categoryPhoto, homeCategoryNames } from "@/pages/Home/homeData";
import "./HomeCategories.css";

export function HomeCategories() {
  const [showAll, setShowAll] = useState(false);
  const mosaicRef = useRef<HTMLDivElement>(null);
  useTilt(mosaicRef, true);
  useDealCards(mosaicRef);
  const photosLive = useTilePhotoCycle(mosaicRef);
  return (
    <section className="section open-section open-band home-categories-section">
      <div className="wrap">
        <div className="hc-parallax-head">
        <div className="section-head">
          <div>
            <div className="eyebrow">
              <span />
              FIND YOUR FIELD
            </div>
            <h2 className="scroll-words">
              <Words text="Browse by category" />
            </h2>
          </div>
          <Link className="text-link pill-link" href="/products">
            All {cats.length} categories <ArrowRight size={16} />
          </Link>
        </div>
      </div>
      <div className="hc-parallax-body">
        <div
          ref={mosaicRef}
          className={showAll ? "category-mosaic is-expanded" : "category-mosaic"}
        >
        {homeCategoryNames
          .map(n => cats.find(c => c.name === n))
          .filter((c): c is (typeof cats)[number] => !!c)
          .map((c, idx) => {
            const pick = categoryPhoto[c.name];
            const img =
              (pick &&
              c.items.some(
                p => p.mainImage === pick || (p.images || []).includes(pick)
              )
                ? pick
                : undefined) || c.items.find(p => p.mainImage)?.mainImage;
            // Up to 2 more product photos from the same category for the slow crossfade.
            const extras = img
              ? [
                  ...new Set(
                    c.items
                      .map(p => p.mainImage)
                      .filter((m): m is string => !!m && m !== img && !!imgSrc(m))
                  ),
                ].slice(0, 2)
              : [];
            return (
              <Link
                className="mosaic-tile"
                href={catPath(c.name)}
                key={c.name}
                style={{ "--deck-i": idx } as React.CSSProperties}
              >
                <span className="mosaic-copy">
                  <i className="mosaic-index" aria-hidden="true">
                    {String(idx + 1).padStart(2, "0")}
                  </i>
                  <b>{c.name}</b>
                  <small>
                    {c.items.length}{" "}
                    {c.items.length === 1 ? "product" : "products"}
                  </small>
                  <span className="mosaic-go" aria-hidden="true">
                    <ArrowRight size={16} />
                  </span>
                </span>
                <span className="mosaic-image">
                  {img ? (
                    <>
                      <img
                        className="mosaic-photo is-shown"
                        src={imgSrc(img)}
                        alt=""
                        loading="lazy"
                      />
                      {photosLive &&
                        extras.map(m => (
                          <img
                            key={m}
                            className="mosaic-photo"
                            src={imgSrc(m)}
                            alt=""
                            decoding="async"
                          />
                        ))}
                    </>
                  ) : (
                    <FlaskConical />
                  )}
                </span>
              </Link>
            );
          })}
      </div>
      {showAll && (
        <div className="home-all-categories" id="all-home-categories">
          <div className="home-all-cat-head">
            <b>All {cats.length} product categories</b>
            <span>Select a field to browse products</span>
          </div>
          <div className="home-all-cat-grid">
            {cats.map(c => (
              <Link
                href={catPath(c.name)}
                key={c.slug}
                className="home-cat-chip"
              >
                <span>{c.name}</span>
                <small>{c.items.length}</small>
              </Link>
            ))}
          </div>
        </div>
      )}
      <div className="center home-cat-actions">
        <button
          type="button"
          className="button button-outline"
          aria-expanded={showAll}
          aria-controls="all-home-categories"
          onClick={() => setShowAll(!showAll)}
        >
          {showAll
            ? "Show fewer categories"
            : `Show all ${cats.length} categories`}
          <ChevronDown size={16} className={showAll ? "rot-180" : ""} />
        </button>
        <Link className="button" href="/products">
          Explore full catalogue <ArrowRight size={16} />
        </Link>
      </div>
      </div>
      </div>
    </section>
  );
}
