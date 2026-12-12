import { useEffect, useRef, useState } from "react";
import { ArrowRight, ChevronLeft, ChevronRight } from "lucide-react";
import { Link } from "wouter";
import { reviewRows } from "@/lib/reviews";

export function ReviewSlider({ starsReady = true }: { starsReady?: boolean } = {}) {
  const track = useRef<HTMLDivElement>(null);
  const [edge, setEdge] = useState({ start: true, end: false });
  const cards = () =>
    Array.from(
      track.current?.querySelectorAll<HTMLElement>(".review-card") || []
    );
  const perView = () => {
    const t = track.current,
      c = cards();
    if (!t || !c.length) return 1;
    const gap =
      c.length > 1 ? c[1].offsetLeft - c[0].offsetLeft - c[0].offsetWidth : 0;
    return Math.max(
      1,
      Math.floor((t.clientWidth + gap + 4) / (c[0].offsetWidth + gap))
    );
  };
  const currentIndex = () => {
    const t = track.current,
      c = cards();
    if (!t || !c.length) return 0;
    const base = c[0].offsetLeft;
    let best = 0;
    c.forEach((el, i) => {
      if (
        Math.abs(el.offsetLeft - base - t.scrollLeft) <
        Math.abs(c[best].offsetLeft - base - t.scrollLeft)
      )
        best = i;
    });
    return best;
  };
  const setEdges = (i: number) => {
    const n = cards().length,
      p = perView();
    setEdge({ start: i <= 0, end: i >= n - p });
  };
  const update = () => setEdges(currentIndex());
  useEffect(() => {
    update();
    const t = track.current;
    if (!t) return;
    let timer = 0;
    const onScroll = () => {
      window.clearTimeout(timer);
      timer = window.setTimeout(update, 80);
    };
    t.addEventListener("scroll", onScroll, { passive: true });
    window.addEventListener("resize", update);
    return () => {
      t.removeEventListener("scroll", onScroll);
      window.removeEventListener("resize", update);
      window.clearTimeout(timer);
    };
  }, []);
  const go = (dir: number) => {
    const t = track.current,
      c = cards();
    if (!t || !c.length) return;
    const p = perView();
    const target = Math.max(
      0,
      Math.min(c.length - p, currentIndex() + dir * p)
    );
    t.scrollTo({
      left: c[target].offsetLeft - c[0].offsetLeft,
      behavior: window.matchMedia("(prefers-reduced-motion: reduce)").matches
        ? "auto"
        : "smooth",
    });
    setEdges(target);
  };
  return (
    <div className={starsReady ? "review-slider is-stars-ready" : "review-slider"}>
      <div className="slider-arrows">
        <button
          type="button"
          className="slider-arrow"
          aria-label="Previous reviews"
          onClick={() => go(-1)}
          disabled={edge.start}
        >
          <ChevronLeft size={20} />
        </button>
        <button
          type="button"
          className="slider-arrow"
          aria-label="Next reviews"
          onClick={() => go(1)}
          disabled={edge.end}
        >
          <ChevronRight size={20} />
        </button>
      </div>
      <div
        className="review-strip"
        ref={track}
        tabIndex={0}
        aria-label="Customer reviews"
        onKeyDown={e => {
          if (e.key === "ArrowRight") {
            e.preventDefault();
            go(1);
          }
          if (e.key === "ArrowLeft") {
            e.preventDefault();
            go(-1);
          }
        }}
      >
        {reviewRows
          .slice(0, 9)
          .map(([name, loc, date, stars, prod, comment], i) => (
            <article key={i} className="review-card">
              <div className="review-stars">
                <span aria-label={`${stars} out of 5 stars`}>
                  {i < 3 ? (
                    Array.from({ length: 5 }, (_, si) => (
                      <span
                        key={si}
                        aria-hidden="true"
                        className={si < stars ? "rv-star" : "rv-star rv-star-empty"}
                        style={{ "--si": si } as React.CSSProperties}
                      >
                        {si < stars ? "★" : "☆"}
                      </span>
                    ))
                  ) : (
                    <>
                      {"★".repeat(stars)}
                      {"☆".repeat(5 - stars)}
                    </>
                  )}
                </span>
                <small>{stars} / 5</small>
              </div>
              {(prod || comment) && (
                <p>
                  {prod && <>Product: {prod}</>}
                  {comment && <> · “{comment}”</>}
                </p>
              )}
              <div className="review-who">
                <b className="review-avatar" aria-hidden="true">
                  {name.trim().charAt(0)}
                </b>
                <div className="review-name">
                  {name}
                  <span>
                    {loc} · <time>{date}</time>
                  </span>
                </div>
              </div>
            </article>
          ))}
        <Link href="/reviews" className="review-card review-more">
          <span className="review-more-icon">
            <ArrowRight size={22} />
          </span>
          <b>Explore all reviews</b>
          <small>4.9 out of 5 · 40 users</small>
        </Link>
      </div>
    </div>
  );
}
