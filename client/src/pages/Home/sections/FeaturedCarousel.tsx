import { useCallback, useEffect, useRef, useState } from "react";
import type { KeyboardEvent, MouseEvent, PointerEvent } from "react";
import { Link } from "wouter";
import { ChevronLeft, ChevronRight, MessageSquareQuote } from "lucide-react";
import type { FeaturedItem } from "@/components/FeaturedSpotlight";
import "./FeaturedCarousel.css";

/**
 * Displacement map for the glass edge: red bends sideways, green bends up and
 * down, and the blurred grey middle means "leave the picture where it is".
 */
const LENS_MAP = `data:image/svg+xml,${encodeURIComponent(
  `<svg xmlns="http://www.w3.org/2000/svg" width="300" height="492" viewBox="0 0 300 492" preserveAspectRatio="none">
<defs>
<linearGradient id="x"><stop stop-color="#f00"/><stop offset="1" stop-color="#000"/></linearGradient>
<linearGradient id="y" x2="0" y2="1"><stop stop-color="#0f0"/><stop offset="1" stop-color="#000"/></linearGradient>
<filter id="b" x="-20%" y="-20%" width="140%" height="140%"><feGaussianBlur stdDeviation="9"/></filter>
</defs>
<rect width="300" height="492" fill="#000"/>
<rect width="300" height="492" fill="url(#x)"/>
<rect width="300" height="492" fill="url(#y)" style="mix-blend-mode:screen"/>
<rect x="20" y="20" width="260" height="452" rx="20" fill="#808080" filter="url(#b)"/>
</svg>`,
)}`;

/**
 * Only Chromium (Chrome, Edge) can bend the backdrop with an SVG filter; other
 * browsers would drop the whole glass effect, so they get plain frosted glass.
 */
const canRefract = () =>
  typeof navigator !== "undefined" &&
  !!(
    navigator as Navigator & { userAgentData?: { brands: { brand: string }[] } }
  ).userAgentData?.brands.some(b => b.brand === "Chromium");

/**
 * Featured products as a centred carousel: the active product sits in the
 * middle at full size, its neighbours step down in size on either side
 * (how many show depends on the screen width, set in the CSS). Arrows, dots,
 * swipes, the arrow keys, or a click on a side card bring a product to the
 * middle. It loops round at both ends.
 */
