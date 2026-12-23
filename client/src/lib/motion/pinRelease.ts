/**
 * Pinned sections play once. The page is held still while one plays on the
 * way down; scrolling back up over that stretch would only look like a stuck
 * page. So the part of a pin that has been scrolled through is taken out of
 * the page, and the scroll position moves by the same amount in the same
 * frame: nothing on screen changes, and scrolling up is ordinary scrolling.
 *
 * A pin reads `released(name)` to carry on from where it was.
 */
type Pin = {
  /** Page position (scrollY) where the section starts being held. */
  start: () => number;
  /** Pixels of holding still left in the page. */
  left: () => number;
  /** Keep at least this much while the section is still held. */
  keep?: () => number;
  /** Called after `px` more has been released (already counted). */
  onRelease?: (px: number) => void;
};

const pins = new Map<string, Pin>();
const gone = new Map<string, number>();

export const released = (name: string) => gone.get(name) ?? 0;

export function registerPin(name: string, pin: Pin) {
  pins.set(name, pin);
  return () => {
    if (pins.get(name) !== pin) return;
    pins.delete(name);
    gone.delete(name);
  };
}

/** Everything taken out of the page so far. */
export function releasedTotal() {
  let sum = 0;
  gone.forEach(px => (sum += px));
  return sum;
}

/** Released pixels above `y`: adds up to the position in the full-length page. */
export function releasedAbove(y: number) {
  let sum = 0;
  pins.forEach((pin, name) => {
    if (pin.start() <= y + 1) sum += released(name);
  });
  return sum;
}

/** Release every pin, or part of one, that `y` is already past. Returns the pixels removed. */
export function releasePassed(y: number) {
  const done: Array<[string, Pin, number]> = [];
  pins.forEach((pin, name) => {
    const left = pin.left();
    let px = Math.min(Math.max(0, y - pin.start()), left);
    if (px < left) px = Math.min(px, left - (pin.keep?.() ?? 0));
    px = Math.floor(px);
    if (px >= 2) done.push([name, pin, px]);
  });
  // Measure all first, then change the page.
  let sum = 0;
  done.forEach(([name, pin, px]) => {
    gone.set(name, released(name) + px);
    sum += px;
    pin.onRelease?.(px);
  });
  return sum;
}
