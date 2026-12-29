/**
 * The two wide ribbons behind "Welcome to OPRL" (WelcomeLogo.tsx), in a
 * 1600 x 900 box. Solid folded ribbons like the ones that make the logo
 * (welcomeRibbons.ts), in the panel's own blues: each runs in from one side of
 * the screen at its full width, turning as it goes, and shows its light side
 * or its dark side.
 */
export const SILK_W = 1600;
export const SILK_H = 900;
/** Colour stops along a ribbon; its shade follows how far it is turned. */
export const SILK_STOPS = 16;

type Silk = {
  /** Side it comes in from: 1 = left, -1 = right. */
  from: 1 | -1;
  /** Middle of the ribbon at x (0..1 across the box). */
  mid: (x: number) => number;
  /** Half its width. */
  half: number;
  /** Twist angle at x; it is edge-on at odd multiples of 90 degrees. */
  turn: (x: number) => number;
};

const STEP = 20;
const EDGE = 200;
/** Extra turning (radians) that unwinds while the ribbon runs in. */
const SPIN = 4;

const SILKS: Silk[] = [
  // Rises from the lower left, over the logo, to the upper right.
  {
    from: 1,
    mid: x => 620 - 350 * x + 135 * Math.sin(x * 6.6 + 0.2),
    half: 88,
    turn: x => 0.4 + x * 7.2,
  },
  // Falls from the upper left, under the words, to the lower right.
  {
    from: -1,
    mid: x => 250 + 420 * x + 130 * Math.sin(x * 6.4 + 2.4),
    half: 78,
    turn: x => 2.6 + x * 7.4,
  },
];

type Point = [number, number];
const pt = ([x, y]: Point) => `${Math.round(x * 10) / 10} ${Math.round(y * 10) / 10}`;
const mix = (a: number[], b: number[], t: number) =>
  `rgb(${a.map((v, i) => Math.round(v + (b[i] - v) * t)).join()})`;

// Shade when edge-on, and when flat towards the viewer.
const LIGHT = [[40, 98, 139], [62, 128, 172]];
const DARK = [[28, 78, 114], [22, 66, 99]];

/** Ribbon `i`, `q` (0..1) of the way in; 1 = at rest across the whole screen. */
export function drawSilk(i: number, q: number) {
  const { from, mid, half, turn } = SILKS[i];
  const angle = (px: number) => turn(px / SILK_W) + (1 - q) * SPIN * from;
  const end = q * (SILK_W + EDGE * 2);

  const sides = { light: "", dark: "" };
  let one: Point[] = [];
  let two: Point[] = [];
  let lit = true;
  const close = () => {
    if (one.length > 1) {
      sides[lit ? "light" : "dark"] += `M${[...one, ...two.reverse()].map(pt).join("L")}Z`;
    }
  };
  let before = 0;
  for (let run = 0; end > 0; run = Math.min(end, run + STEP)) {
    const px = from > 0 ? run - EDGE : SILK_W + EDGE - run;
    const y = mid(px / SILK_W);
    const face = Math.cos(angle(px));
    // Its width lies square to the way it runs.
    const slope = (mid((px + 1) / SILK_W) - mid((px - 1) / SILK_W)) / 2;
    const w = (half * face) / Math.hypot(1, slope);
    const a: Point = [px + w * slope, y - w];
    const b: Point = [px - w * slope, y + w];
    if (run > 0 && face > 0 !== before > 0) {
      // The edges cross here: end this side and start the other one.
      const k = before / (before - face);
      const pa = one[one.length - 1];
      const pb = two[two.length - 1];
      const ca: Point = [pa[0] + (a[0] - pa[0]) * k, pa[1] + (a[1] - pa[1]) * k];
      const cb: Point = [pb[0] + (b[0] - pb[0]) * k, pb[1] + (b[1] - pb[1]) * k];
      one.push(ca);
      two.push(cb);
      close();
      one = [ca];
      two = [cb];
    }
    lit = face > 0;
    before = face;
    one.push(a);
    two.push(b);
    if (run >= end) break;
  }
  close();

  const flat = Array.from({ length: SILK_STOPS }, (_, k) =>
    Math.abs(Math.cos(angle((k / (SILK_STOPS - 1)) * SILK_W)))
  );
  return {
    ...sides,
    lightStops: flat.map(t => mix(LIGHT[0], LIGHT[1], t)),
    darkStops: flat.map(t => mix(DARK[0], DARK[1], t)),
  };
}
