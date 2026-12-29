/* Geometry of the two ribbons that form the OP emblem in "Welcome to OPRL"
   (WelcomeLogo.tsx). Units are those of /images/oprl-logo-white.png.

   A ribbon is a strip between two edges. Its last stretch is exactly the O or
   the P of the logo; before that it follows a loose curve from the side of the
   screen, twisting on the way (back side in a second colour). */

type Pt = [number, number];
type Curve = [Pt, Pt, Pt, Pt];

/** The finished logo shapes, for the resting state. */
export const LOGO_O =
  "M117 13.2C113.3 10.9 109 9.7 104.3 9.7C86.3 9.7 71.7 25 71.7 43.9C71.7 62.9 86.2 78.3 104 78.3C121.8 78.3 136.2 62.9 136.2 43.9C136.2 38.4 134.6 33 131.7 29C127.3 31.4 124.9 35.6 124.6 41C123.9 54 115.3 63.4 104.8 63.4C94.3 63.4 86.2 54.7 86.2 43.8C86.2 33.2 93.8 24.8 104.3 24.8L107.6 24.8C110 20.5 113 16.6 117 13.2Z";
export const LOGO_P =
  "M111.6 58.4C108.6 54 107 48.6 107 43C107 24 120.8 8.6 138.6 8.6C155.7 8.6 168.9 20.8 168.9 36C168.9 51.2 156 63 140 63L136.8 63L136.8 77.9L121.9 77.9C131 71.6 136.6 62.2 138.3 52.4C138.8 49.8 139.9 48.4 142 48C148.5 46.8 152.7 42.6 152.7 36.7C152.7 29.3 146.5 23.4 138.8 23.4C128.5 23.4 121.8 31 121 41.5C120.4 49.4 117.2 55.5 111.6 58.4Z";

const line = (a: Pt, b: Pt): Curve => [a, a, b, b];

/* Outer and inner edge of each letter, piece by piece, in the direction the
   ribbon travels: the O from its top end round to its tip, the P up the stem
   and round the bowl to its tip. */
const O_OUTER: Curve[] = [
  [[117, 13.2], [113.3, 10.9], [109, 9.7], [104.3, 9.7]],
  [[104.3, 9.7], [86.3, 9.7], [71.7, 25], [71.7, 43.9]],
  [[71.7, 43.9], [71.7, 62.9], [86.2, 78.3], [104, 78.3]],
  [[104, 78.3], [121.8, 78.3], [136.2, 62.9], [136.2, 43.9]],
  [[136.2, 43.9], [136.2, 38.4], [134.6, 33], [131.7, 29]],
];
const O_INNER: Curve[] = [
  line([107.6, 24.8], [104.3, 24.8]),
  [[104.3, 24.8], [93.8, 24.8], [86.2, 33.2], [86.2, 43.8]],
  [[86.2, 43.8], [86.2, 54.7], [94.3, 63.4], [104.8, 63.4]],
  [[104.8, 63.4], [115.3, 63.4], [123.9, 54], [124.6, 41]],
  [[124.6, 41], [124.9, 35.6], [127.3, 31.4], [131.7, 29]],
];
const P_OUTER: Curve[] = [
  line([136.8, 77.9], [136.8, 63]),
  line([136.8, 63], [140, 63]),
  [[140, 63], [156, 63], [168.9, 51.2], [168.9, 36]],
  [[168.9, 36], [168.9, 20.8], [155.7, 8.6], [138.6, 8.6]],
  [[138.6, 8.6], [120.8, 8.6], [107, 24], [107, 43]],
  [[107, 43], [107, 48.6], [108.6, 54], [111.6, 58.4]],
];
const P_INNER: Curve[] = [
  [[121.9, 77.9], [131, 71.6], [136.6, 62.2], [138.3, 52.4]],
  [[138.3, 52.4], [138.8, 49.8], [139.9, 48.4], [142, 48]],
  [[142, 48], [148.5, 46.8], [152.7, 42.6], [152.7, 36.7]],
  [[152.7, 36.7], [152.7, 29.3], [146.5, 23.4], [138.8, 23.4]],
  [[138.8, 23.4], [128.5, 23.4], [121.8, 31], [121, 41.5]],
  [[121, 41.5], [120.4, 49.4], [117.2, 55.5], [111.6, 58.4]],
];

