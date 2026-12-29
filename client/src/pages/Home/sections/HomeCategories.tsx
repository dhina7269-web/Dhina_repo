import { useRef, useState } from "react";
import { ArrowRight, ChevronDown, FlaskConical } from "lucide-react";
import { Link } from "wouter";
import { Words } from "@/components/Words";
import home from "virtual:home-catalogue";
import { imgSrc, catPath } from "@/lib/catalogueCore";
import { useDealCards } from "@/lib/motion/useDealCards";
import { useTilt } from "@/lib/motion/useTilt";
import { useTilePhotoCycle } from "@/lib/motion/useTilePhotoCycle";
import { useHome } from "@/lib/homeContent";
import "./HomeCategories.css";

const cats = home.categories;

export function HomeCategories() {
  const { ht } = useHome();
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
              {ht("categories.eyebrow")}
            </div>
            <h2 className="scroll-words">
              <Words text={ht("categories.heading")} />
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
        {home.tiles.map((c, idx) => {
            const [img, ...extras] = c.photos;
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
                    {c.count}{" "}
                    {c.count === 1 ? "product" : "products"}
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
                <small>{c.count}</small>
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
