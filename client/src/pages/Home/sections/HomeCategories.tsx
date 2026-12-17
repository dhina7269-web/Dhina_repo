import { useMemo, useState } from "react";
import { ArrowRight, ChevronDown } from "lucide-react";
import { Link } from "wouter";
import { Words } from "@/components/Words";
import { cats, imgSrc, catPath } from "@/lib/catalog";
import { categoryPhoto, homeCategoryNames } from "@/pages/Home/homeData";
import { CurveReel, type ReelItem } from "./CurveReel";
import { TileGlowBackdrop } from "./TileGlowBackdrop";

export function HomeCategories() {
  const [showAll, setShowAll] = useState(false);
  // The same eight categories, photos and counts as before, as reel cards.
  const reelItems = useMemo<ReelItem[]>(
    () =>
      homeCategoryNames
        .map(n => cats.find(c => c.name === n))
        .filter((c): c is (typeof cats)[number] => !!c)
        .map(c => {
          const pick = categoryPhoto[c.name];
          const img =
            (pick &&
            c.items.some(
              p => p.mainImage === pick || (p.images || []).includes(pick)
            )
              ? pick
              : undefined) || c.items.find(p => p.mainImage)?.mainImage;
          return {
            key: c.slug,
            href: catPath(c.name),
            name: c.name,
            count: `${c.items.length} ${c.items.length === 1 ? "product" : "products"}`,
            img: img ? imgSrc(img) : undefined,
          };
        }),
    []
  );
  return (
    <section className="section open-section open-band home-categories-section">
      <TileGlowBackdrop />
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
        <CurveReel items={reelItems} />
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
