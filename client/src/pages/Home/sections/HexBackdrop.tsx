import "./HexBackdrop.css";

/**
 * Background for Browse by category: deep blue with glowing hexagon
 * outlines with rounded corners, some partly off the edges. Static SVG,
 * nothing animates. Wide screens and phones get their own layout.
 */

/** Pointy-top hexagon outline around (cx, cy), radius r, rounded corners. */
function hexPath(cx: number, cy: number, r: number) {
  const pts = Array.from({ length: 6 }, (_, i) => {
    const a = (Math.PI / 180) * (60 * i - 90);
    return [cx + r * Math.cos(a), cy + r * Math.sin(a)];
  });
  const k = 0.14; // how much of each side the rounding takes
  const lerp = (p: number[], q: number[], t: number) =>
    [p[0] + (q[0] - p[0]) * t, p[1] + (q[1] - p[1]) * t].map(v => v.toFixed(1)).join(",");
  let d = "";
  pts.forEach((p, i) => {
    const prev = pts[(i + 5) % 6];
    const next = pts[(i + 1) % 6];
    d += `${i ? "L" : "M"}${lerp(p, prev, k)} Q${p[0].toFixed(1)},${p[1].toFixed(1)} ${lerp(p, next, k)} `;
  });
  return d + "Z";
}

type Hex = { cx: number; cy: number; r: number; o: number };

// Around the edges, so the middle where the tiles sit stays calm.
const WIDE: Hex[] = [
  { cx: 170, cy: 150, r: 220, o: 0.7 }, // upper left
  { cx: 1330, cy: 60, r: 230, o: 1 }, // upper right
  { cx: 1530, cy: 430, r: 170, o: 0.55 }, // right
  { cx: 1250, cy: 760, r: 200, o: 0.9 }, // lower right
  { cx: 60, cy: 700, r: 190, o: 0.6 }, // lower left
];

const MID: Hex[] = [
  { cx: 110, cy: 70, r: 190, o: 0.7 },
  { cx: 740, cy: 120, r: 200, o: 1 },
  { cx: 20, cy: 640, r: 170, o: 0.6 },
  { cx: 800, cy: 760, r: 180, o: 0.75 },
  { cx: 300, cy: 1150, r: 190, o: 0.85 },
];

const TALL: Hex[] = [
  { cx: 330, cy: 120, r: 160, o: 0.9 },
  { cx: 30, cy: 520, r: 140, o: 0.6 },
  { cx: 380, cy: 900, r: 150, o: 0.75 },
  { cx: 40, cy: 1280, r: 150, o: 0.65 },
  { cx: 340, cy: 1560, r: 160, o: 0.85 },
];

function Layer({ hexes, box, cls }: { hexes: Hex[]; box: string; cls: string }) {
  return (
    <svg className={cls} viewBox={box} preserveAspectRatio="xMidYMid slice">
      {hexes.map((h, i) => {
        const d = hexPath(h.cx, h.cy, h.r);
        return (
          <g key={i} opacity={h.o}>
            {/* wide soft halo, then the bright line */}
            <path className="hb-halo" d={d} />
            <path className="hb-line" d={d} />
          </g>
        );
      })}
    </svg>
  );
}

export function HexBackdrop() {
  return (
    <div className="hex-backdrop" aria-hidden="true">
      <Layer hexes={WIDE} box="0 0 1600 860" cls="hb-wide" />
      <Layer hexes={MID} box="0 0 820 1160" cls="hb-mid" />
      <Layer hexes={TALL} box="0 0 400 1700" cls="hb-tall" />
    </div>
  );
}
