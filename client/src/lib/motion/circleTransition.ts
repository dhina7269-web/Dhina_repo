/**
 * Blue circle reveal between pages: a circle grows from the clicked spot until
 * it fills the screen, the page is swapped under it, then a round opening
 * grows from the same spot to show the new page.
 */
const COVER_MS = 520;
const REVEAL_MS = 620;
const MAIN = "#1668b5";
/** Thin light edge around the circle and the opening. */
const LIGHT = "#8fc7f2";
const SVG_NS = "http://www.w3.org/2000/svg";

type Point = { x: number; y: number };

let overlay: SVGSVGElement | null = null;
let covering = false;
/** The page change to make once covered; a newer click replaces it. */
let pendingSwap: (() => void) | null = null;
let run = 0;
let lastClick: (Point & { at: number }) | null = null;

if (typeof window !== "undefined") {
  window.addEventListener(
    "click",
    e => {
      let { clientX: x, clientY: y } = e;
      // Enter on a focused link gives no position: use the middle of the link.
      if (e.detail === 0 && e.target instanceof Element) {
        const r = e.target.getBoundingClientRect();
        x = r.left + r.width / 2;
        y = r.top + r.height / 2;
      }
      lastClick = { x, y, at: performance.now() };
    },
    true
  );
}

/** The clicked spot; the middle of the screen for Back/Forward. */
function takeOrigin(): Point {
  const click = lastClick;
  lastClick = null;
  const w = window.innerWidth;
  const h = window.innerHeight;
  if (!click || performance.now() - click.at > 3000) return { x: w / 2, y: h / 2 };
  return { x: Math.min(w, Math.max(0, click.x)), y: Math.min(h, Math.max(0, click.y)) };
}

const easeIn = (t: number) => t * t * (3 - 2 * t) * 0.5 + t * t * 0.5;
const easeOut = (t: number) => 1 - Math.pow(1 - t, 2.4) * (1 + 0.4 * t);

/** Runs `step(0..1)` every frame; the timer finishes it in a background tab. */
function tween(ms: number, step: (t: number) => void) {
  return new Promise<void>(resolve => {
    const start = performance.now();
    let raf = 0;
    const finish = () => {
      cancelAnimationFrame(raf);
      window.clearTimeout(timer);
      step(1);
      resolve();
    };
    const timer = window.setTimeout(finish, ms + 200);
    const frame = () => {
      const t = (performance.now() - start) / ms;
      if (t >= 1) return finish();
      step(t);
      raf = requestAnimationFrame(frame);
    };
    step(0);
    raf = requestAnimationFrame(frame);
  });
}

const nextFrames = () =>
  Promise.race([
    new Promise(resolve => requestAnimationFrame(() => requestAnimationFrame(resolve))),
    new Promise(resolve => window.setTimeout(resolve, 150)),
  ]);

function build({ x, y }: Point) {
  const el = document.createElementNS(SVG_NS, "svg");
  el.setAttribute("class", "m-circle-reveal");
  el.setAttribute("aria-hidden", "true");
  el.style.cssText =
    "position:fixed;inset:0;width:100%;height:100%;z-index:2147482000;pointer-events:none";
  const circle = (color: string) => {
    const c = document.createElementNS(SVG_NS, "circle");
    c.setAttribute("cx", String(x));
    c.setAttribute("cy", String(y));
    c.setAttribute("r", "0");
    c.setAttribute("fill", color);
    el.appendChild(c);
    return c;
  };
  const light = circle(LIGHT);
  const main = circle(MAIN);
  document.body.appendChild(el);
  return { el, light, main };
}

/** Covers the screen, runs `swap` (the page change), then opens onto the new page. */
export async function circleTransition(swap: () => void) {
  pendingSwap = swap;
  if (covering) return;
  covering = true;
  const mine = ++run;
  overlay?.remove();
  const origin = takeOrigin();
  // Far enough to reach the farthest corner, with room for a resize meanwhile.
  const reach =
    Math.hypot(
      Math.max(origin.x, window.innerWidth - origin.x),
      Math.max(origin.y, window.innerHeight - origin.y)
    ) + 40;
  const edge = Math.max(10, reach * 0.035);
  const { el, light, main } = build(origin);
  overlay = el;

  await tween(COVER_MS, t => {
    const r = easeIn(t) * reach;
    light.setAttribute("r", String(r + edge * Math.min(1, t * 4)));
    main.setAttribute("r", String(r));
  });
  covering = false;
  const go = pendingSwap;
  pendingSwap = null;
  try {
    go?.();
    // Let the new page paint under the cover first, so the opening runs smoothly.
    await nextFrames();
    if (mine !== run) return;
    // Now rings: `hole` = the opening, the blue around it always fills the screen.
    const band = reach * 2;
    const ring = (c: SVGCircleElement, hole: number, width: number) => {
      c.setAttribute("r", String(hole + width / 2));
      c.setAttribute("stroke-width", String(width));
    };
    for (const [c, color] of [[light, LIGHT], [main, MAIN]] as const) {
      c.setAttribute("fill", "none");
      c.setAttribute("stroke", color);
    }
    await tween(REVEAL_MS, t => {
      if (mine !== run) return;
      const hole = easeOut(t) * (reach + edge);
      ring(main, hole, band);
      ring(light, Math.max(0, hole - edge), edge + 1);
    });
  } finally {
    el.remove();
    if (overlay === el) overlay = null;
  }
}
