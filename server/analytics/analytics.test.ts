import { describe, expect, it } from "vitest";
import { cleanPath, cleanTerm, deviceOf, isBot, placeOf, sourceOf, visitorKey } from "./classify";
import { eventsFrom } from "./http";

const CHROME = "Mozilla/5.0 (Windows NT 10.0; Win64; x64) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/130.0 Safari/537.36";
const IPHONE = "Mozilla/5.0 (iPhone; CPU iPhone OS 18_0 like Mac OS X) AppleWebKit/605.1.15 Version/18.0 Mobile/15E148 Safari/604.1";

describe("website visits", () => {
  it("leaves bots out", () => {
    for (const a of ["", "Mozilla/5.0 (compatible; Googlebot/2.1; +http://www.google.com/bot.html)", "WhatsApp/2.23", "curl/8.0", "facebookexternalhit/1.1"]) expect(isBot(a)).toBe(true);
    expect(isBot(CHROME) || isBot(IPHONE)).toBe(false);
  });
  it("knows the device", () => {
    expect(deviceOf(CHROME)).toBe("computer");
    expect(deviceOf(IPHONE)).toBe("phone");
    expect(deviceOf("Mozilla/5.0 (Linux; Android 14; SM-X200) Chrome/130.0 Safari/537.36")).toBe("tablet");
    expect(deviceOf("Mozilla/5.0 (Linux; Android 14; Pixel 8) Chrome/130.0 Mobile Safari/537.36")).toBe("phone");
  });
  it("names where a visit came from", () => {
    expect(sourceOf("www.google.co.in")).toBe("Google");
    expect(sourceOf("gemini.google.com")).toBe("AI assistant");
    expect(sourceOf("mail.google.com")).toBe("Email");
    expect(sourceOf("dir.indiamart.com")).toBe("IndiaMART");
    expect(sourceOf("")).toBe("Direct");
    expect(sourceOf("notgoogle.example.org")).toBe("notgoogle.example.org");
    expect(sourceOf("www.google.com", "Diwali-Offer<b>")).toBe("Campaign: diwali-offerb");
  });
  it("turns a time zone into a place", () => {
    expect(placeOf("Asia/Calcutta")).toBe("India");
    expect(placeOf("America/Argentina/Buenos_Aires")).toBe("Buenos Aires");
    expect(placeOf("Etc/UTC")).toBeNull();
    expect(placeOf("<x>")).toBeNull();
  });
  it("never keeps the token of a private link, or a query", () => {
    expect(cleanPath("/quote/9-08Zti19udqON7KDZwd4D6E")).toBe("/quote");
    expect(cleanPath("/request/25-abc?x=1")).toBe("/request");
    expect(cleanPath("/products/?q=a%40b.com")).toBe("/products");
    expect(cleanPath("/")).toBe("/");
    expect(cleanPath("/admin/users")).toBeNull();
    expect(cleanPath("https://x.com")).toBeNull();
  });
  it("does not keep a search that may be a person's details", () => {
    expect(cleanTerm("  PCR   Kit ")).toBe("pcr kit");
    expect(cleanTerm("asha@example.com")).toBeNull();
    expect(cleanTerm("+91 98765-43210")).toBeNull();
    expect(cleanTerm("a")).toBeNull();
  });
  it("cannot follow a visitor from one day to the next", () => {
    const day = new Date("2026-12-31T06:00:00Z");
    const key = visitorKey("1.2.3.4", CHROME, day);
    expect(visitorKey("1.2.3.4", CHROME, new Date("2026-12-31T12:00:00Z"))).toBe(key);
    expect(visitorKey("1.2.3.4", CHROME, new Date("2027-01-01T06:00:00Z"))).not.toBe(key);
    expect(visitorKey("1.2.3.5", CHROME, day)).not.toBe(key);
  });
  it("counts each product of a request once", () => {
    const rows = eventsFrom({ type: "request", path: "/contact", products: ["/products/a", "/products/a", "/products/b", "/about"] }, CHROME, "v");
    expect(rows.map(r => r.path)).toEqual(["/products/a", "/products/b"]);
    expect(eventsFrom({ type: "request", path: "/contact" }, CHROME, "v").map(r => r.path)).toEqual(["/contact"]);
    expect(eventsFrom({ type: "view", path: "/" }, "Googlebot/2.1", "v")).toEqual([]);
  });
});
