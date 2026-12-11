// Slow, subtle canvas animations that sit behind page headings, one style per page.
// Light by design: ~30fps (20 on phones), fewer shapes on small screens, paused when the
// banner is off screen or the tab is hidden, and not shown at all for reduced motion.
import { useEffect, useRef } from "react";

export type HeadingFxKind =
  | "helix"      // Home: slowly rotating DNA helix
  | "molecules"  // About: floating connected molecules
  | "hexagons"   // Products: moving hexagon pattern
  | "bubbles"    // Category pages: gently rising bubbles
  | "lights"     // Photos: soft drifting light circles
  | "stars"      // Reviews: twinkling stars
  | "network"    // Careers: connecting network dots
  | "ripples";   // Contact: expanding location ripples

type RGB = [number, number, number];
const BLUE: RGB = [13, 71, 121];
const SKY: RGB = [47, 127, 193];
const ORANGE: RGB = [232, 119, 46];
const rgba = (c: RGB, a: number) => `rgba(${c[0]},${c[1]},${c[2]},${Math.max(0, a).toFixed(3)})`;
const rand = (a: number, b: number) => a + Math.random() * (b - a);

type Scene = { draw: (ctx: CanvasRenderingContext2D, t: number, dt: number) => void };
type Make = (w: number, h: number, density: number) => Scene;

/* ---------- Home: DNA helix ---------- */
const helix: Make = (w, h) => {
  const cy = h * 0.5, amp = Math.min(70, h * 0.17), wave = 230, step = 9;
  return {
    draw(ctx, t) {
      const phase = t * 0.45;
      for (let x = -20; x <= w + 20; x += step) {
        const k = (x / wave) * Math.PI * 2 + phase;
        const y1 = cy + Math.sin(k) * amp, y2 = cy - Math.sin(k) * amp;
        const d1 = (Math.cos(k) + 1) / 2, d2 = 1 - d1; // depth 0..1 (1 = front)
        const rung = Math.round(x / step) % 3 === 0;
        if (rung) {
          ctx.strokeStyle = rgba(SKY, 0.10 + 0.08 * Math.min(d1, d2));
          ctx.lineWidth = 1.2;
          ctx.beginPath(); ctx.moveTo(x, y1); ctx.lineTo(x, y2); ctx.stroke();
        }
        ctx.fillStyle = rgba(BLUE, 0.12 + 0.30 * d1);
        ctx.beginPath(); ctx.arc(x, y1, 1.6 + 2.2 * d1, 0, Math.PI * 2); ctx.fill();
        ctx.fillStyle = rgba(rung && Math.round(x / step) % 9 === 0 ? ORANGE : SKY, 0.12 + 0.30 * d2);
        ctx.beginPath(); ctx.arc(x, y2, 1.6 + 2.2 * d2, 0, Math.PI * 2); ctx.fill();
      }
    },
  };
};

/* ---------- About: floating connected molecules ---------- */
const molecules: Make = (w, h, density) => {
  const count = Math.round(Math.max(22, Math.min(56, (w * h) / 11000)) * density);
  const LINK = 125;
  const nodes = Array.from({ length: count }, (_, i) => ({
    x: rand(0, w), y: rand(0, h), vx: rand(-9, 9), vy: rand(-7, 7),
    r: rand(2, 4.2), hot: i % 7 === 0,
  }));
  return {
    draw(ctx, _t, dt) {
      for (const n of nodes) {
        n.x += n.vx * dt; n.y += n.vy * dt;
        if (n.x < -20) n.x = w + 20; else if (n.x > w + 20) n.x = -20;
        if (n.y < -20) n.y = h + 20; else if (n.y > h + 20) n.y = -20;
      }
      ctx.lineWidth = 1.2;
      for (let i = 0; i < nodes.length; i++) for (let j = i + 1; j < nodes.length; j++) {
        const a = nodes[i], b = nodes[j], d = Math.hypot(a.x - b.x, a.y - b.y);
        if (d > LINK) continue;
        ctx.strokeStyle = rgba(BLUE, 0.20 * (1 - d / LINK));
        ctx.beginPath(); ctx.moveTo(a.x, a.y); ctx.lineTo(b.x, b.y); ctx.stroke();
      }
      for (const n of nodes) {
        ctx.fillStyle = rgba(n.hot ? ORANGE : SKY, n.hot ? 0.45 : 0.38);
        ctx.beginPath(); ctx.arc(n.x, n.y, n.r, 0, Math.PI * 2); ctx.fill();
        ctx.strokeStyle = rgba(BLUE, 0.18);
        ctx.beginPath(); ctx.arc(n.x, n.y, n.r + 3, 0, Math.PI * 2); ctx.stroke();
      }
    },
  };
};

