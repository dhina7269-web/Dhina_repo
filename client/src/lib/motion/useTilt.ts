import { useEffect, type RefObject } from "react";
import { prefersReducedMotion } from "./usePrefersReducedMotion";

/**
 * 3D perspective pointer tilt for Home category tiles (Effect 10).
 * Throttles updates to requestAnimationFrame; desktop fine pointers only.
 * Tilts up to 4 deg on X/Y toward the pointer while CSS elevates image +6px Z.
 */
export function useTilt(containerRef: RefObject<HTMLElement | null>, active = true) {
  useEffect(() => {
    const root = containerRef.current;
    if (!root || !active || typeof window === "undefined" || prefersReducedMotion()) return;
    if (!window.matchMedia("(hover: hover) and (pointer: fine)").matches) return;

    let raf = 0;
    let activeTile: HTMLElement | null = null;
    let rx = 0;
    let ry = 0;

    const flush = () => {
      raf = 0;
      if (!activeTile) return;
      activeTile.style.setProperty("--rx", `${rx.toFixed(2)}deg`);
      activeTile.style.setProperty("--ry", `${ry.toFixed(2)}deg`);
    };

    const resetTile = (tile: HTMLElement | null) => {
      if (!tile) return;
      tile.classList.remove("is-tilting");
      tile.style.removeProperty("--rx");
      tile.style.removeProperty("--ry");
    };

    const onMove = (e: PointerEvent) => {
      if (e.pointerType !== "mouse") return;
      const tile = (e.target as Element).closest<HTMLElement>(".mosaic-tile");
      if (!tile || !root.contains(tile)) {
        if (activeTile) {
          resetTile(activeTile);
          activeTile = null;
        }
        return;
      }

      if (activeTile && activeTile !== tile) resetTile(activeTile);
      activeTile = tile;
      tile.classList.add("is-tilting");

      const rect = tile.getBoundingClientRect();
      if (!rect.width || !rect.height) return;
      const nx = (e.clientX - rect.left) / rect.width - 0.5;
      const ny = (e.clientY - rect.top) / rect.height - 0.5;
      // Tilt toward pointer: top pulls +rx toward viewer, right pulls +ry toward viewer
      rx = -ny * 8; // max +/- 4 deg
      ry = nx * 8;  // max +/- 4 deg
      if (!raf) raf = requestAnimationFrame(flush);
    };

    const onLeave = (e: PointerEvent) => {
      const tile = (e.target as Element).closest<HTMLElement>(".mosaic-tile");
      if (tile) {
        resetTile(tile);
        if (activeTile === tile) activeTile = null;
      }
    };

    root.addEventListener("pointermove", onMove);
    root.addEventListener("pointerleave", onLeave, true);
    return () => {
      if (raf) cancelAnimationFrame(raf);
      resetTile(activeTile);
      root.removeEventListener("pointermove", onMove);
      root.removeEventListener("pointerleave", onLeave, true);
    };
  }, [containerRef, active]);
}
