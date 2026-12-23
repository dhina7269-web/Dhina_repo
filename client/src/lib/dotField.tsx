// Decorative dotted background that reacts to the mouse (or a finger on touch screens).
// Dots near the pointer grow, drift away from it and take on an accent colour, then ease back.
// Purely visual: aria-hidden, pointer-events none, paused when off screen, static for reduced motion.
import { useEffect, useRef } from "react";

export type DotVariant = "hero" | "panel" | "steps" | "intro" | "strip" | "grid";

type Config = {
  gap: number;          // distance between dots (px)
  size: number;         // base dot radius (px)
  grow: number;         // extra radius at the pointer (px)
  push: number;         // how far dots move away from the pointer (px)
  radius: number;       // reach of the pointer effect (px)
  base: [number, number, number, number];   // rgba of resting dots
  accent: [number, number, number, number]; // rgba at the pointer
  offset: boolean;      // stagger every other row (honeycomb-like)
  fade?: "center" | "edges"; // optional fade of resting dots
};

const CONFIGS: Record<DotVariant, Config> = {
  // Home hero: wide blue grid that turns orange around the pointer
  hero:  { gap: 26, size: 1.3, grow: 3.2, push: 10, radius: 170, base: [13, 71, 121, .22], accent: [232, 119, 46, .9], offset: false, fade: "edges" },
  // Grey "why" panel: fine, dense navy dots turning blue
  panel: { gap: 16, size: 1, grow: 2.2, push: 6, radius: 140, base: [10, 42, 71, .16], accent: [13, 71, 121, .85], offset: false },
  // Steps: staggered orange dots turning deep blue
  steps: { gap: 24, size: 1.4, grow: 3, push: 12, radius: 180, base: [13, 71, 121, .16], accent: [232, 119, 46, .8], offset: true, fade: "edges" },
  // Page banners on inner pages: staggered blue dots turning orange
  intro: { gap: 20, size: 1.2, grow: 2.6, push: 8, radius: 150, base: [13, 71, 121, .20], accent: [232, 119, 46, .85], offset: true },
  // Rating / quote strips: sparse large dots
  strip: { gap: 30, size: 1.8, grow: 3, push: 8, radius: 150, base: [13, 71, 121, .14], accent: [232, 119, 46, .75], offset: false },
  // Section cards: even blue grid, faint, with an orange glow that drifts
  grid:  { gap: 22, size: 1.2, grow: 2.6, push: 8, radius: 170, base: [13, 71, 121, .15], accent: [232, 119, 46, .7], offset: false, fade: "edges" },
};

const mix = (a: number, b: number, t: number) => a + (b - a) * t;

