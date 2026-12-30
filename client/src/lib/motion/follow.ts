/**
 * Lets an animation glide to where the scroll wants it, instead of jumping
 * there. At normal scroll speed it stays right with the hand; after a hard
 * flick, which passes a whole animation within a few frames, it still plays
 * through smoothly at no more than `maxSpeed`.
 *
 * Only for decoration that moves within its section. Anything that has to
 * cancel the scroll pixel for pixel must be set directly.
 */
type Options = {
  /** Roughly how long it trails behind, in seconds. */
  time?: number;
  /** Fastest change, in units per second (progress values run 0..1). */
  maxSpeed?: number;
};

/** All followers move in one shared frame callback, which stops when idle. */
const moving = new Set<(dt: number) => boolean>();
let frame = 0;
let last = 0;
const tick = (now: number) => {
  const dt = Math.min(0.05, Math.max(0.001, (now - last) / 1000));
  last = now;
  moving.forEach(step => {
    if (!step(dt)) moving.delete(step);
  });
  frame = moving.size ? requestAnimationFrame(tick) : 0;
};

export function follow(apply: (value: number) => void, { time = 0.12, maxSpeed = 2.4 }: Options = {}) {
  let value = NaN;
  let target = 0;
  let speed = 0;

  // A critically damped spring: eases in and out, never overshoots.
  const step = (dt: number) => {
    const w = 2 / time;
    const x = w * dt;
    const decay = 1 / (1 + x + 0.48 * x * x + 0.235 * x * x * x);
    const reach = maxSpeed * time;
    const gap = Math.min(reach, Math.max(-reach, value - target));
    const aim = value - gap;
    const temp = (speed + w * gap) * dt;
    speed = (speed - w * temp) * decay;
    const next = aim + (gap + temp) * decay;
    const passed = target > value ? next >= target : next <= target;
    if (passed || (Math.abs(target - next) < 0.0008 && Math.abs(speed) < 0.02)) {
      value = target;
      speed = 0;
      apply(value);
      return false;
    }
    value = next;
    apply(value);
    return true;
  };

  return {
    /** `snap`: go there at once (first run, or while it is off screen). */
    to(next: number, snap = false) {
      target = next;
      if (snap || Number.isNaN(value)) {
        value = next;
        speed = 0;
        moving.delete(step);
      } else if (value !== next && !moving.has(step)) {
        moving.add(step);
        if (!frame) {
          last = performance.now();
          frame = requestAnimationFrame(tick);
        }
      }
      // Also when nothing moves: the page may have been measured again.
      apply(value);
    },
    stop() {
      moving.delete(step);
    },
  };
}