/* ---------- Products: moving hexagon pattern ---------- */
const hexagons: Make = (w, h) => {
  const R = 30, hw = Math.sqrt(3) * R, vh = 1.5 * R;
  const hex = (ctx: CanvasRenderingContext2D, cx: number, cy: number, r: number) => {
    ctx.beginPath();
    for (let i = 0; i < 6; i++) {
      const a = Math.PI / 6 + (i * Math.PI) / 3;
      const x = cx + r * Math.cos(a), y = cy + r * Math.sin(a);
      if (i) ctx.lineTo(x, y); else ctx.moveTo(x, y);
    }
    ctx.closePath();
  };
  return {
    draw(ctx, t) {
      const ox = (t * 9) % hw, oy = (t * 5) % (vh * 2);
      ctx.lineWidth = 1.1;
      for (let row = -2; row * vh < h + vh * 2; row++) {
        for (let col = -2; col * hw < w + hw * 2; col++) {
          const cx = col * hw + (row % 2 ? hw / 2 : 0) + ox, cy = row * vh + oy;
          const wave = (Math.sin(cx * 0.012 - t * 0.7) + Math.sin(cy * 0.02 + t * 0.4)) / 2; // -1..1
          const a = 0.06 + 0.14 * Math.max(0, wave);
          ctx.strokeStyle = rgba(wave > 0.85 ? ORANGE : BLUE, wave > 0.85 ? a + 0.06 : a);
          hex(ctx, cx, cy, R - 3);
          ctx.stroke();
        }
      }
    },
  };
};

/* ---------- Category pages: gently rising bubbles ---------- */
const bubbles: Make = (w, h, density) => {
  const count = Math.round(Math.max(12, Math.min(46, w / 34)) * density);
  const make = (start: boolean) => ({
    x: rand(0, w), y: start ? rand(0, h) : h + rand(10, 60), r: rand(3, 13),
    v: rand(10, 24), wob: rand(0, Math.PI * 2), hot: Math.random() < 0.12,
  });
  const list = Array.from({ length: count }, () => make(true));
  return {
    draw(ctx, t, dt) {
      for (let i = 0; i < list.length; i++) {
        const b = list[i];
        b.y -= b.v * dt;
        if (b.y < -20) list[i] = make(false);
        const x = b.x + Math.sin(t * 0.8 + b.wob) * 8;
        const fade = Math.min(1, b.y / (h * 0.35));
        ctx.fillStyle = rgba(b.hot ? ORANGE : SKY, 0.07 * fade);
        ctx.strokeStyle = rgba(b.hot ? ORANGE : BLUE, 0.28 * fade);
        ctx.lineWidth = 1.1;
        ctx.beginPath(); ctx.arc(x, b.y, b.r, 0, Math.PI * 2); ctx.fill(); ctx.stroke();
        ctx.fillStyle = rgba([255, 255, 255], 0.7 * fade);
        ctx.beginPath(); ctx.arc(x - b.r * 0.35, b.y - b.r * 0.35, Math.max(1, b.r * 0.22), 0, Math.PI * 2); ctx.fill();
      }
    },
  };
};

/* ---------- Photos: soft drifting light circles ---------- */
const lights: Make = (w, h, density) => {
  const count = Math.round(8 * density) + 2;
  const list = Array.from({ length: count }, (_, i) => ({
    x: rand(0, w), y: rand(0, h), r: rand(50, 130), vx: rand(-6, 6), vy: rand(-4, 4),
    c: (i % 4 === 0 ? ORANGE : i % 2 ? SKY : BLUE) as RGB, a: rand(0.10, 0.18), ph: rand(0, 6),
  }));
  return {
    draw(ctx, t, dt) {
      for (const l of list) {
        l.x += l.vx * dt; l.y += l.vy * dt;
        if (l.x < -l.r) l.x = w + l.r; else if (l.x > w + l.r) l.x = -l.r;
        if (l.y < -l.r) l.y = h + l.r; else if (l.y > h + l.r) l.y = -l.r;
        const a = l.a * (0.75 + 0.25 * Math.sin(t * 0.5 + l.ph)) * (l.c === ORANGE ? 0.7 : 1);
        const g = ctx.createRadialGradient(l.x, l.y, 0, l.x, l.y, l.r);
        g.addColorStop(0, rgba(l.c, a)); g.addColorStop(1, rgba(l.c, 0));
        ctx.fillStyle = g;
        ctx.beginPath(); ctx.arc(l.x, l.y, l.r, 0, Math.PI * 2); ctx.fill();
      }
    },
  };
};

