import { useEffect, useRef, useState } from "react";
import { gsap } from "gsap";
import { ScrollTrigger } from "gsap/ScrollTrigger";
import { ArrowRight, BadgeCheck, MessagesSquare, Star, Truck } from "lucide-react";
import { Link } from "wouter";
import { CountUpValue } from "@/lib/motion/CountUpValue";
import { MOTION } from "@/lib/motion/tokens";
import { reviewRows, satisfaction } from "@/lib/reviews";
import { useHome } from "@/lib/homeContent";
import "./ReviewPhone.css";

import { follow } from "@/lib/motion/follow";
import { isFinished } from "@/lib/motion/pageFinish";
import { registerPin, released } from "@/lib/motion/pinRelease";

gsap.registerPlugin(ScrollTrigger);

const FACT_ICONS: Record<string, typeof Truck> = { Response: MessagesSquare, Quality: BadgeCheck, Delivery: Truck };

/** At most five messages. */
const COUNT = 5;
/** Reviews that name a product, oldest first; one with written words is kept
 * for last, so it lands on top. */
const NOTES = (() => {
  const rows = reviewRows.filter(r => r[4]);
  const worded = rows.filter(r => r[5]).slice(0, 1);
  const rest = rows.filter(r => !r[5]).slice(0, COUNT - worded.length);
  return [...rest.reverse(), ...worded];
})();
/** Emojis that fit each message: by its words, else by its product. */
const EMOJI_SETS: [RegExp, string[]][] = [
  [/good|great|excellent|nice/i, ["👍", "🧬", "😊", "⭐", "🎉", "👏"]],
  [/teaching/i, ["🎓", "📚", "✏️", "💡", "🔬", "📖"]],
  [/electrophoresis|gel/i, ["⚡", "🔬", "📊", "🧬", "🔌", "⚙️"]],
  [/microbio/i, ["🦠", "🧫", "🔬", "🧪", "🧤", "💧"]],
  [/chemical|reagent/i, ["⚗️", "🧪", "🥼", "💧", "🥽", "✨"]],
  [/dna|rna|extraction/i, ["🧬", "🧪", "🔬", "💧", "🧫", "✨"]],
];
const emojisFor = (words: string, product: string) =>
  (EMOJI_SETS.find(([re]) => re.test(words)) ??
    EMOJI_SETS.find(([re]) => re.test(product)) ?? [null, ["🔬", "🧪", "⭐", "👍", "🧫", "✨"]])[1];
/** How many notifications fit on the phone's screen. */
const FIT = 4;
/** Shortest time between two messages, so a fast scroll still brings them one by one. */
const PACE_MS = 320;
/** Share of the pinned scroll before the first notification, and for each. */
const FIRST = 0.04;
const STEP = 0.19;
const MOVING = "(prefers-reduced-motion: no-preference) and (min-height: 561px)";

/** "27-July-26" → "27 Jul 2026"; anything else as typed. */
const shortDate = (d: string) => {
  const [day, month, year] = d.split("-");
  if (!Number(day) || !month || !/^\d\d$/.test(year ?? "")) return d;
  return `${Number(day)} ${month.slice(0, 3)} 20${year}`;
};

/** The phone's clock: the visitor's own time. */
function useClock() {
  const [now, setNow] = useState(() => new Date());
  useEffect(() => {
    const t = window.setInterval(() => setNow(new Date()), 20000);
    return () => window.clearInterval(t);
  }, []);
  // 12-hour like a phone lock screen: "3:47" with a small "PM" after it.
  const parts = now.toLocaleTimeString("en-US", { hour: "numeric", minute: "2-digit", hour12: true }).split(/\s+/);
  return {
    time: parts[0],
    period: (parts[1] ?? "").toUpperCase(),
    day: now.toLocaleDateString("en-GB", { weekday: "long", day: "numeric", month: "long" }),
  };
}

