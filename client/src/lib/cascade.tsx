import { useCallback, useEffect, useRef, useState } from "react";
import { Link } from "wouter";
import { gsap } from "gsap";
import { ArrowLeft, ArrowRight } from "lucide-react";

/**
 * "Cascading" accordion slider: one row of image panels where the active one
 * is the hero and its neighbours shrink to slivers by distance. A continuous
 * `pos` drives the layout every frame, so next/prev, drag and wrap-around are
 * all the same motion.
 */
export type CascadeItem = {
  key: string;
  image: string;
  alt: string;
  href: string;
  eyebrow: string;
  title: string;
  meta: string;
  actionHref: string;
  actionLabel: string;
};

/** Share of the track for a panel at distance 0, 1, 2, 3 (4+ is hidden). */
const SHARES_WIDE = [0.52, 0.15, 0.055, 0.028, 0];
const SHARES_NARROW = [0.84, 0.065, 0.02, 0, 0];
const GAP = 8;
const PARALLAX = 0.04;
const RADIUS = 10;
const DURATION = 1.1;
const AUTOPLAY_MS = 2600;
const DRAG_SLIDE = 0.3; // one slide per 30% of the track width

const reducedMotion = () => typeof window !== "undefined" && window.matchMedia("(prefers-reduced-motion: reduce)").matches;

function shareAt(dist: number, table: number[]) {
  const a = Math.abs(dist);
  const i = Math.floor(a);
  if (i >= table.length - 1) return 0;
  const t = a - i;
  return table[i] + (table[i + 1] - table[i]) * t;
}

/** Signed distance from `pos` to `index` on a ring of `n`, in (-n/2, n/2]. */
function ringDist(index: number, pos: number, n: number) {
  let d = (index - pos) % n;
  if (d > n / 2) d -= n;
  if (d <= -n / 2) d += n;
  return d;
}

