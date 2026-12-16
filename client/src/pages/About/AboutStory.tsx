import { useEffect, useRef } from "react";
import { usePrefersReducedMotion } from "@/lib/motion/usePrefersReducedMotion";
import "./AboutStory.css";

/**
 * The About introduction told as a short scroll story:
 *   1. "OPRL" and "BIOSCIENCES" slide in around a framed photo of the office,
 *      with an index of the page's chapters below;
 *   2. a giant 2012 beside a thin line, a framed stock-room photo and the
 *      founding paragraph;
 *   3. a full-width blue chapter ("20 ORANGE 12") that opens out as it
 *      arrives, with the second paragraph as a large centred statement.
 *
 * The text is the page's existing introduction, unchanged. Each part gets
 * --p (0 → 1) from its place in the viewport; CSS turns that into motion.
 * With reduced motion every part sits at --p: 1.
 */
export function AboutStory() {
  const root = useRef<HTMLElement>(null);
  const reduced = usePrefersReducedMotion();

  useEffect(() => {
    const section = root.current;
    if (!section) return;
    const parts = Array.from(section.querySelectorAll<HTMLElement>("[data-story]"));
    if (reduced) {
      parts.forEach((el) => el.style.setProperty("--p", "1"));
      return;
    }
    let frame = 0;
    const update = () => {
      frame = 0;
      const vh = window.innerHeight;
      parts.forEach((el) => {
        const r = el.getBoundingClientRect();
        // 0 when the part's top reaches the bottom of the screen, 1 once it
        // has risen to the given share of the screen height.
        const end = Number(el.dataset.story) || 0.35;
        const p = Math.min(1, Math.max(0, (vh - r.top) / (vh * (1 - end))));
        el.style.setProperty("--p", p.toFixed(3));
      });
    };
    const schedule = () => {
      if (!frame) frame = requestAnimationFrame(update);
    };
    update();
    window.addEventListener("scroll", schedule, { passive: true });
    window.addEventListener("resize", schedule);
    return () => {
      cancelAnimationFrame(frame);
      window.removeEventListener("scroll", schedule);
      window.removeEventListener("resize", schedule);
    };
  }, [reduced]);

  return (
    <section className="about-lead about-story" ref={root} aria-labelledby="about-intro-title">
      <div className="story-name" data-story="0.3">
        <div className="story-name-stage">
          <span className="story-word story-word-l" aria-hidden="true">OPRL</span>
          <figure className="story-frame story-frame-name">
            <img src="/images/facility-building.webp" alt="Our Office Outside Image" loading="lazy" />
          </figure>
          <span className="story-word story-word-r" aria-hidden="true">BIOSCIENCES</span>
        </div>
        <nav className="story-index" aria-label="On this page">
          <a href="#about-intro">
            <b>Introduction & Profiles</b>
            <i>Company profile</i>
          </a>
          <a href="#about-profile">
            <b>Company profile</b>
            <i>Company details</i>
          </a>
          <a href="#about-work">
            <b>How we work</b>
            <i>Quality & infrastructure</i>
          </a>
        </nav>
      </div>

      <div className="story-year wrap" id="about-intro" data-story="0.4">
        <div className="story-year-head">
          <div className="eyebrow">
            <span />
            COMPANY PROFILE
          </div>
          <h2 id="about-intro-title">Introduction & Profiles</h2>
        </div>
        <div className="story-year-row">
          <span className="story-year-num" aria-hidden="true">2012</span>
          <span className="story-year-line" aria-hidden="true" />
          <div className="story-year-copy">
            <figure className="story-frame story-frame-small">
              <img src="/images/facility-stock.webp" alt="Our Stock" loading="lazy" />
            </figure>
            <p>
              Orange was established in <b>2012</b> to manufacture, supply and
              retail industrial and laboratory equipment. Every product is tested
              for performance and reliability before it reaches the market.
            </p>
          </div>
        </div>
      </div>

      <div className="story-chapter" data-story="0.15">
        <div className="story-chapter-title" aria-hidden="true">
          <span>20</span>
          <b>ORANGE</b>
          <span>12</span>
        </div>
        <p className="story-statement">
          Our team checks raw materials on arrival and inspects every
          finished product, and we take on bulk orders with dependable
          delivery times. The company is led by <b>Mr. Vijay</b>, who is also
          its public face.
        </p>
      </div>
    </section>
  );
}