const CENTER_X = 120;
const HALF_WIDTH = 7.45;
const STEPS = 28;

const bezier = ([a, b, c, d]: Curve, t: number): Pt => {
  const u = 1 - t;
  const k0 = u * u * u;
  const k1 = 3 * u * u * t;
  const k2 = 3 * u * t * t;
  const k3 = t * t * t;
  return [
    k0 * a[0] + k1 * b[0] + k2 * c[0] + k3 * d[0],
    k0 * a[1] + k1 * b[1] + k2 * c[1] + k3 * d[1],
  ];
};
const sample = (curves: Curve[]) => {
  const pts: Pt[] = [bezier(curves[0], 0)];
  curves.forEach(c => {
    for (let i = 1; i <= STEPS; i++) pts.push(bezier(c, i / STEPS));
  });
  return pts;
};
const smooth = (t: number) => {
  const c = Math.min(1, Math.max(0, t));
  return c * c * (3 - 2 * c);
};

/** One point of the strip: middle, and the vector from there to the outer edge. */
type Rib = { s: number; x: number; y: number; hx: number; hy: number };

export type Ribbon = {
  /** Path data for the front and back sides; q: 0 = off screen, 1 = the letter. */
  draw: (q: number) => { front: string; back: string };
};

/**
 * @param points where the ribbon comes from, x as a share of `reach` from the
 *   middle of the logo, y in logo units; the letter's own start is added.
 * @param reach distance from the middle of the logo to past the screen edge.
 */
