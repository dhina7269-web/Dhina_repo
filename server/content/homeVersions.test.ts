import { describe, expect, it } from "vitest";
import { cleanLayout, cleanTexts, homePictures, sectionOrder } from "../../shared/homeContent";

describe("home page versions", () => {
  it("stores only what differs from the original", () => {
    expect(cleanTexts({ "why.eyebrow": "WHY OPRL", "cta.button": " Ask us ", nope: "x" })).toEqual({ "cta.button": "Ask us" });
    expect(cleanLayout({ order: ["categories", "range", "steps", "videos", "reviews", "cta"], hidden: [], space: { videos: {} } })).toEqual({});
  });
  it("lists every section once, whatever order was saved", () => {
    expect(sectionOrder({ order: ["cta", "cta", "videos"] })).toEqual(["cta", "videos", "categories", "range", "steps", "reviews"]);
  });
  it("finds the pictures of both versions", () => {
    expect(
      homePictures({
        desktop: { texts: { "why.image": "/images/a.webp", "why.eyebrow": "x" } },
        mobile: { texts: { "range.2.image": "/images/b.webp" }, slides: [{ image: "/images/c.webp", tone: "dark", title: "t", em: "", subtitle: "" }] },
      })
    ).toEqual(["/images/a.webp", "/images/b.webp", "/images/c.webp"]);
  });
});
