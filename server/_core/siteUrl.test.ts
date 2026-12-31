import { describe, expect, it } from "vitest";
import { siteUrl } from "./siteUrl";

describe("address for links in emails", () => {
  it("uses SITE_URL without a trailing slash", () => {
    expect(siteUrl({ SITE_URL: "https://oprl.example/", NODE_ENV: "production" })).toBe("https://oprl.example");
    expect(siteUrl({ SITE_URL: "https://oprl.example", NODE_ENV: "development" })).toBe("https://oprl.example");
  });
  it("uses this computer during development when SITE_URL is empty", () => {
    expect(siteUrl({ SITE_URL: "", PORT: "3100", NODE_ENV: "development" })).toBe("http://localhost:3100");
  });
  it("never puts a localhost link in a live site's emails", () => {
    expect(siteUrl({ SITE_URL: "", PORT: "3100", NODE_ENV: "production" })).toBe("");
  });
});
