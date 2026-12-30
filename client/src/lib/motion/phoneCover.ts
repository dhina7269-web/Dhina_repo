/**
 * Page changes on phones: liquid rises over the screen at the tap, the next
 * page is built behind it, and it runs off at the top.
 *
 * Bigger screens reveal the new page behind the wave itself (liquidRise.ts).
 * On a phone that lagged: the screen stood still while a heavy page (Home) was
 * built, and the wave was redrawn over the full screen for every frame. Here
 * only transforms move, which the graphics chip does alone, also while the
 * page behind is busy.
 */
import "./phoneCover.css";

const RISE_MS = 280;
const LEAVE_MS = 420;
/** Taller than the wavy edge, so nothing of it shows at rest. */
const EDGE = 40;

let cover: HTMLElement | null = null;
/** The page to open once the screen is covered. The latest tap wins. */
let pending: (() => void) | null = null;
let covered = false;
/** Set-up work waiting for the new page to be on screen. */
const waiting = new Set<() => void>();

export const isPhoneScreen = () => window.matchMedia("(max-width: 640px)").matches;

const nextPaint = () =>
  new Promise<void>(done => {
    // The timer is for hidden tabs, which get no frames.
    const timer = window.setTimeout(done, 200);
    requestAnimationFrame(() =>
      requestAnimationFrame(() => {
        window.clearTimeout(timer);
        done();
      })
    );
  });
const wait = (ms: number) => new Promise<void>(done => window.setTimeout(done, ms));

/** One piece at a time, so taps and scrolling get their turn in between. */
function runWaiting() {
  const next = waiting.values().next();
  if (next.done) return;
  waiting.delete(next.value);
  try {
    next.value();
  } finally {
    window.setTimeout(runWaiting, 0);
  }
}

/**
 * Run an effect's set-up now or, during a page change on a phone, once the new
 * page is on screen. For parts further down the page. Returns the cleanup.
 */
export function whenPageShown(setup: () => void | (() => void)): () => void {
  if (!covered) return setup() || (() => {});
  let cleanup: void | (() => void);
  const run = () => {
    cleanup = setup();
  };
  waiting.add(run);
  return () => {
    waiting.delete(run);
    cleanup?.();
  };
}

export async function changePageUnderCover(open: () => void) {
  if (pending) {
    pending = open;
    return;
  }
  pending = open;
  cover?.remove();
  const el = document.createElement("div");
  el.className = "liquid-cover";
  el.setAttribute("aria-hidden", "true");
  document.body.append(el);
  cover = el;
  el.animate(
    [{ transform: `translateY(calc(100% + ${EDGE}px))` }, { transform: "translateY(0)" }],
    { duration: RISE_MS, easing: "cubic-bezier(.3, .1, .3, 1)", fill: "both" }
  );
  await wait(RISE_MS + 20);

  const go = pending;
  pending = null;
  covered = true;
  try {
    go();
    await nextPaint();
  } finally {
    covered = false;
    el.animate(
      [{ transform: "translateY(0)" }, { transform: `translateY(calc(-100% - ${EDGE}px))` }],
      { duration: LEAVE_MS, easing: "cubic-bezier(.5, 0, .3, 1)", fill: "both" }
    );
    window.setTimeout(() => {
      el.remove();
      if (cover === el) cover = null;
    }, LEAVE_MS + 40);
    // After the leaving animation has reached the graphics chip.
    void nextPaint().then(runWaiting);
  }
}