/**
 * Customer reviews as phone notifications. The section is pinned while a
 * hand brings a phone up from below; then each review pops in at the top of
 * its screen and pushes the earlier ones down, with emojis that suit it
 * floating beside the phone until the next one arrives. This plays only on
 * the way down: scrolling back up leaves everything as it is. It is ready to
 * play again once the section is below the screen, until the bottom of the
 * page has been reached; then it stays finished. With
 * reduced motion, or on very short screens, the phone is simply shown with
 * the latest notifications on it.
 *
 * The hand is a photo; the phone is drawn over it so it stays sharp.
 */
export function ReviewPhone() {
  const { ht } = useHome();
  const root = useRef<HTMLElement>(null);
  const unit = useRef<HTMLDivElement>(null);
  const phone = useRef<HTMLDivElement>(null);
  const head = useRef<HTMLDivElement>(null);
  const [shown, setShown] = useState(0);
  const { time, period, day } = useClock();

  // The heading and the results rise once, when the text comes into view.
  useEffect(() => {
    const el = head.current;
    if (!el) return;
    const io = new IntersectionObserver(
      ([e]) => {
        if (!e.isIntersecting) return;
        el.classList.add("is-in");
        io.disconnect();
      },
      { threshold: 0.35 }
    );
    io.observe(el);
    return () => io.disconnect();
  }, []);

  useEffect(() => {
    const el = root.current;
    const hand = unit.current;
    if (!el || !hand) return;
    const mm = gsap.matchMedia();
    mm.add(MOVING, () => {
      let count = 0;
      let wanted = 0;
      let timer = 0;
      const next = () => {
        timer = 0;
        if (count >= wanted) return;
        count += 1;
        setShown(count);
        // A short buzz when a new one arrives.
        phone.current?.animate(
          [0, -0.9, 0.8, -0.6, 0.4, 0].map(d => ({ transform: `rotate(calc(var(--tilt) + ${d}deg))` })),
          { duration: 320, easing: "ease-out" }
        );
        timer = window.setTimeout(next, PACE_MS);
      };
      let rise = 0;
      const stage = el.firstElementChild as HTMLElement;
      const left = () => el.offsetHeight - stage.offsetHeight;
      const unregister = registerPin("reviews", {
        start: () => el.getBoundingClientRect().top + window.scrollY,
        left,
        onRelease: () => el.style.setProperty("--rp-gone", `${released("reviews")}px`),
      });
      const lift = gsap.fromTo(
        hand,
        { y: () => window.innerHeight * 0.85, rotation: 16 },
        { y: 0, rotation: 0, ease: "power2.out", duration: 1, paused: true }
      );
      // Glides up, also when the section is reached with one hard flick.
      const glide = follow(p => void lift.progress(p), { time: 0.2, maxSpeed: 1.7 });
      glide.to(0, true);
      // Both only ever go forward; see the reset below.
      ScrollTrigger.create({
        trigger: el,
        start: "top 65%",
        end: "top -12%",
        onUpdate: self => {
          if (self.progress <= rise) return;
          rise = self.progress;
          glide.to(rise);
        },
      });
      ScrollTrigger.create({
        trigger: el,
        start: "top top",
        end: "bottom bottom",
        onUpdate: self => {
          // Part of the section may already have been taken out of the page.
          const gone = released("reviews");
          const rest = left();
          const p = self.progress > 0 ? (gone + self.progress * rest) / Math.max(1, gone + rest) : 0;
          const n = Math.min(NOTES.length, Math.floor((p - FIRST) / STEP) + 1);
          if (n <= wanted) return;
          wanted = n;
          if (!timer) next();
        },
      });
      // Back above the section, out of sight: ready to play again.
      ScrollTrigger.create({
        trigger: el,
        start: "top bottom",
        onLeaveBack: () => {
          if (isFinished()) return;
          window.clearTimeout(timer);
          timer = 0;
          count = 0;
          wanted = 0;
          rise = 0;
          lift.invalidate();
          glide.to(0, true);
          setShown(0);
        },
      });
      return () => {
        unregister();
        window.clearTimeout(timer);
        glide.stop();
        el.style.removeProperty("--rp-gone");
        setShown(NOTES.length);
      };
    });
    if (!window.matchMedia(MOVING).matches) setShown(NOTES.length);
    return () => mm.revert();
  }, []);

  return (
    <section className="review-phone" ref={root}>
      <div className="rp-stage">
        <div className="wrap rp-inner">
          <div className="rp-head" ref={head}>
            <div className="eyebrow">
              <span />
              {ht("reviews.eyebrow")}
            </div>
            <h2 aria-label={ht("reviews.heading")}>
              {ht("reviews.heading").split(/\s+/).map((w, i) => (
                <span key={i} className="rp-word" aria-hidden="true">
                  <span style={{ "--i": i } as React.CSSProperties}>{w}</span>
                </span>
              ))}
            </h2>
            <div className="rp-score">
              <div className="rp-rating" role="img" aria-label="4.9 out of 5">
                <CountUpValue target={4.9} decimals={1} duration={MOTION.reviewCountDuration} ariaLabel="4.9" />
                <small aria-hidden="true">/5</small>
              </div>
              <p>
                Ratings from our IndiaMART listing
                <span> · </span>
                <b>40 users</b>
              </p>
            </div>
            <dl className="rp-facts">
              {satisfaction.map(([label, value], i) => {
                const Icon = FACT_ICONS[label] ?? BadgeCheck;
                return (
                  <div key={label} style={{ "--i": i } as React.CSSProperties}>
                    <dt>
                      <Icon aria-hidden="true" />
                      satisfied with <b>{label.toLowerCase()}</b>
                    </dt>
                    <dd>
                      {value}
                      <small>%</small>
                    </dd>
                  </div>
                );
              })}
            </dl>
            <Link className="button button-outline" href="/reviews">
              Read the reviews <ArrowRight size={16} />
            </Link>
          </div>
        </div>
        <div className="rp-unit" ref={unit}>
          <img
            className="rp-hand"
            src="/images/review-hand-phone.webp"
            alt=""
            width={1280}
            height={1280}
            loading="lazy"
            decoding="async"
          />
          <div className="rp-emojis" aria-hidden="true">
            {NOTES.map(([, , , , product, words], i) => (
              <div key={i} className={shown === i + 1 ? "is-on" : shown > i + 1 ? "is-past" : ""}>
                {emojisFor(words, product).map((e, k) => (
                  <span key={k} style={{ "--k": k } as React.CSSProperties}>
                    <i>{e}</i>
                  </span>
                ))}
              </div>
            ))}
          </div>
          <div className="rp-phone" ref={phone}>
            <div className="rp-screen" aria-hidden="true">
              <i className="rp-notch" />
              <b>{time}{period && <small>{period}</small>}</b>
              <span>{day}</span>
            </div>
            <ul className="rp-notes" aria-label="Customer reviews">
              {NOTES.map(([name, place, date, stars, product, words], i) => {
                const age = shown - 1 - i;
                const state = age < 0 ? " is-waiting" : age === 0 ? " is-new" : age >= FIT ? " is-gone" : "";
                return (
                  <li key={i} className={`rp-note${state}`} style={{ "--age": Math.max(0, age) } as React.CSSProperties}>
                    <img src="/images/oprl-logo-v3.png" alt="" loading="lazy" />
                    <div>
                      <div className="rp-line">
                        <span className="rp-stars" role="img" aria-label={`${stars} out of 5 stars`}>
                          {Array.from({ length: 5 }, (_, s) => (
                            <Star key={s} className={s < stars ? "is-on" : ""} aria-hidden="true" />
                          ))}
                        </span>
                        <time>{shortDate(date)}</time>
                      </div>
                      <b>{words ? `“${words}”` : product}</b>
                      <small>
                        {words ? `${product} · ${name}` : `${name}, ${place.split(",")[0]}`}
                      </small>
                    </div>
                  </li>
                );
              })}
            </ul>
          </div>
        </div>
      </div>
    </section>
  );
}