// ambient: when the pointer is not over the card, a soft glow drifts slowly across the dots
// (runs only while the card is on screen and the tab is visible; off for reduced motion).
export function DotField({ variant, ambient = false }: { variant: DotVariant; ambient?: boolean }) {
  const ref = useRef<HTMLCanvasElement>(null);

  useEffect(() => {
    const canvas = ref.current;
    const host = canvas?.parentElement;
    const ctx = canvas?.getContext("2d");
    if (!canvas || !host || !ctx) return;
    const cfg = CONFIGS[variant];
    const still = window.matchMedia("(prefers-reduced-motion: reduce)").matches;

    let w = 0, h = 0, dpr = 1;
    let target = { x: -9999, y: -9999 };   // where the pointer is
    let pos = { x: -9999, y: -9999 };      // eased pointer position
    let strength = 0, strengthTarget = 0;  // 0 = resting, 1 = full effect
    let frame = 0, visible = false, inside = false, last = 0, clock = Math.random() * 50;
    const small = () => window.innerWidth < 720;
    const live = ambient && !still;

    const resize = () => {
      const box = host.getBoundingClientRect();
      dpr = live && small() ? 1 : Math.min(window.devicePixelRatio || 1, 2);
      w = box.width; h = box.height;
      canvas.width = Math.round(w * dpr); canvas.height = Math.round(h * dpr);
      canvas.style.width = `${w}px`; canvas.style.height = `${h}px`;
      paintRestingLayer();
      draw();
    };

    // One dot: resting at (x0, y0) when t = 0, grown, pushed and recoloured
    // towards the accent as t goes to 1.
    const paintDot = (c: CanvasRenderingContext2D, x0: number, y0: number, t: number, dx: number, dy: number, d: number) => {
      const { size, grow, push, base, accent, fade } = cfg;
      const x = x0 + (t ? (dx / d) * push * t : 0), y = y0 + (t ? (dy / d) * push * t : 0), r = size + grow * t;
      let alpha = mix(base[3], accent[3], t);
      if (fade === "edges") {
        const ex = Math.min(x0, w - x0) / (w * 0.18), ey = Math.min(y0, h - y0) / (h * 0.25);
        alpha *= Math.max(0.15, Math.min(1, ex, ey));
      }
      c.fillStyle = `rgba(${Math.round(mix(base[0], accent[0], t))},${Math.round(mix(base[1], accent[1], t))},${Math.round(mix(base[2], accent[2], t))},${alpha.toFixed(3)})`;
      c.beginPath(); c.arc(x, y, r, 0, Math.PI * 2); c.fill();
    };

    // The resting grid never changes between resizes: draw it once to an
    // offscreen canvas and copy it each frame. Only the dots within reach of
    // the pointer (or the ambient glow) are then cleared and redrawn, instead
    // of building a colour string and filling every one of thousands of dots
    // 30-60 times a second.
    let resting: HTMLCanvasElement | null = null;
    const paintRestingLayer = () => {
      resting ??= document.createElement("canvas");
      resting.width = canvas.width; resting.height = canvas.height;
      const rc = resting.width && resting.height ? resting.getContext("2d") : null;
      // A hidden host has no size; drawImage() throws on a 0x0 canvas.
      if (!rc) { resting = null; return; }
      rc.setTransform(dpr, 0, 0, dpr, 0, 0);
      rc.clearRect(0, 0, w, h);
      const { gap, offset } = cfg;
      const cols = Math.ceil(w / gap) + 1, rows = Math.ceil(h / gap) + 1;
      for (let row = 0; row < rows; row++) {
        const y0 = row * gap + gap / 2;
        const shift = offset && row % 2 ? gap / 2 : 0;
        for (let col = 0; col < cols; col++) {
          paintDot(rc, col * gap + gap / 2 + shift - (offset ? gap / 4 : 0), y0, 0, 0, 0, 1);
        }
      }
    };

    const near: number[] = [];
    const draw = () => {
      ctx.setTransform(1, 0, 0, 1, 0, 0);
      ctx.clearRect(0, 0, canvas.width, canvas.height);
      if (resting) ctx.drawImage(resting, 0, 0);
      ctx.setTransform(dpr, 0, 0, dpr, 0, 0);
      if (strength <= 0.001) return;
      const { gap, size, radius, offset } = cfg;
      const cols = Math.ceil(w / gap) + 1, rows = Math.ceil(h / gap) + 1;
      const r2 = radius * radius;
      // Only rows and columns that can fall inside the pointer's reach.
      const rowFrom = Math.max(0, Math.floor((pos.y - radius) / gap) - 1);
      const rowTo = Math.min(rows - 1, Math.ceil((pos.y + radius) / gap) + 1);
      const colFrom = Math.max(0, Math.floor((pos.x - radius) / gap) - 2);
      const colTo = Math.min(cols - 1, Math.ceil((pos.x + radius) / gap) + 2);
      near.length = 0;
      for (let row = rowFrom; row <= rowTo; row++) {
        const y0 = row * gap + gap / 2;
        const shift = offset && row % 2 ? gap / 2 : 0;
        for (let col = colFrom; col <= colTo; col++) {
          const x0 = col * gap + gap / 2 + shift - (offset ? gap / 4 : 0);
          const dx = x0 - pos.x, dy = y0 - pos.y, d2 = dx * dx + dy * dy;
          if (d2 >= r2) continue;
          const d = Math.sqrt(d2) || 1;
          let t = (1 - d / radius); t = t * t * (3 - 2 * t) * strength; // smoothstep
          near.push(x0, y0, t, dx, dy, d);
        }
      }
      // Lift these dots off the copied grid first (all of them, so no clear
      // cuts into a dot already redrawn), then draw them moved.
      const pad = size + 2;
      if (resting) for (let i = 0; i < near.length; i += 6) ctx.clearRect(near[i] - pad, near[i + 1] - pad, pad * 2, pad * 2);
      for (let i = 0; i < near.length; i += 6) paintDot(ctx, near[i], near[i + 1], near[i + 2], near[i + 3], near[i + 4], near[i + 5]);
    };

    const wander = () => ({
      x: w * (0.5 + 0.42 * Math.sin(clock * 0.11)),
      y: h * (0.5 + 0.38 * Math.sin(clock * 0.17 + 1.3)),
    });
    const tick = (now?: number) => {
      frame = 0;
      if (live) {
        if (!visible || document.hidden) return;
        if (now && last && now - last < (small() ? 50 : 33)) { frame = requestAnimationFrame(tick); return; }
        const dt = now && last ? Math.min(0.1, (now - last) / 1000) : 0;
        last = now || 0; clock += dt;
        if (!inside) { target = wander(); strengthTarget = 0.6; }
      }
      pos.x = pos.x < -9000 ? target.x : mix(pos.x, target.x, 0.18);
      pos.y = pos.y < -9000 ? target.y : mix(pos.y, target.y, 0.18);
      strength = mix(strength, strengthTarget, 0.12);
      draw();
      const settling = Math.abs(strength - strengthTarget) > 0.005 || Math.abs(pos.x - target.x) > 0.5 || Math.abs(pos.y - target.y) > 0.5;
      if ((settling || live) && visible) frame = requestAnimationFrame(tick);
    };
    const kick = () => { if (!frame && visible) { last = 0; frame = requestAnimationFrame(tick); } };

    const onMove = (e: PointerEvent) => {
      if (!visible) return;
      const box = host.getBoundingClientRect();
      const x = e.clientX - box.left, y = e.clientY - box.top;
      inside = x >= -40 && y >= -40 && x <= box.width + 40 && y <= box.height + 40;
      if (inside || !live) { target = { x, y }; strengthTarget = inside ? 1 : 0; }
      kick();
    };
    const onLeave = () => { inside = false; if (!live) strengthTarget = 0; kick(); };

    const ro = new ResizeObserver(resize);
    ro.observe(host);
    const io = new IntersectionObserver(([entry]) => {
      visible = entry.isIntersecting;
      if (!visible) { if (!live) { strengthTarget = 0; strength = 0; draw(); } }
      else if (live) kick();
    });
    io.observe(host);
    const onVis = () => { if (live) kick(); };
    document.addEventListener("visibilitychange", onVis);
    resize();
    if (!still) {
      window.addEventListener("pointermove", onMove, { passive: true });
      document.documentElement.addEventListener("pointerleave", onLeave);
      window.addEventListener("blur", onLeave);
    }
    return () => {
      ro.disconnect(); io.disconnect();
      if (frame) cancelAnimationFrame(frame);
      window.removeEventListener("pointermove", onMove);
      document.documentElement.removeEventListener("pointerleave", onLeave);
      window.removeEventListener("blur", onLeave);
      document.removeEventListener("visibilitychange", onVis);
    };
  }, [variant, ambient]);

  return <canvas ref={ref} className={`dot-field dot-${variant}`} aria-hidden="true" />;
}