/* ---------- Reviews: twinkling stars ---------- */
const stars: Make = (w, h, density) => {
  const count = Math.round(Math.max(30, Math.min(80, (w * h) / 8000)) * density);
  const list = Array.from({ length: count }, () => ({
    x: rand(0, w), y: rand(0, h), s: rand(3.5, 8), sp: rand(0.5, 1.3), ph: rand(0, 6), gold: Math.random() < 0.25,
  }));
  const star = (ctx: CanvasRenderingContext2D, x: number, y: number, s: number) => {
    ctx.beginPath();
    ctx.moveTo(x, y - s); ctx.quadraticCurveTo(x, y, x + s, y);
    ctx.quadraticCurveTo(x, y, x, y + s); ctx.quadraticCurveTo(x, y, x - s, y);
    ctx.quadraticCurveTo(x, y, x, y - s); ctx.fill();
  };
  return {
    draw(ctx, t) {
      for (const st of list) {
        const tw = (Math.sin(t * st.sp + st.ph) + 1) / 2; // 0..1
        ctx.fillStyle = st.gold ? rgba([214, 150, 60], 0.14 + 0.5 * tw) : rgba(SKY, 0.12 + 0.45 * tw);
        star(ctx, st.x, st.y, st.s * (0.7 + 0.5 * tw));
      }
    },
  };
};

/* ---------- Careers: connecting network dots ---------- */
const network: Make = (w, h, density) => {
  const gap = density < 1 ? 92 : 78;
  const nodes: { x: number; y: number; bx: number; by: number; ph: number }[] = [];
  for (let y = gap / 2; y < h + gap / 2; y += gap)
    for (let x = gap / 2; x < w + gap / 2; x += gap) {
      const bx = x + rand(-gap * 0.3, gap * 0.3), by = y + rand(-gap * 0.3, gap * 0.3);
      nodes.push({ x: bx, y: by, bx, by, ph: rand(0, 6) });
    }
  const edges: [number, number][] = [];
  nodes.forEach((a, i) => nodes.forEach((b, j) => {
    if (j <= i) return;
    if (Math.hypot(a.bx - b.bx, a.by - b.by) < gap * 1.25 && Math.random() < 0.7) edges.push([i, j]);
  }));
  const pulses = Array.from({ length: Math.max(4, Math.round(edges.length / 10)) }, () => ({ e: Math.floor(rand(0, edges.length)), p: Math.random(), v: rand(0.25, 0.5) }));
  return {
    draw(ctx, t, dt) {
      for (const n of nodes) { n.x = n.bx + Math.sin(t * 0.5 + n.ph) * 4; n.y = n.by + Math.cos(t * 0.4 + n.ph) * 4; }
      ctx.lineWidth = 1;
      ctx.strokeStyle = rgba(BLUE, 0.13);
      ctx.beginPath();
      for (const [i, j] of edges) { ctx.moveTo(nodes[i].x, nodes[i].y); ctx.lineTo(nodes[j].x, nodes[j].y); }
      ctx.stroke();
      for (const n of nodes) { ctx.fillStyle = rgba(SKY, 0.34); ctx.beginPath(); ctx.arc(n.x, n.y, 2.4, 0, Math.PI * 2); ctx.fill(); }
      for (const p of pulses) {
        if (!edges.length) break;
        p.p += p.v * dt;
        if (p.p >= 1) { p.p = 0; p.e = Math.floor(rand(0, edges.length)); }
        const [i, j] = edges[p.e], a = nodes[i], b = nodes[j];
        const x = a.x + (b.x - a.x) * p.p, y = a.y + (b.y - a.y) * p.p;
        ctx.fillStyle = rgba(ORANGE, 0.55 * Math.sin(p.p * Math.PI));
        ctx.beginPath(); ctx.arc(x, y, 2.6, 0, Math.PI * 2); ctx.fill();
      }
    },
  };
};

