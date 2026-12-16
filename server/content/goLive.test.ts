import { describe, expect, it } from "vitest";
import { FALLBACK_SITE_ORIGIN, siteOriginFrom } from "@shared/siteOrigin";
import { publicSettings } from "./store";

describe("published settings", () => {
  it("never include the internal alert recipient", () => {
    const out = publicSettings({
      phone: "1", phoneIntl: "+911", whatsapp: "", email: "a@b.c", address: ["x"],
      alertTo: "sales-inbox@company.example", announcement: "Hi",
    });
    expect(out).not.toHaveProperty("alertTo");
    expect(out).toEqual({ phone: "1", phoneIntl: "+911", whatsapp: "", email: "a@b.c", address: ["x"], announcement: "Hi" });
  });
});

describe("site address", () => {
  it("uses SITE_URL without a trailing slash", () => {
    expect(siteOriginFrom("https://www.oprl.example/")).toBe("https://www.oprl.example");
    expect(siteOriginFrom(" http://shop.example ")).toBe("http://shop.example");
  });
  it("falls back when missing, local or not a bare address", () => {
    expect(siteOriginFrom(undefined)).toBe(FALLBACK_SITE_ORIGIN);
    expect(siteOriginFrom("")).toBe(FALLBACK_SITE_ORIGIN);
    expect(siteOriginFrom("http://localhost:3100")).toBe(FALLBACK_SITE_ORIGIN);
    expect(siteOriginFrom("http://127.0.0.1")).toBe(FALLBACK_SITE_ORIGIN);
    expect(siteOriginFrom("www.oprl.example")).toBe(FALLBACK_SITE_ORIGIN);
    expect(siteOriginFrom("https://oprl.example/shop")).toBe(FALLBACK_SITE_ORIGIN);
  });
});