export function FeaturedCarousel({ items, label }: { items: FeaturedItem[]; label: string }) {
  const n = items.length;
  const [active, setActive] = useState(0);
  const swipe = useRef<{ x: number; y: number; id: number } | null>(null);
  const swiped = useRef(false);
  const [lens] = useState(canRefract);

  const go = useCallback(
    (to: number) => setActive(((to % n) + n) % n),
    [n],
  );

  // Signed distance from the active card, the short way round the loop.
  const offsetOf = (i: number) => {
    let d = i - active;
    if (d > n / 2) d -= n;
    if (d < -n / 2) d += n;
    return d;
  };

  const onKeyDown = (e: KeyboardEvent<HTMLDivElement>) => {
    if (e.key === "ArrowLeft") {
      e.preventDefault();
      go(active - 1);
    } else if (e.key === "ArrowRight") {
      e.preventDefault();
      go(active + 1);
    }
  };

  const onPointerDown = (e: PointerEvent<HTMLDivElement>) => {
    if (e.pointerType === "mouse") return;
    swipe.current = { x: e.clientX, y: e.clientY, id: e.pointerId };
    swiped.current = false;
  };
  const onPointerUp = (e: PointerEvent<HTMLDivElement>) => {
    const s = swipe.current;
    swipe.current = null;
    if (!s || s.id !== e.pointerId) return;
    const dx = e.clientX - s.x;
    const dy = e.clientY - s.y;
    if (Math.abs(dx) > 40 && Math.abs(dx) > Math.abs(dy) * 1.2) {
      swiped.current = true;
      go(active + (dx < 0 ? 1 : -1));
    }
  };

  // A click on a side card brings it to the middle instead of opening it;
  // a swipe never counts as a click.
  const onCardClick = (i: number) => (e: MouseEvent<HTMLElement>) => {
    if (swiped.current) {
      e.preventDefault();
      swiped.current = false;
      return;
    }
    if (i !== active) {
      e.preventDefault();
      go(i);
    }
  };

  // Keep the dots' current item in step if the list ever changes length.
  useEffect(() => {
    if (active >= n && n > 0) setActive(0);
  }, [active, n]);

  if (!n) return null;

  return (
    <div
      className={lens ? "fc fc-lens" : "fc"}
      role="region"
      aria-roledescription="carousel"
      aria-label={label}
      tabIndex={0}
      onKeyDown={onKeyDown}
    >
      {lens && (
        <svg className="fc-lens-defs" width="0" height="0" aria-hidden="true">
          <filter
            id="fc-lens"
            x="0"
            y="0"
            width="100%"
            height="100%"
            colorInterpolationFilters="sRGB"
          >
            <feImage href={LENS_MAP} width="100%" height="100%" preserveAspectRatio="none" result="map" />
            <feDisplacementMap
              in="SourceGraphic"
              in2="map"
              scale="80"
              xChannelSelector="R"
              yChannelSelector="G"
              result="bent"
            />
            {/* Tone down only the bright parts of the backdrop (white text sits
                on it); dark areas pass through unchanged. */}
            <feComponentTransfer in="bent">
              <feFuncR type="table" tableValues="0 .25 .42 .46 .5" />
              <feFuncG type="table" tableValues="0 .25 .4 .44 .48" />
              <feFuncB type="table" tableValues="0 .25 .5 .64 .7" />
            </feComponentTransfer>
          </filter>
        </svg>
      )}
      <div
        className="fc-stage"
        onPointerDown={onPointerDown}
        onPointerUp={onPointerUp}
        onPointerCancel={() => (swipe.current = null)}
      >
        {items.map((item, i) => {
          const o = offsetOf(i);
          const pos = Math.max(-3, Math.min(3, o));
          const isActive = o === 0;
          return (
            <article
              className={isActive ? "fc-card is-active" : "fc-card"}
              key={item.key}
              data-pos={pos}
              aria-roledescription="slide"
              aria-label={`${i + 1} of ${n}: ${item.title}`}
              aria-hidden={Math.abs(o) > 2 ? true : undefined}
              inert={Math.abs(o) > 2 ? true : undefined}
              onClickCapture={onCardClick(i)}
            >
              <Link
                href={item.href}
                className="fc-visual"
                tabIndex={isActive ? undefined : -1}
              >
                <span className="fc-badge">
                  <i aria-hidden="true" />
                  <span>{item.category}</span>
                </span>
                <img src={item.image} alt={item.alt} loading="lazy" decoding="async" draggable={false} />
              </Link>
              <div className="fc-body">
                {(item.brand || item.sku) && (
                  <div className="fc-meta">
                    {item.brand && <span className="fc-brand">{item.brand}</span>}
                    {item.sku && <span className="fc-sku">{item.sku}</span>}
                  </div>
                )}
                <Link
                  href={item.href}
                  className="fc-name"
                  tabIndex={isActive ? undefined : -1}
                >
                  {item.title}
                </Link>
                {item.specs?.length > 0 && (
                  <div className="fc-specs">
                    {item.specs.slice(0, 2).map(([k, v]) => (
                      <div className="fc-spec" key={k}>
                        <small>{k}</small>
                        <b>{v}</b>
                      </div>
                    ))}
                  </div>
                )}
                <div className="fc-foot">
                  <span className="fc-price">{item.price}</span>
                  <div className="fc-actions">
                    <Link
                      className="button button-small fc-details"
                      href={item.href}
                      tabIndex={isActive ? undefined : -1}
                    >
                      Specs
                    </Link>
                    <Link
                      className="button button-small fc-quote"
                      href={item.quoteHref}
                      aria-label="Get quote"
                      tabIndex={isActive ? undefined : -1}
                    >
                      <MessageSquareQuote size={17} aria-hidden="true" />
                      <span>Get quote</span>
                    </Link>
                  </div>
                </div>
              </div>
            </article>
          );
        })}
        <button
          type="button"
          className="fc-arrow fc-prev"
          aria-label="Previous product"
          onClick={() => go(active - 1)}
        >
          <ChevronLeft size={22} />
        </button>
        <button
          type="button"
          className="fc-arrow fc-next"
          aria-label="Next product"
          onClick={() => go(active + 1)}
        >
          <ChevronRight size={22} />
        </button>
      </div>
      <div className="fc-dots" role="group" aria-label="Choose a product">
        {items.map((item, i) => (
          <button
            type="button"
            key={item.key}
            className={i === active ? "fc-dot is-active" : "fc-dot"}
            aria-label={`Show ${item.title}`}
            aria-current={i === active ? "true" : undefined}
            onClick={() => go(i)}
          />
        ))}
      </div>
    </div>
  );
}
