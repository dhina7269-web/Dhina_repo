import { describe, expect, it } from "vitest";
import { resetLinkBase } from "./router";
import { diffFields } from "../activity/store";

describe("password reset link address", () => {
  it("always uses SITE_URL when it is set, whatever the request says", () => {
    expect(resetLinkBase("evil.example", { SITE_URL: "https://oprl.in/" })).toBe("https://oprl.in");
  });

  it("refuses to build a link in production without SITE_URL", () => {
    expect(resetLinkBase("oprl.in", { NODE_ENV: "production" })).toBeNull();
    expect(resetLinkBase("localhost:3100", { NODE_ENV: "production" })).toBeNull();
  });

  it("accepts only a localhost Host header during development", () => {
    expect(resetLinkBase("localhost:3100", { NODE_ENV: "development" })).toBe("http://localhost:3100");
    expect(resetLinkBase("127.0.0.1", {})).toBe("http://127.0.0.1");
    expect(resetLinkBase("evil.example", { NODE_ENV: "development" })).toBeNull();
    expect(resetLinkBase("localhost.evil.example", {})).toBeNull();
    expect(resetLinkBase(undefined, {})).toBeNull();
  });
});

describe("activity diff", () => {
  it("lists only the fields that changed, summarising lists", () => {
    const before = { name: "Kit A", price: "100", images: ["a.webp"], hidden: false };
    const after = { name: "Kit A", price: "120", images: ["a.webp", "b.webp"], hidden: false };
    expect(diffFields(before, after, ["name", "price", "images", "hidden"])).toEqual({
      price: { from: "100", to: "120" },
      images: { from: "1 item", to: "2 items" },
    });
  });

  it("treats empty and missing values alike", () => {
    expect(diffFields({ unit: null }, { unit: undefined }, ["unit"])).toEqual({});
  });
});
