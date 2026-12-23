import { gsap } from "gsap";
import { ScrollTrigger } from "gsap/ScrollTrigger";
import { isFinished } from "./pageFinish";
import { registerPin, released } from "./pinRelease";

gsap.registerPlugin(ScrollTrigger);

type Options = Omit<ScrollTrigger.Vars, "scrub" | "animation" | "end"> & {
  scrub: number;
  end?: string;
  /** Hold the section still for `length()` px while the animation plays. */
  hold?: { name: string; length: () => number; onFree?: () => void };
};

/**
 * Ties a paused animation to the scroll position like `scrub: smooth`, until
 * the bottom of the page has been reached (pageFinish.ts). From then on it only
 * goes forward: scrolling back up never rewinds it.
 * With `hold`, the section is pinned meanwhile and let go for good afterwards
 * (see pinRelease.ts). Returns a cleanup function.
 */
export function scrubOnce(anim: gsap.core.Animation, { scrub, hold, ...trigger }: Options) {
  let best = 0;
  const goTo = (p: number) => {
    if (p === best || (p < best && isFinished())) return;
    best = p;
    gsap.to(anim, { progress: best, duration: scrub, ease: "power3", overwrite: true });
  };
  const left = () => (hold ? Math.max(0, hold.length() - released(hold.name)) : 0);
  const follow = (self: ScrollTrigger) => {
    if (!hold) return goTo(self.progress);
    // Part of the hold may already have been taken out of the page.
    const total = Math.max(1, hold.length());
    goTo(self.progress > 0 ? Math.min(1, (total - left() * (1 - self.progress)) / total) : 0);
  };
  const remeasure = () => {
    if (!trigger.invalidateOnRefresh) return;
    // Measure the start and end sizes again, keeping the same progress.
    const at = anim.progress();
    anim.progress(0).invalidate().progress(at);
  };

  let st = ScrollTrigger.create({
    ...trigger,
    ...(hold ? { end: () => `+=${left()}`, pin: true, pinSpacing: true } : null),
    onUpdate: follow,
    onRefresh: self => {
      remeasure();
      follow(self);
    },
  });

  let held = Boolean(hold);
  const unregister =
    hold &&
    registerPin(hold.name, {
      start: () => st.start,
      left: () => (held ? st.end - st.start : 0),
      onRelease: () => {
        if (left() > 2) return;
        // All of it played: an ordinary section from here on.
        held = false;
        goTo(1);
        st.kill(true);
        st = ScrollTrigger.create({ trigger: trigger.trigger, start: trigger.start, onRefresh: remeasure });
        hold.onFree?.();
      },
    });

  return () => {
    unregister?.();
    st.kill(true);
    gsap.killTweensOf(anim);
  };
}
