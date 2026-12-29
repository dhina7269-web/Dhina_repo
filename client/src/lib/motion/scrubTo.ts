import { gsap } from "gsap";
import { ScrollTrigger } from "gsap/ScrollTrigger";

gsap.registerPlugin(ScrollTrigger);

type Options = Omit<ScrollTrigger.Vars, "scrub" | "animation" | "end"> & {
  scrub: number;
  end?: string;
  /** Hold the section still for this many px while the animation plays. */
  hold?: () => number;
};

/**
 * Ties a paused animation to the scroll position like `scrub: smooth`, forward
 * on the way down and back on the way up. With `hold`, the section is pinned
 * meanwhile. Returns a cleanup function.
 */
export function scrubTo(anim: gsap.core.Animation, { scrub, hold, ...trigger }: Options) {
  let at = 0;
  const goTo = (p: number) => {
    if (p === at) return;
    at = p;
    gsap.to(anim, { progress: p, duration: scrub, ease: "power3", overwrite: true });
  };
  const st = ScrollTrigger.create({
    ...trigger,
    ...(hold ? { end: () => `+=${hold()}`, pin: true, pinSpacing: true } : null),
    onUpdate: self => goTo(self.progress),
    onRefresh: self => {
      if (trigger.invalidateOnRefresh) {
        // Measure the start and end sizes again, keeping the same progress.
        const p = anim.progress();
        anim.progress(0).invalidate().progress(p);
      }
      goTo(self.progress);
    },
  });
  return () => {
    st.kill(true);
    gsap.killTweensOf(anim);
  };
}