function makeRibbon(outer: Curve[], inner: Curve[], points: Pt[], reach: number, turns: number): Ribbon {
  // The letter itself, s = 0 at its start.
  const a = sample(outer);
  const b = sample(inner);
  const letter: Rib[] = [];
  let s = 0;
  a.forEach((p, i) => {
    const x = (p[0] + b[i][0]) / 2;
    const y = (p[1] + b[i][1]) / 2;
    const prev = letter[i - 1];
    if (prev) s += Math.hypot(x - prev.x, y - prev.y);
    letter.push({ s, x, y, hx: (p[0] - b[i][0]) / 2, hy: (p[1] - b[i][1]) / 2 });
  });
  const letterLen = s;

  // The way in: a smooth curve through the points that meets the letter
  // square to its first edge.
  const first = letter[0];
  const hl = Math.hypot(first.hx, first.hy);
  let dir: Pt = [-first.hy / hl, first.hx / hl];
  const ahead = letter[Math.min(12, letter.length - 1)];
  if (dir[0] * (ahead.x - first.x) + dir[1] * (ahead.y - first.y) < 0) dir = [-dir[0], -dir[1]];
  const side = -dir[1] * first.hx + dir[0] * first.hy > 0 ? 1 : -1;
  const via: Pt[] = [...points.map(([x, y]): Pt => [CENTER_X + x * reach, y]), [first.x, first.y]];
  const tangents = via.map((p, i): Pt => {
    if (i === via.length - 1) {
      const l = Math.hypot(p[0] - via[i - 1][0], p[1] - via[i - 1][1]);
      return [dir[0] * l * 1.3, dir[1] * l * 1.3];
    }
    const before = via[Math.max(0, i - 1)];
    const after = via[i + 1];
    const k = i ? 0.5 : 1;
    return [(after[0] - before[0]) * k, (after[1] - before[1]) * k];
  });
  const way: Pt[] = [];
  for (let i = 0; i < via.length - 1; i++) {
    const [p, q, m, n] = [via[i], via[i + 1], tangents[i], tangents[i + 1]];
    const c: Curve = [p, [p[0] + m[0] / 3, p[1] + m[1] / 3], [q[0] - n[0] / 3, q[1] - n[1] / 3], q];
    for (let k = i ? 1 : 0; k <= 60; k++) way.push(bezier(c, k / 60));
  }
  const entry: Rib[] = [];
  let back = 0;
  for (let i = way.length - 2; i >= 0; i--) {
    back -= Math.hypot(way[i + 1][0] - way[i][0], way[i + 1][1] - way[i][1]);
    const from = way[Math.max(0, i - 1)];
    const to = way[i + 1];
    const l = Math.hypot(to[0] - from[0], to[1] - from[1]) || 1;
    entry.push({
      s: back,
      x: way[i][0],
      y: way[i][1],
      hx: (-(to[1] - from[1]) / l) * HALF_WIDTH * side,
      hy: ((to[0] - from[0]) / l) * HALF_WIDTH * side,
    });
  }
  const ribs = [...entry.reverse(), ...letter];
  const entryLen = -ribs[0].s;

  const at = (pos: number, from: number): [Rib, number] => {
    let i = from;
    while (i < ribs.length - 2 && ribs[i + 1].s < pos) i++;
    const p = ribs[i];
    const n = ribs[i + 1];
    const t = Math.min(1, Math.max(0, (pos - p.s) / (n.s - p.s || 1)));
    return [
      {
        s: pos,
        x: p.x + (n.x - p.x) * t,
        y: p.y + (n.y - p.y) * t,
        hx: p.hx + (n.hx - p.hx) * t,
        hy: p.hy + (n.hy - p.hy) * t,
      },
      i,
    ];
  };

  const draw = (q: number) => {
    const sides = { front: "", back: "" };
    // The front end runs ahead and rounds the letter; the tail stays back at
    // the screen edge for a while, then follows it in.
    const head = -entryLen + Math.min(1, q / 0.88) * (letterLen + entryLen);
    const tail = -entryLen * (1 - smooth((q - 0.36) / 0.64));
    if (head - tail < 0.5) return sides;
    const count = Math.max(8, Math.ceil((head - tail) / 1.8));
    let hint = 0;
    let left: string[] = [];
    let right: string[] = [];
    let sign = 0;
    const flush = () => {
      if (left.length > 1) sides[sign < 0 ? "back" : "front"] += `M${left.join("L")}L${right.reverse().join("L")}Z`;
      left = [];
      right = [];
    };
    let prev: Rib | null = null;
    let prevTwist = 1;
    const push = (r: Rib, w: number) => {
      left.push(`${(r.x + r.hx * w).toFixed(2)} ${(r.y + r.hy * w).toFixed(2)}`);
      right.push(`${(r.x - r.hx * w).toFixed(2)} ${(r.y - r.hy * w).toFixed(2)}`);
    };
    for (let i = 0; i <= count; i++) {
      let rib: Rib;
      [rib, hint] = at(tail + ((head - tail) * i) / count, hint);
      // Flat on the letter; further back it turns over, and rolls as it moves.
      const away = smooth(-rib.s / 70);
      const twist = Math.cos(away * ((-rib.s / entryLen) * turns * Math.PI * 2 + (1 - q) * 3));
      const now = twist < 0 ? -1 : 1;
      if (sign && now !== sign && prev) {
        // Close this side exactly where the ribbon is edge-on.
        const t = prevTwist / (prevTwist - twist);
        const edge: Rib = {
          ...rib,
          x: prev.x + (rib.x - prev.x) * t,
          y: prev.y + (rib.y - prev.y) * t,
        };
        push(edge, 0);
        flush();
        sign = now;
        push(edge, 0);
      }
      sign = now;
      push(rib, twist);
      prev = rib;
      prevTwist = twist;
    }
    flush();
    return sides;
  };
  return { draw };
}

/** `reach`: from the middle of the logo to past the screen edge, in logo units. */
export function makeWelcomeRibbons(reach: number): Ribbon[] {
  return [
    // From the right, dipping under the logo's height and up into the O.
    makeRibbon(O_OUTER, O_INNER, [[1, -8], [0.72, 62], [0.42, 4], [0.2, 62]], reach, 1.5),
    // From the left, along the lower half and up the stem of the P.
    makeRibbon(P_OUTER, P_INNER, [[-1, 70], [-0.7, 128], [-0.38, 84], [-0.1, 134]], reach, 1.5),
  ];
}
