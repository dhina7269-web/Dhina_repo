import { useEffect, useRef, type MutableRefObject } from "react";
import { LOGO_O, LOGO_P, makeWelcomeRibbons } from "./welcomeRibbons";
import { drawSilk, SILK_H, SILK_STOPS, SILK_W } from "./welcomeSilk";

const WORDS = ["Welcome", "to", "OPRL"];

const clamp01 = (v: number) => Math.min(1, Math.max(0, v));
/** Eased 0..1 progress of the part of the scroll between `from` and `to`. */
const part = (p: number, from: number, to: number) => {
  const t = clamp01((p - from) / (to - from));
  return t * t * (3 - 2 * t);
};

/**
 * "Welcome to OPRL" (tablet and desktop; phones hide it in HomePage.css).
 * Once the Why OPRL content has scrolled away, two ribbons flow in from the sides of the
 * screen and curl into the O and the P of the logo; then the words rise. Behind
 * them, two wide ribbons in the panel's own blues run in across the screen,
 * already while that content is leaving, so the panel is never empty.
 *
 * `progressRef` comes from useHomeScrollEffects: 1..2 =
 * this builds up, 2..3 = it leaves as Browse by category arrives.
 * `silkRef` (0..1, same source) = the wide ribbons.
 */
export function WelcomeLogo({
  progressRef,
  silkRef,
  reducedMotion,
}: {
  progressRef: MutableRefObject<number>;
  silkRef: MutableRefObject<number>;
  reducedMotion: boolean;
}) {
  const stageRef = useRef<HTMLDivElement>(null);

  useEffect(() => {
    const stage = stageRef.current;
    if (!stage || reducedMotion) return;
    const inner = stage.querySelector<HTMLElement>(".why-welcome-inner")!;
    const bg = stage.querySelector<HTMLElement>(".why-welcome-bg")!;
    const glow = stage.querySelector<HTMLElement>(".why-welcome-glow")!;
    const silks = stage.querySelectorAll<HTMLElement>(".why-welcome-silk");
    const svg = stage.querySelector<SVGSVGElement>(".why-welcome-logo")!;
    const fronts = stage.querySelectorAll<SVGPathElement>(".why-welcome-front");
    const backs = stage.querySelectorAll<SVGPathElement>(".why-welcome-back");
    const fills = stage.querySelectorAll<SVGPathElement>(".why-welcome-fill");
    const words = stage.querySelectorAll<HTMLElement>(".why-welcome-word > span");

    let shown = -1;
    let silkShown = 0;
    let drawn: number[] = [];
    const silkDrawn: number[] = [];
    const silkShaded: number[] = [];
    let ribbons: ReturnType<typeof makeWelcomeRibbons> = [];
    const measure = () => {
      // Logo units from the middle of the logo to past the screen edge.
      const unit = (svg.clientWidth || 260) / svg.viewBox.baseVal.width;
      ribbons = makeWelcomeRibbons(document.documentElement.clientWidth / 2 / unit + 24);
      drawn = [];
      if (shown >= 0) draw(shown);
    };
    const draw = (progress: number) => {
      const p = clamp01(progress - 1);
      const out = part(progress, 2, 2.85);
      inner.style.opacity = String(1 - out);
      inner.style.transform = out ? `translate3d(0, ${-40 * out}px, 0)` : "";
      bg.style.opacity = String(1 - out);
      bg.style.visibility = silkShown > 0 && out < 1 ? "visible" : "hidden";
      glow.style.opacity = String(part(silkShown, 0.1, 0.9));
      silks.forEach((el, i) => {
        const q = clamp01((silkShown - i * 0.12) / 0.88);
        if (q === silkDrawn[i]) return;
        silkDrawn[i] = q;
        const silk = drawSilk(i, q);
        const [dark, light] = Array.from(el.querySelectorAll("path"));
        dark.setAttribute("d", silk.dark);
        light.setAttribute("d", silk.light);
        // Recolouring is the slow part; small steps of it cannot be seen.
        if (q > 0 && q < 1 && Math.abs(q - silkShaded[i]) < 0.04) return;
        silkShaded[i] = q;
        const [darkFill, lightFill] = Array.from(el.querySelectorAll("linearGradient"));
        silk.darkStops.forEach((v, k) => darkFill.children[k].setAttribute("stop-color", v));
        silk.lightStops.forEach((v, k) => lightFill.children[k].setAttribute("stop-color", v));
      });
      ribbons.forEach((ribbon, i) => {
        const q = part(p, 0.14 + i * 0.07, 0.74 + i * 0.07);
        if (q === drawn[i]) return;
        drawn[i] = q;
        const done = q >= 1;
        const sides = done ? { front: "", back: "" } : ribbon.draw(q);
        fronts[i].setAttribute("d", sides.front);
        backs[i].setAttribute("d", sides.back);
        // At rest the exact logo shape takes over (the ribbon ends as it).
        fills[i].style.opacity = done ? "1" : "0";
      });
      words.forEach((el, i) => {
        el.style.transform = `translate3d(0, ${110 * (1 - part(p, 0.74 + i * 0.05, 0.9 + i * 0.05))}%, 0)`;
      });
    };

    // Runs only while the section is near the screen; the short follow-up
    // smooths out mouse-wheel steps.
    let raf = 0;
    let last = 0;
    const tick = (now: number) => {
      const target = progressRef.current;
      const dt = Math.min(0.05, (now - last) / 1000);
      last = now;
      const ease = 1 - Math.exp(-dt * 10);
      const follow = (from: number, to: number) => {
        const v = from + (to - from) * ease;
        return Math.abs(to - v) < 0.0005 ? to : v;
      };
      const next = shown < 0 ? target : follow(shown, target);
      const nextSilk = follow(silkShown, silkRef.current);
      if (next !== shown || nextSilk !== silkShown) {
        shown = next;
        silkShown = nextSilk;
        draw(shown);
      }
      raf = requestAnimationFrame(tick);
    };
    measure();
    draw(progressRef.current);
    const ro = new ResizeObserver(measure);
    ro.observe(stage);
    const io = new IntersectionObserver(([e]) => {
      cancelAnimationFrame(raf);
      bg.classList.toggle("is-live", e.isIntersecting);
      if (!e.isIntersecting) return;
      last = performance.now();
      raf = requestAnimationFrame(tick);
    });
    io.observe(stage);
    return () => {
      io.disconnect();
      ro.disconnect();
      cancelAnimationFrame(raf);
    };
  }, [progressRef, silkRef, reducedMotion]);

  return (
    <div ref={stageRef} className="why-welcome-stage">
      <span className="sr-only">Welcome to OPRL</span>
      {!reducedMotion && (
        <div className="why-welcome-bg" aria-hidden="true">
          <div className="why-welcome-glow" />
          {[0, 1].map(i => (
            <div className="why-welcome-silk" key={i}>
              <svg viewBox={`0 0 ${SILK_W} ${SILK_H}`} preserveAspectRatio="xMidYMid slice">
                {["dark", "light"].map(side => (
                  <linearGradient
                    key={side}
                    id={`silk-${side}-${i}`}
                    gradientUnits="userSpaceOnUse"
                    x1="0"
                    x2={SILK_W}
                    y1="0"
                    y2="0"
                  >
                    {Array.from({ length: SILK_STOPS }, (_, k) => (
                      <stop key={k} offset={k / (SILK_STOPS - 1)} />
                    ))}
                  </linearGradient>
                ))}
                <path fill={`url(#silk-dark-${i})`} />
                <path fill={`url(#silk-light-${i})`} />
              </svg>
            </div>
          ))}
        </div>
      )}
      {!reducedMotion && (
        <div className="why-welcome-inner" aria-hidden="true">
          <svg className="why-welcome-logo" viewBox="70 7 101 73">
            {[LOGO_O, LOGO_P].map(d => (
              <g key={d}>
                <path className="why-welcome-back" />
                <path className="why-welcome-front" />
                <path className="why-welcome-fill" d={d} />
              </g>
            ))}
          </svg>
          <div className="why-welcome-words">
            {WORDS.map(word => (
              <span className="why-welcome-word" key={word}>
                <span>{word}</span>
              </span>
            ))}
          </div>
        </div>
      )}
    </div>
  );
}