export function CascadeSlider({ items, label }: { items: CascadeItem[]; label: string }) {
  const n = items.length;
  const root = useRef<HTMLDivElement>(null);
  const track = useRef<HTMLDivElement>(null);
  const panels = useRef<(HTMLDivElement | null)[]>([]);
  const images = useRef<(HTMLDivElement | null)[]>([]);
  const captions = useRef<(HTMLDivElement | null)[]>([]);
  const controls = useRef<HTMLDivElement>(null);
  const state = useRef({ pos: 0, width: 0, height: 0, heroW: 0 });
  const tween = useRef<gsap.core.Tween | null>(null);
  const hovering = useRef(false);
  const dragging = useRef(false);
  const visible = useRef(false);
  const [active, setActive] = useState(0);

  /** Read the track size. Only on mount and resize: reading it every frame would force a re-layout. */
  const measure = useCallback(() => {
    const t = track.current;
    if (!t) return;
    state.current.width = t.clientWidth;
    state.current.height = t.clientHeight;
  }, []);

  const layout = useCallback(() => {
    if (!track.current || !n) return;
    if (!state.current.width) measure();
    const W = state.current.width;
    const table = W < 640 ? SHARES_NARROW : SHARES_WIDE;
    const pos = state.current.pos;

    // The smallest share a visible panel settles at; gaps fade out below it.
    const minShare = table.filter(v => v > 0).at(-1) ?? 1;
    // Raw shares and gap weights, in row order (by signed distance).
    const rows = items.map((_, i) => {
      const d = ringDist(i, pos, n);
      const s = shareAt(d, table);
      return { i, d, s, g: Math.min(1, s / minShare) };
    });
    rows.sort((a, b) => a.d - b.d);
    const visibleRows = rows.filter(r => r.s > 0);
    const gapTotal = visibleRows.slice(1).reduce((sum, r) => sum + GAP * Math.min(r.g, 1), 0);
    const shareTotal = visibleRows.reduce((sum, r) => sum + r.s, 0) || 1;
    const usable = Math.max(0, W - gapTotal);
    const heroW = usable * (table[0] / shareTotal);

    // Each panel is a full-width layer cropped to its window with clip-path,
    // so a frame only moves and crops layers: no element is resized and the
    // page never re-lays out while the slider moves.
    if (heroW > 0 && Math.abs(heroW - state.current.heroW) > 0.5) {
      state.current.heroW = heroW;
      for (const img of images.current) if (img) img.style.width = `${heroW}px`;
      // Captions keep the hero width; the panel's crop hides any overflow while moving.
      for (const cap of captions.current) if (cap) cap.style.width = `${heroW}px`;
    }
    const hw = state.current.heroW || heroW;
    let x = 0;
    let first = true;
    for (const r of rows) {
      const p = panels.current[r.i];
      const img = images.current[r.i];
      const cap = captions.current[r.i];
      if (!p || !img) continue;
      if (r.s <= 0) {
        if (p.style.visibility !== "hidden") p.style.visibility = "hidden";
        continue;
      }
      if (!first) x += GAP * Math.min(r.g, 1);
      first = false;
      const w = usable * (r.s / shareTotal);
      if (p.style.visibility !== "visible") p.style.visibility = "visible";
      p.style.clipPath = `inset(0 ${Math.max(0, W - x - w).toFixed(2)}px 0 ${x.toFixed(2)}px round ${RADIUS}px)`;
      // The image keeps hero size, centred on its window, offset for parallax.
      img.style.transform = `translate3d(${(x + (w - hw) / 2 + r.d * PARALLAX * hw).toFixed(2)}px,0,0)`;
      if (cap) {
        // The caption appears once the move is ~45% done and slides up.
        const c = Math.max(0, Math.min(1, (0.55 - Math.abs(r.d)) / 0.55));
        cap.style.opacity = String(c);
        cap.style.visibility = c > 0.01 ? "visible" : "hidden";
        if (c > 0.01) {
          cap.style.transform = `translate3d(${x.toFixed(2)}px,${((1 - c) * 26).toFixed(2)}px,0)`;
        }
      }
      x += w;
    }
  }, [items, n, measure]);

  const settleIndex = () => ((Math.round(state.current.pos) % n) + n) % n;

  const goTo = useCallback(
    (target: number, opts: { duration?: number; ease?: string } = {}) => {
      tween.current?.kill();
      const duration = reducedMotion() ? 0 : opts.duration ?? DURATION;
      tween.current = gsap.to(state.current, {
        pos: target,
        duration,
        ease: opts.ease ?? "power3.inOut",
        onUpdate: layout,
        onComplete: () => {
          // Keep pos small so it never drifts far from 0..n.
          state.current.pos = ((target % n) + n) % n;
          layout();
          setActive(settleIndex());
        },
      });
      setActive((((Math.round(target) % n) + n) % n));
    },
    [layout, n] // eslint-disable-line react-hooks/exhaustive-deps
  );

  const step = useCallback(
    (dir: 1 | -1) => {
      const base = tween.current?.isActive() ? (tween.current.vars.pos as number) : Math.round(state.current.pos);
      goTo(base + dir);
    },
    [goTo]
  );

  // Layout on mount and whenever the track resizes.
  useEffect(() => {
    measure();
    layout();
    const t = track.current;
    if (!t) return;
    const ro = new ResizeObserver(() => {
      measure();
      layout();
    });
    ro.observe(t);
    return () => ro.disconnect();
  }, [layout, measure]);

  // Intro when the slider first scrolls into view; also tracks visibility for autoplay.
  useEffect(() => {
    const el = root.current;
    if (!el) return;
    let played = false;
    const io = new IntersectionObserver(
      entries => {
        for (const e of entries) {
          visible.current = e.isIntersecting;
          if (e.isIntersecting && !played) {
            played = true;
            if (reducedMotion()) return;
            const tl = gsap.timeline();
            tl.fromTo(track.current, { clipPath: "inset(0 50% 0 50% round 6px)" }, { clipPath: "inset(0 0% 0 0% round 6px)", duration: 1.2, ease: "power3.inOut", clearProps: "clipPath" });
            tl.fromTo(images.current.filter(Boolean), { scale: 1.25 }, { scale: 1, duration: 1.6, ease: "power3.out", clearProps: "scale" }, 0.1);
            if (controls.current) tl.fromTo(controls.current, { y: 18, opacity: 0 }, { y: 0, opacity: 1, duration: 0.7, ease: "power3.out", clearProps: "all" }, 0.75);
          }
        }
      },
      { threshold: 0.25 }
    );
    io.observe(el);
    return () => io.disconnect();
  }, []);

  // Autoplay, paused on hover, focus, drag, when off screen or the tab is hidden.
  useEffect(() => {
    if (reducedMotion() || n < 2) return;
    const id = window.setInterval(() => {
      const el = root.current;
      const focused = el?.contains(document.activeElement);
      if (hovering.current || dragging.current || focused || !visible.current || document.hidden) return;
      step(1);
    }, AUTOPLAY_MS);
    return () => window.clearInterval(id);
  }, [step, n]);

  // Drag with momentum snap.
  useEffect(() => {
    const t = track.current;
    if (!t) return;
    let startX = 0;
    let startPos = 0;
    let lastX = 0;
    let lastT = 0;
    let velocity = 0;
    let moved = false;
    let pointerId = -1;

    const down = (e: PointerEvent) => {
      if (e.button !== 0) return;
      pointerId = e.pointerId;
      tween.current?.kill();
      startX = lastX = e.clientX;
      lastT = performance.now();
      startPos = state.current.pos;
      velocity = 0;
      moved = false;
      dragging.current = true;
    };
    const move = (e: PointerEvent) => {
      if (!dragging.current || e.pointerId !== pointerId) return;
      const dx = e.clientX - startX;
      if (!moved && Math.abs(dx) > 6) {
        moved = true;
        try {
          t.setPointerCapture(pointerId);
        } catch {
          // Pointer already gone (e.g. lifted between events): window listeners still track it.
        }
        t.classList.add("is-dragging");
      }
      if (!moved) return;
      const now = performance.now();
      velocity = (e.clientX - lastX) / Math.max(1, now - lastT);
      lastX = e.clientX;
      lastT = now;
      state.current.pos = startPos - dx / (state.current.width * DRAG_SLIDE);
      layout();
    };
    const up = (e: PointerEvent) => {
      if (!dragging.current || e.pointerId !== pointerId) return;
      dragging.current = false;
      t.classList.remove("is-dragging");
      if (!moved) return;
      // Throw: project ~250ms of velocity, then snap to the nearest slide.
      const projected = state.current.pos - (velocity * 250) / (state.current.width * DRAG_SLIDE);
      goTo(Math.round(projected), { duration: 0.7, ease: "power3.out" });
    };
    // A drag must not also open the panel's link.
    const click = (e: MouseEvent) => {
      if (moved) {
        e.preventDefault();
        e.stopPropagation();
        moved = false;
      }
    };
    t.addEventListener("pointerdown", down);
    window.addEventListener("pointermove", move);
    window.addEventListener("pointerup", up);
    window.addEventListener("pointercancel", up);
    t.addEventListener("click", click, true);
    return () => {
      t.removeEventListener("pointerdown", down);
      window.removeEventListener("pointermove", move);
      window.removeEventListener("pointerup", up);
      window.removeEventListener("pointercancel", up);
      t.removeEventListener("click", click, true);
    };
  }, [goTo, layout]);

  useEffect(() => () => void tween.current?.kill(), []);

  if (!n) return null;

  return (
    <div
      ref={root}
      className="cascade"
      role="region"
      aria-roledescription="carousel"
      aria-label={label}
      tabIndex={0}
      onMouseEnter={() => (hovering.current = true)}
      onMouseLeave={() => (hovering.current = false)}
      onKeyDown={e => {
        if (e.key === "ArrowRight") {
          e.preventDefault();
          step(1);
        } else if (e.key === "ArrowLeft") {
          e.preventDefault();
          step(-1);
        }
      }}
    >
      <div ref={track} className="cascade-track">
        {items.map((it, i) => {
          const isActive = i === active;
          return (
            <div
              key={it.key}
              ref={el => void (panels.current[i] = el)}
              className={`cascade-panel${isActive ? " is-active" : ""}`}
              role="group"
              aria-roledescription="slide"
              aria-label={`${i + 1} of ${n}: ${it.title}`}
              aria-hidden={!isActive}
            >
              <Link
                href={it.href}
                className="cascade-media"
                tabIndex={isActive ? 0 : -1}
                aria-label={it.title}
                draggable={false}
                onClick={e => {
                  // A click on a sliver brings it forward instead of leaving the page.
                  if (!isActive) {
                    e.preventDefault();
                    const d = Math.round(ringDist(i, state.current.pos, n));
                    goTo(Math.round(state.current.pos) + d);
                  }
                }}
              >
                <div ref={el => void (images.current[i] = el)} className="cascade-image">
                  <img src={it.image} alt={it.alt} loading="eager" decoding="async" draggable={false} />
                </div>
              </Link>
              <div ref={el => void (captions.current[i] = el)} className="cascade-caption">
                <small>{it.eyebrow}</small>
                <Link href={it.href} className="cascade-title" tabIndex={isActive ? 0 : -1}>
                  {it.title}
                </Link>
                <div className="cascade-meta">
                  <b>{it.meta}</b>
                  <Link className="button button-small cascade-action" href={it.actionHref} tabIndex={isActive ? 0 : -1}>
                    {it.actionLabel}
                  </Link>
                </div>
              </div>
            </div>
          );
        })}
      </div>
      <div ref={controls} className="cascade-controls">
        <button type="button" className="cascade-btn" aria-label="Previous product" onClick={() => step(-1)}>
          <ArrowLeft size={18} />
        </button>
        <span className="cascade-count" aria-live="polite" aria-atomic="true">
          {active + 1} / {n}
        </span>
        <button type="button" className="cascade-btn" aria-label="Next product" onClick={() => step(1)}>
          <ArrowRight size={18} />
        </button>
      </div>
    </div>
  );
}
