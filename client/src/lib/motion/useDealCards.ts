import { useEffect, type RefObject } from "react";
import { gsap } from "gsap";
import { scrubOnce } from "./scrubOnce";

/**
 * Browse by category, wider than phones: the cards start as one pile in the
 * middle of the grid and are dealt out to their places as it scrolls in.
 * Only each card's own `translate` and `rotate` change (cheap, and the hover
 * tilt keeps its `transform`). The top card leaves the pile first.
 */
export function useDealCards(ref: RefObject<HTMLElement | null>) {
  useEffect(() => {
    const grid = ref.current;
    if (!grid) return;
    const mm = gsap.matchMedia();
    mm.add("(min-width: 641px) and (prefers-reduced-motion: no-preference)", () => {
      const cards = Array.from(grid.children) as HTMLElement[];
      const deal = { left: 1 };
      let spots: number[][] = [];
      const draw = () => {
        const last = cards.length - 1;
        spots.forEach(([x, y], i) => {
          const d = gsap.utils.clamp(0, 1, deal.left * 1.5 - ((last - i) / Math.max(1, last)) * 0.5);
          const { style } = cards[i];
          style.translate = d ? `${x * d}px ${y * d}px` : "";
          style.rotate = d ? `${(i - last / 2) * 2.4 * d}deg` : "";
        });
      };
      const measure = () => {
        // Layout positions, so the movement itself is not measured.
        const midX = grid.offsetWidth / 2;
        const midY = grid.offsetHeight / 2;
        spots = cards.map(c => [
          midX - (c.offsetLeft + c.offsetWidth / 2),
          midY - (c.offsetTop + c.offsetHeight / 2),
        ]);
        draw();
      };
      measure();
      const ro = new ResizeObserver(measure);
      ro.observe(grid);
      const stop = scrubOnce(
        gsap.fromTo(deal, { left: 1 }, { left: 0, ease: "none", paused: true, onUpdate: draw }),
        { trigger: grid, start: "center 98%", end: "center 62%", scrub: 0.6 }
      );
      return () => {
        ro.disconnect();
        stop();
        cards.forEach(c => {
          c.style.translate = "";
          c.style.rotate = "";
        });
      };
    });
    return () => mm.revert();
  }, [ref]);
}