// Molecule network: drifting nodes joined by thin bonds. Near the pointer, nodes turn orange,
// drift gently towards it and draw bonds to it. Calmer in the middle so the heading stays readable.
export function MoleculeField() {
  const ref = useRef<HTMLCanvasElement>(null);

  useEffect(() => {
    const canvas = ref.current;
    const host = canvas?.parentElement;
    const ctx = canvas?.getContext("2d");
    if (!canvas || !host || !ctx) return;
    const still = window.matchMedia("(prefers-reduced-motion: reduce)").matches;
    const BLUE = [13, 71, 121], ORANGE = [232, 119, 46];
    const LINK = 130, REACH = 180;

    type Node = { x: number; y: number; vx: number; vy: number; r: number; heat: number };
    let nodes: Node[] = [];
    let w = 0, h = 0, dpr = 1, frame = 0, visible = false;
    const mouse = { x: -9999, y: -9999, on: false };

    const seed = () => {
      const count = Math.max(28, Math.min(110, Math.round((w * h) / 13000)));
      nodes = Array.from({ length: count }, () => ({
        x: Math.random() * w, y: Math.random() * h,
        vx: (Math.random() - 0.5) * 0.35, vy: (Math.random() - 0.5) * 0.35,
        r: 1.6 + Math.random() * 1.8, heat: 0,
      }));
    };

    const resize = () => {
      const box = host.getBoundingClientRect();
      const changed = Math.abs(box.width - w) > 40 || Math.abs(box.height - h) > 40;
      dpr = Math.min(window.devicePixelRatio || 1, 2);
      w = box.width; h = box.height;
      canvas.width = Math.round(w * dpr); canvas.height = Math.round(h * dpr);
      canvas.style.width = `${w}px`; canvas.style.height = `${h}px`;
      if (changed || !nodes.length) seed();
      draw();
    };

    // softer in the centre (where the heading and search sit), full strength towards the edges
    const calm = (x: number, y: number) => {
      const dx = (x - w / 2) / (w * 0.36), dy = (y - h / 2) / (h * 0.42);
      return Math.min(1, 0.35 + 0.65 * Math.min(1, Math.sqrt(dx * dx + dy * dy)));
    };
    const rgba = (c: number[], a: number) => `rgba(${c[0]},${c[1]},${c[2]},${a.toFixed(3)})`;
    const mixC = (a: number[], b: number[], t: number) => a.map((v, i) => Math.round(v + (b[i] - v) * t));

    const step = () => {
      for (const n of nodes) {
        n.x += n.vx; n.y += n.vy;
        if (n.x < -20) n.x = w + 20; else if (n.x > w + 20) n.x = -20;
        if (n.y < -20) n.y = h + 20; else if (n.y > h + 20) n.y = -20;
        let target = 0;
        if (mouse.on) {
          const dx = mouse.x - n.x, dy = mouse.y - n.y, d = Math.hypot(dx, dy);
          if (d < REACH) { target = 1 - d / REACH; n.x += dx * 0.006 * target; n.y += dy * 0.006 * target; }
        }
        n.heat += (target - n.heat) * 0.12;
      }
    };

    const draw = () => {
      ctx.setTransform(dpr, 0, 0, dpr, 0, 0);
      ctx.clearRect(0, 0, w, h);
      ctx.lineWidth = 1;
      for (let i = 0; i < nodes.length; i++) {
        const a = nodes[i];
        for (let j = i + 1; j < nodes.length; j++) {
          const b = nodes[j], dx = a.x - b.x, dy = a.y - b.y, d2 = dx * dx + dy * dy;
          if (d2 > LINK * LINK) continue;
          const t = 1 - Math.sqrt(d2) / LINK, heat = Math.max(a.heat, b.heat);
          ctx.strokeStyle = rgba(mixC(BLUE, ORANGE, heat), (0.20 + 0.35 * heat) * t * calm((a.x + b.x) / 2, (a.y + b.y) / 2));
          ctx.beginPath(); ctx.moveTo(a.x, a.y); ctx.lineTo(b.x, b.y); ctx.stroke();
        }
      }
      for (const n of nodes) {
        if (n.heat > 0.05 && mouse.on) {
          ctx.strokeStyle = rgba(ORANGE, 0.45 * n.heat);
          ctx.beginPath(); ctx.moveTo(n.x, n.y); ctx.lineTo(mouse.x, mouse.y); ctx.stroke();
        }
        ctx.fillStyle = rgba(mixC(BLUE, ORANGE, n.heat), (0.45 + 0.5 * n.heat) * calm(n.x, n.y));
        ctx.beginPath(); ctx.arc(n.x, n.y, n.r + 1.6 * n.heat, 0, Math.PI * 2); ctx.fill();
      }
    };

    const loop = () => { step(); draw(); frame = visible && !document.hidden ? requestAnimationFrame(loop) : 0; };
    const start = () => { if (!still && !frame && visible && !document.hidden) frame = requestAnimationFrame(loop); };

    const onMove = (e: PointerEvent) => {
      const box = host.getBoundingClientRect();
      mouse.x = e.clientX - box.left; mouse.y = e.clientY - box.top;
      mouse.on = mouse.x >= 0 && mouse.y >= 0 && mouse.x <= box.width && mouse.y <= box.height;
    };
    const onLeave = () => { mouse.on = false; };

    const ro = new ResizeObserver(resize);
    ro.observe(host);
    const io = new IntersectionObserver(([entry]) => { visible = entry.isIntersecting; start(); });
    io.observe(host);
    resize();
    window.addEventListener("pointermove", onMove, { passive: true });
    document.documentElement.addEventListener("pointerleave", onLeave);
    window.addEventListener("blur", onLeave);
    document.addEventListener("visibilitychange", start);
    return () => {
      ro.disconnect(); io.disconnect();
      if (frame) cancelAnimationFrame(frame);
      window.removeEventListener("pointermove", onMove);
      document.documentElement.removeEventListener("pointerleave", onLeave);
      window.removeEventListener("blur", onLeave);
      document.removeEventListener("visibilitychange", start);
    };
  }, []);

  return <canvas ref={ref} className="dot-field molecule-field" aria-hidden="true" />;
}
