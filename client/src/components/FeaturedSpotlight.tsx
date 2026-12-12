import { useState } from "react";
import { Link } from "wouter";
import { ArrowLeft, ArrowRight, Eye, RotateCcw } from "lucide-react";
import "./FeaturedSpotlight.css";

export type FeaturedItem = {
  key: string;
  image: string;
  alt: string;
  href: string;
  category: string;
  brand: string;
  sku: string;
  title: string;
  price: string;
  quoteHref: string;
  specs: [string, string][];
};

const SET_SIZE = 5;

/**
 * Option 1 layout for Featured Products:
 * Left flagship spotlight card with specs + right 2x2 quick-browse grid,
 * grouped into curated sets of 5 so visitors can scan multiple items at once.
 */
export function FeaturedSpotlight({
  items,
  label,
}: {
  items: FeaturedItem[];
  label: string;
}) {
  const sets: FeaturedItem[][] = [];
  for (let i = 0; i < items.length; i += SET_SIZE) {
    sets.push(items.slice(i, i + SET_SIZE));
  }

  const [setIdx, setSetIdx] = useState(0);
  const [activeIdx, setActiveIdx] = useState(0);

  if (!sets.length) return null;

  const currentSet = sets[setIdx] || sets[0];
  const spotlight = currentSet[activeIdx] || currentSet[0];
  const gridItems = currentSet.slice(1, 5);
  const totalSets = sets.length;

  const goSet = (nextIdx: number) => {
    const normalized = ((nextIdx % totalSets) + totalSets) % totalSets;
    setSetIdx(normalized);
    setActiveIdx(0);
  };

  // On phones only the spotlight is shown, so the arrows step through every
  // product one at a time instead of jumping a whole set.
  const isPhone = () => typeof window !== "undefined" && window.matchMedia("(max-width: 640px)").matches;
  const step = (dir: 1 | -1) => {
    if (!isPhone()) return goSet(setIdx + dir);
    const next = activeIdx + dir;
    if (next >= 0 && next < currentSet.length) return setActiveIdx(next);
    const ns = (((setIdx + dir) % totalSets) + totalSets) % totalSets;
    setSetIdx(ns);
    setActiveIdx(dir > 0 ? 0 : sets[ns].length - 1);
  };
  const position = setIdx * SET_SIZE + Math.min(activeIdx, currentSet.length - 1) + 1;

  return (
    <div className="fs-wrap" role="region" aria-label={label}>
      <div className="fs-layout">
        <article className="fs-spotlight">
          <Link href={spotlight.href} className="fs-spot-visual">
            <div className="fs-badge-row">
              <span className="fs-cat-tag">
                <i aria-hidden="true" />
                <span>{spotlight.category}</span>
              </span>
              <span className="fs-spot-pill">
                {activeIdx === 0 ? "Spotlight" : "Previewing"}
              </span>
            </div>
            <img
              src={spotlight.image}
              alt={spotlight.alt}
              loading="eager"
              decoding="async"
            />
          </Link>

          <div className="fs-spot-body">
            <div className="fs-spot-sub">
              {spotlight.brand && <span className="fs-brand">{spotlight.brand}</span>}
              {spotlight.sku && <span className="fs-sku">{spotlight.sku}</span>}
              {activeIdx !== 0 && (
                <button
                  type="button"
                  className="fs-reset-btn"
                  onClick={() => setActiveIdx(0)}
                >
                  <RotateCcw size={12} aria-hidden="true" />
                  Back to flagship
                </button>
              )}
            </div>

            <h3 className="fs-spot-title">
              <Link href={spotlight.href}>{spotlight.title}</Link>
            </h3>

            {spotlight.specs.length > 0 && (
              <div className="fs-specs">
                {spotlight.specs.map(([k, v]) => (
                  <div className="fs-spec-chip" key={k}>
                    <small>{k}</small>
                    <b>{v}</b>
                  </div>
                ))}
              </div>
            )}

            <div className="fs-spot-footer">
              <div className="fs-spot-price">{spotlight.price}</div>
              <div className="fs-spot-actions">
                <Link className="button button-small fs-quote" href={spotlight.quoteHref}>
                  Get best quote
                </Link>
                <Link className="button button-small button-outline fs-view" href={spotlight.href}>
                  View details
                </Link>
              </div>
            </div>
          </div>
        </article>

        <div className="fs-grid">
          {gridItems.map((item, offset) => {
            const itemIndex = offset + 1;
            const isSelected = activeIdx === itemIndex;
            return (
              <article
                key={item.key}
                className={`fs-card${isSelected ? " is-selected" : ""}`}
              >
                <Link href={item.href} className="fs-card-visual">
                  <span className="fs-cat-tag">
                    <i aria-hidden="true" />
                    <span>{item.category}</span>
                  </span>
                  <img
                    src={item.image}
                    alt={item.alt}
                    loading="lazy"
                    decoding="async"
                  />
                </Link>
                <div className="fs-card-body">
                  <Link href={item.href} className="fs-card-name">
                    {item.title}
                  </Link>
                  <div className="fs-card-price">{item.price}</div>
                  <div className="fs-card-actions">
                    <Link className="button button-small fs-quote" href={item.quoteHref}>
                      Get quote
                    </Link>
                    <button
                      type="button"
                      className={`button button-small button-outline fs-preview-btn${isSelected ? " is-active" : ""}`}
                      aria-pressed={isSelected}
                      onClick={() => setActiveIdx(isSelected ? 0 : itemIndex)}
                    >
                      <Eye size={13} aria-hidden="true" />
                      {isSelected ? "Selected" : "Preview"}
                    </button>
                  </div>
                </div>
              </article>
            );
          })}
        </div>
      </div>

      {totalSets > 1 && (
        <div className="fs-bar">
          <span className="fs-hint">
            Click “Preview” on any card to inspect its specs · Set {setIdx + 1} of {totalSets}
          </span>
          <div className="fs-nav">
            <span className="fs-count" aria-live="polite">
              {position} / {items.length}
            </span>
            <div className="fs-dots" role="tablist" aria-label="Featured product sets">
              {sets.map((_, i) => (
                <button
                  key={i}
                  type="button"
                  role="tab"
                  aria-selected={setIdx === i}
                  aria-label={`Show featured set ${i + 1} of ${totalSets}`}
                  className={`fs-dot${setIdx === i ? " on" : ""}`}
                  onClick={() => goSet(i)}
                />
              ))}
            </div>
            <button
              type="button"
              className="fs-nav-btn"
              aria-label="Previous featured products"
              onClick={() => step(-1)}
            >
              <ArrowLeft size={16} />
            </button>
            <button
              type="button"
              className="fs-nav-btn"
              aria-label="Next featured products"
              onClick={() => step(1)}
            >
              <ArrowRight size={16} />
            </button>
          </div>
        </div>
      )}
    </div>
  );
}
