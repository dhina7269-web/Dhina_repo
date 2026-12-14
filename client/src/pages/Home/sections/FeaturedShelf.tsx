import { useCallback, useEffect, useRef, useState } from "react";
import { Link } from "wouter";
import { ArrowLeft, ArrowRight } from "lucide-react";
import type { FeaturedItem } from "@/components/FeaturedSpotlight";
import { usePrefersReducedMotion } from "@/lib/motion/usePrefersReducedMotion";

/**
 * Default-OFF optional idle auto-scroll for the featured shelf (Effect 7).
 * Flipping to true advances one card every 5s after 4s idle on desktop,
 * pausing on hover/focus/hidden/off-screen and stopping permanently on user input.
 */
export const ENABLE_SHELF_AUTO_SCROLL = false;

/**
 * Featured products as one sideways shelf: every product in a row of
 * cards that scrolls and snaps; the arrows move it by one screenful
 * and disable cleanly at start/end boundaries.
 */
export function FeaturedShelf({
  items,
  label,
  autoScroll = ENABLE_SHELF_AUTO_SCROLL,
}: {
  items: FeaturedItem[];
  label: string;
  autoScroll?: boolean;
}) {
  const track = useRef<HTMLDivElement>(null);
  const shelfRef = useRef<HTMLDivElement>(null);
  const reduced = usePrefersReducedMotion();
  const [edge, setEdge] = useState({ start: true, end: false });
  const [interacted, setInteracted] = useState(false);

  const updateEdges = useCallback(() => {
    const el = track.current;
    if (!el) return;
    const maxScroll = Math.max(0, el.scrollWidth - el.clientWidth);
    setEdge({
      start: el.scrollLeft <= 2,
      end: maxScroll <= 2 || el.scrollLeft >= maxScroll - 2,
    });
  }, []);

  useEffect(() => {
    const el = track.current;
    if (!el) return;
    updateEdges();

    let timer = 0;
    const onScroll = () => {
      window.clearTimeout(timer);
      timer = window.setTimeout(updateEdges, 80);
    };

    const ro = new ResizeObserver(updateEdges);
    ro.observe(el);
    el.addEventListener("scroll", onScroll, { passive: true });
    return () => {
      window.clearTimeout(timer);
      ro.disconnect();
      el.removeEventListener("scroll", onScroll);
    };
  }, [items.length, updateEdges]);

  // Optional idle auto-scroll (desktop only, default OFF via ENABLE_SHELF_AUTO_SCROLL)
  useEffect(() => {
    if (!autoScroll || interacted || reduced || typeof window === "undefined") return;
    const isPhone = window.matchMedia("(max-width: 640px)").matches;
    if (isPhone) return;

    const shelf = shelfRef.current;
    const el = track.current;
    if (!shelf || !el) return;

    let paused = false;
    let onScreen = true;
    let idleTimer = 0;
    let intervalTimer = 0;

    const clearTimers = () => {
      window.clearTimeout(idleTimer);
      window.clearInterval(intervalTimer);
    };

    const advance = () => {
      if (paused || !onScreen || document.visibilityState !== "visible") return;
      const firstCard = el.querySelector<HTMLElement>(".shelf-card");
      const gap = parseFloat(getComputedStyle(el).columnGap || getComputedStyle(el).gap || "21") || 21;
      const step = firstCard ? firstCard.offsetWidth + gap : el.clientWidth * 0.25;
      const maxScroll = el.scrollWidth - el.clientWidth;
      if (el.scrollLeft >= maxScroll - 4) {
        el.scrollTo({ left: 0, behavior: "smooth" });
      } else {
        el.scrollBy({ left: step, behavior: "smooth" });
      }
    };

    const startCycle = () => {
      clearTimers();
      if (paused || !onScreen) return;
      idleTimer = window.setTimeout(() => {
        advance();
        intervalTimer = window.setInterval(advance, 5000);
      }, 4000);
    };

    const stopPermanently = () => {
      setInteracted(true);
      clearTimers();
    };

    const onEnter = () => { paused = true; clearTimers(); };
    const onLeave = () => { paused = false; startCycle(); };
    const onFocusIn = () => { paused = true; clearTimers(); };
    const onFocusOut = (e: FocusEvent) => {
      if (!shelf.contains(e.relatedTarget as Node | null)) {
        paused = false;
        startCycle();
      }
    };
    const onVis = () => {
      if (document.visibilityState === "hidden") clearTimers();
      else if (!paused && onScreen) startCycle();
    };

    const io = new IntersectionObserver(
      entries => {
        onScreen = entries.some(e => e.isIntersecting);
        if (!onScreen) clearTimers();
        else if (!paused) startCycle();
      },
      { threshold: 0.2 }
    );
    io.observe(shelf);

    shelf.addEventListener("pointerenter", onEnter);
    shelf.addEventListener("pointerleave", onLeave);
    shelf.addEventListener("focusin", onFocusIn);
    shelf.addEventListener("focusout", onFocusOut);
    shelf.addEventListener("pointerdown", stopPermanently, { once: true });
    shelf.addEventListener("wheel", stopPermanently, { passive: true, once: true });
    shelf.addEventListener("keydown", stopPermanently, { once: true });
    document.addEventListener("visibilitychange", onVis);

    startCycle();

    return () => {
      clearTimers();
      io.disconnect();
      shelf.removeEventListener("pointerenter", onEnter);
      shelf.removeEventListener("pointerleave", onLeave);
      shelf.removeEventListener("focusin", onFocusIn);
      shelf.removeEventListener("focusout", onFocusOut);
      shelf.removeEventListener("pointerdown", stopPermanently);
      shelf.removeEventListener("wheel", stopPermanently);
      shelf.removeEventListener("keydown", stopPermanently);
      document.removeEventListener("visibilitychange", onVis);
    };
  }, [autoScroll, interacted, reduced]);

  const move = (dir: 1 | -1) => {
    setInteracted(true);
    const el = track.current;
    if (!el) return;
    el.scrollBy({
      left: dir * el.clientWidth * 0.9,
      behavior: reduced ? "auto" : "smooth",
    });
  };

  if (!items.length) return null;

  return (
    <div ref={shelfRef} className="shelf" role="region" aria-label={label}>
      <div className="shelf-track" ref={track} tabIndex={0}>
        {items.map(item => (
          <article className="product-card shelf-card" key={item.key}>
            <Link href={item.href} className="shelf-visual">
              <span className="shelf-cat-badge">
                <i aria-hidden="true" />
                <span>{item.category}</span>
              </span>
              <img src={item.image} alt={item.alt} loading="lazy" decoding="async" />
            </Link>
            <div className="shelf-body">
              {(item.brand || item.sku) && (
                <div className="shelf-meta">
                  {item.brand && <span className="shelf-brand">{item.brand}</span>}
                  {item.sku && <span className="shelf-sku">{item.sku}</span>}
                </div>
              )}
              <Link href={item.href} className="shelf-name">
                {item.title}
              </Link>
              {item.specs?.length > 0 && (
                <div className="shelf-specs">
                  {item.specs.slice(0, 2).map(([k, v]) => (
                    <div className="shelf-spec" key={k}>
                      <small>{k}</small>
                      <b>{v}</b>
                    </div>
                  ))}
                </div>
              )}
              <div className="shelf-foot">
                <span className="shelf-price">{item.price}</span>
                <div className="shelf-actions">
                  <Link className="button button-small shelf-details" href={item.href}>
                    Specs
                  </Link>
                  <Link className="button button-small shelf-quote" href={item.quoteHref}>
                    Get quote
                  </Link>
                </div>
              </div>
            </div>
          </article>
        ))}
      </div>
      <div className="shelf-nav">
        <button
          type="button"
          className="slider-arrow"
          aria-label="Previous products"
          disabled={edge.start}
          onClick={() => move(-1)}
        >
          <ArrowLeft size={18} />
        </button>
        <button
          type="button"
          className="slider-arrow"
          aria-label="Next products"
          disabled={edge.end}
          onClick={() => move(1)}
        >
          <ArrowRight size={18} />
        </button>
      </div>
    </div>
  );
}