/* ---------- Contact: expanding location ripples ---------- */
const ripples: Make = (w, h, density) => {
  const spots = (density < 1 ? [[0.78, 0.5]] : [[0.7, 0.42], [0.88, 0.7], [0.56, 0.78]]).map(([fx, fy], i) => ({ x: w * fx, y: h * fy, off: i * 1.3 }));
  const PERIOD = 4.5, MAX = Math.min(150, h * 0.7);
  return {
    draw(ctx, t) {
      for (const s of spots) {
        for (let k = 0; k < 3; k++) {
          const p = ((t + s.off + (k * PERIOD) / 3) % PERIOD) / PERIOD; // 0..1
          ctx.strokeStyle = rgba(k === 0 ? SKY : BLUE, 0.30 * (1 - p));
          ctx.lineWidth = 1.4;
          ctx.beginPath(); ctx.ellipse(s.x, s.y, MAX * p, MAX * p * 0.62, 0, 0, Math.PI * 2); ctx.stroke();
        }
        ctx.fillStyle = rgba(ORANGE, 0.55);
        ctx.beginPath(); ctx.arc(s.x, s.y, 3.6, 0, Math.PI * 2); ctx.fill();
        ctx.fillStyle = rgba(ORANGE, 0.16);
        ctx.beginPath(); ctx.arc(s.x, s.y, 9 + Math.sin(t * 2 + s.off) * 2, 0, Math.PI * 2); ctx.fill();
      }
    },
  };
};

const SCENES: Record<HeadingFxKind, Make> = { helix, molecules, hexagons, bubbles, lights, stars, network, ripples };

export function HeadingFx({ kind }: { kind: HeadingFxKind }) {
  const ref = useRef<HTMLCanvasElement>(null);

  useEffect(() => {
    const canvas = ref.current, host = canvas?.parentElement, ctx = canvas?.getContext("2d");
    if (!canvas || !host || !ctx) return;
    if (window.matchMedia("(prefers-reduced-motion: reduce)").matches) return; // CSS hides it too

    let w = 0, h = 0, dpr = 1, scene: Scene | null = null, frame = 0, visible = false;
    let last = 0, t = Math.random() * 20;
    const small = () => window.innerWidth < 720;

    const resize = () => {
      const box = host.getBoundingClientRect();
      const changed = Math.abs(box.width - w) > 30 || Math.abs(box.height - h) > 30;
      w = box.width; h = box.height;
      dpr = small() ? 1 : Math.min(window.devicePixelRatio || 1, 1.5);
      canvas.width = Math.round(w * dpr); canvas.height = Math.round(h * dpr);
      canvas.style.width = `${w}px`; canvas.style.height = `${h}px`;
      if (changed || !scene) scene = SCENES[kind](w, h, small() ? 0.5 : 1);
      render(0);
    };
    const render = (dt: number) => {
      if (!scene) return;
      ctx.setTransform(dpr, 0, 0, dpr, 0, 0);
      ctx.clearRect(0, 0, w, h);
      scene.draw(ctx, t, dt);
    };
    const loop = (now: number) => {
      frame = 0;
      if (!visible || document.hidden) return;
      const minGap = small() ? 50 : 33; // ~20fps phones, ~30fps desktop
      if (now - last >= minGap) {
        const dt = last ? Math.min(0.1, (now - last) / 1000) : 0;
        last = now; t += dt; render(dt);
      }
      frame = requestAnimationFrame(loop);
    };
    const start = () => { if (!frame && visible && !document.hidden) { last = 0; frame = requestAnimationFrame(loop); } };

    const ro = new ResizeObserver(resize);
    ro.observe(host);
    const io = new IntersectionObserver(([e]) => { visible = e.isIntersecting; start(); });
    io.observe(host);
    document.addEventListener("visibilitychange", start);
    resize();
    return () => {
      ro.disconnect(); io.disconnect();
      document.removeEventListener("visibilitychange", start);
      if (frame) cancelAnimationFrame(frame);
    };
  }, [kind]);

  return <canvas ref={ref} className={`heading-fx fx-${kind}`} aria-hidden="true" />;
}
