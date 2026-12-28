/**
 * Whether the visitor has reached the very bottom of the page. From then on
 * the home page's review section (and the About page's parallax) keeps its
 * final state; all other home page animations always follow the scroll.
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
