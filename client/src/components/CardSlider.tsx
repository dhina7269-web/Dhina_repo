import { useEffect, useRef, useState, type ReactNode } from "react";
import { ChevronLeft, ChevronRight } from "lucide-react";
import "./CardSlider.css";

export function CardSlider({
  label,
  children,
}: {
  label: string;
  children: ReactNode;
}) {
  const track = useRef<HTMLDivElement>(null);
  const [edge, setEdge] = useState({ start: true, end: false });
  const update = () => {
    const t = track.current;
    if (!t) return;
    setEdge({
      start: t.scrollLeft < 24,
      end: t.scrollLeft + t.clientWidth >= t.scrollWidth - 24,
    });
  };
  useEffect(() => {
    update();
    const t = track.current;
    if (!t) return;
    t.addEventListener("scroll", update, { passive: true });
    window.addEventListener("resize", update);
    return () => {
      t.removeEventListener("scroll", update);
      window.removeEventListener("resize", update);
    };
  }, []);
  const go = (dir: number) => {
    const t = track.current;
    if (!t) return;
    const c = Array.from(t.children) as HTMLElement[];
    if (!c.length) return;
    const base = c[0].offsetLeft;
    const step =
      c.length > 1 ? c[1].offsetLeft - c[0].offsetLeft : c[0].offsetWidth;
    const per = Math.max(1, Math.floor((t.clientWidth + 4) / step));
    let cur = 0;
    c.forEach((el, i) => {
      if (
        Math.abs(el.offsetLeft - base - t.scrollLeft) <
        Math.abs(c[cur].offsetLeft - base - t.scrollLeft)
      )
        cur = i;
    });
    const target = Math.max(0, Math.min(c.length - per, cur + dir * per));
    t.scrollTo({
      left: c[target].offsetLeft - base,
      behavior: window.matchMedia("(prefers-reduced-motion: reduce)").matches
        ? "auto"
        : "smooth",
    });
    setEdge({ start: target <= 0, end: target >= c.length - per });
  };
  return (
    <div className="card-slider">
      <div className="slider-arrows">
        <button
          type="button"
          className="slider-arrow"
          aria-label={`Previous ${label}`}
          onClick={() => go(-1)}
          disabled={edge.start}
        >
          <ChevronLeft size={20} />
        </button>
        <button
          type="button"
          className="slider-arrow"
          aria-label={`Next ${label}`}
          onClick={() => go(1)}
          disabled={edge.end}
        >
          <ChevronRight size={20} />
        </button>
      </div>
      <div
        className="card-strip"
        ref={track}
        tabIndex={0}
        aria-label={label}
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
        {children}
      </div>
    </div>
  );
}
