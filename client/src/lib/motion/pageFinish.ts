/**
 * Scroll animations stay live, following the scroll in both directions, until
 * the visitor has reached the very bottom of the page. From then on they are
 * finished: they keep their final state and scrolling up is plain scrolling.
 */
let finished = false;

export const isFinished = () => finished;

/** Call while scrolling. */
export function checkFinished() {
  if (finished || window.scrollY <= 0) return finished;
  const bottom = document.documentElement.scrollHeight - window.innerHeight;
  if (window.scrollY >= bottom - 3) finished = true;
  return finished;
}

/** Call when leaving the page, so the next one starts fresh. */
export function resetFinished() {
  finished = false;
}
