import { useEffect, useRef, useState } from "react";
import "./TileGlowBackdrop.css";

/**
 * Background for Browse by category: a light sheet with thin column lines
 * at the top, and a soft blue glow rising from the bottom seen through a
 * grid of frosted glass tiles. Each tile lets through as much glow as its
 * spot calls for, so the glow ends in blocky steps instead of a smooth
 * edge. Static: it is drawn once per size, nothing animates.
 */

/** How much glow reaches a point, 0..1 (x, y as 0..1 of the section). */
function glowAt(x: number, y: number) {
  const blob = (cx: number, cy: number, rx: number, ry: number, k: number) =>
    k * Math.exp(-(((x - cx) / rx) ** 2 + ((y - cy) / ry) ** 2));
  return Math.min(
    1,
    blob(0.3, 1.05, 0.34, 0.42, 1) + // main glow, lower left
      blob(0.82, 1.08, 0.26, 0.34, 0.75) + // second glow, lower right
      blob(0.02, 0.62, 0.12, 0.3, 0.45) + // left edge
      blob(1.0, 0.55, 0.1, 0.25, 0.4), // right edge
  );
}

/** Fixed per-tile wobble, so the steps look hand-placed, not computed. */
function jitter(i: number, j: number) {
  const s = Math.sin(i * 127.1 + j * 311.7) * 43758.5453;
  return s - Math.floor(s) - 0.5;
}

type Tile = { x: number; y: number; a: number };

export function TileGlowBackdrop() {
  const ref = useRef<HTMLDivElement>(null);
  const [grid, setGrid] = useState<{ size: number; tiles: Tile[] }>({ size: 0, tiles: [] });

  useEffect(() => {
    const el = ref.current;
    if (!el) return;
    let last = "";
    const build = () => {
      const w = el.clientWidth;
      const h = el.clientHeight;
      if (!w || !h) return;
      const size = w <= 640 ? 64 : w <= 1100 ? 92 : 120;
      const cols = Math.ceil(w / size) + 1;
      const rows = Math.ceil(h / size) + 1;
      // Columns centred on the section, so the grid sits evenly.
      const offX = (w - cols * size) / 2;
      const key = `${size}|${w}|${h}`;
      if (key === last) return;
      last = key;
      const tiles: Tile[] = [];
      for (let j = 0; j < rows; j++) {
        for (let i = 0; i < cols; i++) {
          const cx = (offX + (i + 0.5) * size) / w;
          const cy = ((j + 0.5) * size) / h;
          let g = glowAt(cx, cy) + jitter(i, j) * 0.22;
          g = Math.max(0, Math.min(1, g));
          // Glow seen through the tile; faint tiles are left out entirely.
          if (g < 0.22) continue;
          tiles.push({ x: offX + i * size, y: j * size, a: Number(Math.min(1, g * 1.05).toFixed(3)) });
        }
      }
      // Every tile paints its own piece of one section-sized glow.
      el.style.setProperty("--tg-w", `${w}px`);
      el.style.setProperty("--tg-h", `${h}px`);
      setGrid({ size, tiles });
    };
    build();
    const ro = new ResizeObserver(build);
    ro.observe(el);
    return () => ro.disconnect();
  }, []);

  return (
    <div className="tile-glow" ref={ref} aria-hidden="true">
      <div className="tg-lines" />
      <div className="tg-glow" />
      <div className="tg-tiles">
        {grid.tiles.map((t) => (
          <span
            key={`${t.x}|${t.y}`}
            className="tg-tile"
            style={{
              left: t.x,
              top: t.y,
              width: grid.size,
              height: grid.size,
              backgroundPosition: `0 0${`, ${-t.x}px ${-t.y}px`.repeat(5)}`,
              // How much of the glow comes through this tile.
              ["--a" as string]: t.a,
            }}
          />
        ))}
      </div>
    </div>
  );
}
