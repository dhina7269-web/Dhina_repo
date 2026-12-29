/**
 * Liquid rise between pages: the new page fills the screen from the bottom
 * behind a moving wave, like liquid filling a tube. It animates the browser's
 * own picture of the new page (View Transitions), so nothing on the page moves.
 */
const RISE_MS = 800;
/** Steps the browser glides between; every step has the same number of points. */
const FRAMES = 28;
const POINTS = 32;

const ease = (t: number) => t * t * (3 - 2 * t);

/** The part of the screen that is filled at `t` (0 = empty, 1 = full). */
function fillPath(t: number, w: number, h: number) {
  // Shallower waves on narrow screens; always one and a half waves across.
  const amp = Math.min(26, Math.max(12, w * 0.022));
  // Starts just below the screen and ends just above it.
  const level = h + amp * 1.5 - ease(t) * (h + amp * 3);
  // Well past the lower edge: on phones the browser's bar can hide meanwhile.
  const bottom = h + 300;
  let d = `M0 ${bottom}`;
  for (let i = 0; i <= POINTS; i++) {
    const u = i / POINTS;
    const wave =
      Math.sin(u * Math.PI * 3 + t * 7) * amp + Math.sin(u * Math.PI * 7 - t * 5) * amp * 0.3;
    d += `L${(u * w).toFixed(1)} ${(level + wave).toFixed(1)}`;
  }
  return `path("${d}L${w} ${bottom}Z")`;
}

/** Call once the transition is ready. Cancel it when the transition is over. */
export function playLiquidRise() {
  const w = window.innerWidth;
  const h = window.innerHeight;
  return document.documentElement.animate(
    { clipPath: Array.from({ length: FRAMES + 1 }, (_, i) => fillPath(i / FRAMES, w, h)) },
    { duration: RISE_MS, fill: "both", pseudoElement: "::view-transition-new(root)" }
  );
}
