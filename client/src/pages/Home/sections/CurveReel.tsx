import { useEffect, useRef } from "react";
import { ArrowRight, FlaskConical } from "lucide-react";
import { Link } from "wouter";
import { usePrefersReducedMotion } from "@/lib/motion/usePrefersReducedMotion";
import "./CurveReel.css";

export type ReelItem = {
  key: string;
  href: string;
  name: string;
  count: string;
  img?: string;
};

/**
 * Curve reel: the category cards stand on the inside of a curve around the
 * viewer, so the middle cards sit far away and the ones at the sides turn
 * in and come closer. The reel loops sideways on its own, slows down under
 * the pointer and can be dragged. Each frame only sets one transform per
 * card; the curve itself is CSS 3D (perspective on the stage).
 *
 * The list is drawn twice so the loop never shows a gap; the second copy is
 * hidden from screen readers and the tab order.
 */
export function CurveReel({ items }: { items: ReelItem[] }) {
  const stage = useRef<HTMLDivElement>(null);
  const reduced = usePrefersReducedMotion();

  useEffect(() => {
    const el = stage.current;
    if (!el) return;
    const cards = Array.from(el.querySelectorAll<HTMLElement>(".cr-card"));
    const n = cards.length;
    if (!n) return;

    let width = 0;
    let persp = 0; // viewer distance (CSS perspective)
    let radius = 0; // curve radius, measured from the viewer
    let step = 0; // angle between neighbouring cards
    const measure = () => {
      width = el.clientWidth;
      const cardW = cards[0].offsetWidth;
      const gap = Math.max(14, cardW * 0.09);
      persp = Math.max(320, width * 0.5);
      radius = persp * 1.32;
      step = (cardW + gap) / radius;
      el.style.setProperty("--cr-persp", `${persp}px`);
      el.style.setProperty("--cr-radius", `${radius}px`);
    };

    let offset = 0; // current angle of the reel
    let speed = 0; // eased speed, radians per second
    let hovering = false;
    let dragging = false;
    let dragX = 0;
    let dragMoved = 0;
    let fling = 0;
    let visible = false;
    let raf = 0;
    let prev = 0;
    const cruise = reduced ? 0 : 0.055;

    const place = () => {
      const ring = step * n;
      const limit = Math.atan(width / 2 / persp) + step; // just past the edges
      for (let i = 0; i < n; i++) {
        let a = i * step - offset;
        a = ((((a + ring / 2) % ring) + ring) % ring) - ring / 2;
        const card = cards[i];
        const show = Math.abs(a) < limit;
        if (show) {
          card.style.transform = `rotateY(${(-a).toFixed(4)}rad) translateZ(calc(var(--cr-radius) * -1))`;
          // Fade out towards the ends of the curve.
          const edge = Math.min(1, Math.max(0, (limit - Math.abs(a)) / (step * 1.6)));
          card.style.opacity = edge.toFixed(3);
        }
        if (card.hidden === show) card.hidden = !show;
      }
    };

    const frame = (now: number) => {
      raf = 0;
      const dt = prev ? Math.min(0.05, (now - prev) / 1000) : 0.016;
      prev = now;
      if (!dragging) {
        const target = hovering ? cruise * 0.18 : cruise;
        speed += (target - speed) * Math.min(1, dt * 3);
        offset += (speed + fling) * dt;
        fling *= Math.pow(0.04, dt);
        if (Math.abs(fling) < 0.001) fling = 0;
      }
      place();
      if (visible && (speed !== 0 || fling !== 0 || dragging || cruise)) {
        raf = requestAnimationFrame(frame);
      }
    };
    const run = () => {
      if (!raf && visible) {
        prev = 0;
        raf = requestAnimationFrame(frame);
      }
    };

    const onEnter = () => (hovering = true);
    const onLeave = () => (hovering = false);
    const onDown = (e: PointerEvent) => {
      if (e.pointerType === "mouse" && e.button !== 0) return;
      dragging = true;
      dragX = e.clientX;
      dragMoved = 0;
      fling = 0;
      run();
    };
    const onMove = (e: PointerEvent) => {
      if (!dragging) return;
      const dx = e.clientX - dragX;
      dragX = e.clientX;
      dragMoved += Math.abs(dx);
      // Dragging right brings the cards on the left into view.
      const da = -dx / persp;
      offset += da;
      fling = (da / 0.016) * 0.6;
      if (dragMoved > 6) el.classList.add("is-dragging");
      run();
    };
    const onUp = () => {
      if (!dragging) return;
      dragging = false;
      setTimeout(() => el.classList.remove("is-dragging"), 0);
      run();
    };
    // A drag must not open the card it started on.
    const onClick = (e: MouseEvent) => {
      if (dragMoved > 6) {
        e.preventDefault();
        e.stopPropagation();
      }
    };
    // Tabbing onto a card turns the reel until that card faces the viewer.
    const onFocus = (e: FocusEvent) => {
      const i = cards.indexOf((e.target as HTMLElement).closest(".cr-card") as HTMLElement);
      if (i < 0) return;
      const ring = step * n;
      let a = i * step - offset;
      a = ((((a + ring / 2) % ring) + ring) % ring) - ring / 2;
      offset += a;
      fling = 0;
      place();
    };

    measure();
    place();
    const ro = new ResizeObserver(() => {
      measure();
      place();
    });
    ro.observe(el);
    const io = new IntersectionObserver(
      ([entry]) => {
        visible = entry.isIntersecting;
        if (visible) run();
      },
      { rootMargin: "100px 0px" },
    );
    io.observe(el);
    el.addEventListener("pointerenter", onEnter);
    el.addEventListener("pointerleave", onLeave);
    el.addEventListener("pointerdown", onDown);
    window.addEventListener("pointermove", onMove, { passive: true });
    window.addEventListener("pointerup", onUp);
    window.addEventListener("pointercancel", onUp);
    el.addEventListener("click", onClick, true);
    el.addEventListener("focusin", onFocus);
    return () => {
      cancelAnimationFrame(raf);
      ro.disconnect();
      io.disconnect();
      el.removeEventListener("pointerenter", onEnter);
      el.removeEventListener("pointerleave", onLeave);
      el.removeEventListener("pointerdown", onDown);
      window.removeEventListener("pointermove", onMove);
      window.removeEventListener("pointerup", onUp);
      window.removeEventListener("pointercancel", onUp);
      el.removeEventListener("click", onClick, true);
      el.removeEventListener("focusin", onFocus);
    };
  }, [items, reduced]);

  const loop = [...items, ...items];
  return (
    <div className="curve-reel" ref={stage}>
      <div className="cr-world">
        {loop.map((c, i) => {
          const copy = i >= items.length;
          const idx = i % items.length;
          return (
            <Link
              key={`${c.key}-${i}`}
              href={c.href}
              className="cr-card"
              data-tint={idx % 8}
              aria-hidden={copy || undefined}
              tabIndex={copy ? -1 : undefined}
              draggable={false}
            >
              <span className="cr-photo">
                {c.img ? <img src={c.img} alt="" loading="lazy" draggable={false} /> : <FlaskConical />}
              </span>
              <span className="cr-caption">
                <i aria-hidden="true">
                  <ArrowRight size={13} /> {String(idx + 1).padStart(2, "0")}
                </i>
                <b>{c.name}</b>
                <small>{c.count}</small>
              </span>
            </Link>
          );
        })}
      </div>
    </div>
  );
}
