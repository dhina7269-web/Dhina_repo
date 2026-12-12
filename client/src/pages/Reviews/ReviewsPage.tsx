import { ThumbsUp } from "lucide-react";
import { PageIntro } from "@/components/PageIntro";
import { meta } from "@/lib/meta";
import { CountUpValue } from "@/lib/motion/CountUpValue";
import { MOTION } from "@/lib/motion/tokens";
import { reviewRows } from "@/lib/reviews";
import "./ReviewsPage.css";

export function ReviewsPage() {
  meta(
    "Ratings and reviews",
    "Ratings from Oprl Biosciences' IndiaMART listing: 4.9 out of 5 from 40 users."
  );
  return (
    <main>
      <PageIntro
        fx="stars"
        eyebrow="CUSTOMER FEEDBACK"
        title="Ratings from our IndiaMART listing"
        body="4.9 out of 5 from 40 users."
        banner={{ file: "/images/reviews-hero.webp" }}
      />
      <section className="wrap rating-overview">
        <div className="rating-big" aria-label="4.9 out of 5 from 40 users">
          <b>
            <CountUpValue
              target={4.9}
              decimals={1}
              duration={MOTION.reviewCountDuration}
              ariaLabel="4.9"
            />
          </b>
          <span aria-hidden="true">★★★★★</span>
          <small aria-hidden="true">out of 5 · 40 users</small>
        </div>
        <div className="rating-bars">
          {[
            [5, 70],
            [4, 15],
            [3, 13],
            [2, 0],
            [1, 2],
          ].map(([s, v]) => (
            <div key={s}>
              <span>{s} stars</span>
              <i>
                <b style={{ width: `${v}%` }} />
              </i>
              <small>{v}%</small>
            </div>
          ))}
        </div>
        <div className="rating-satisfaction">
          <h3>User Satisfaction</h3>
          {[
            ["Response", 90],
            ["Quality", 100],
            ["Delivery", 100],
          ].map(([k, v]) => (
            <div key={k}>
              <span>{k}</span>
              <b>{v}%</b>
            </div>
          ))}
        </div>
      </section>
      <section className="wrap review-list">
        {reviewRows.map(([name, loc, date, stars, prod, comment, tags], i) => (
          <article key={i} className="review-row">
            <div className="review-number">
              {String(i + 1).padStart(2, "0")}
            </div>
            <div>
              <div className="review-name">
                {name}
                <span>{loc}</span>
              </div>
              <p>
                {prod && <>Product: {prod}</>}
                {comment && <> · “{comment}”</>}
              </p>
              {tags && (
                <div className="review-tags">
                  {tags.split("/").map(t => (
                    <span key={t}>
                      {t} <ThumbsUp size={13} />
                    </span>
                  ))}
                </div>
              )}
            </div>
            <div className="review-stars">
              <span>
                {"★".repeat(stars)}
                {"☆".repeat(5 - stars)}
              </span>
              <small>{stars} / 5</small>
            </div>
            <time>{date}</time>
          </article>
        ))}
      </section>
    </main>
  );
}
