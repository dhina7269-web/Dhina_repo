import { describe, expect, it } from "vitest";
import rawProducts from "../../client/src/data/products.json";
import { brochurePdf, textWidth, wrapText } from "../../client/src/lib/brochurePdf";
import { brand, ownBrochure, price, sku, withSlugs, type SourceProduct } from "../../client/src/lib/catalogueCore";

const company = { name: "Oprl", address: "Chennai", phone: "1", email: "a@b.c", website: "example.com" };
const read = (b: Uint8Array) => Buffer.from(b).toString("latin1");

describe("product brochure", () => {
  it("does not use IndiaMART links, but keeps our own", () => {
    expect(ownBrochure({ brochure: "https://pdf.indiamart.com/impdf/1/2/a.pdf" })).toBe("");
    expect(ownBrochure({ brochure: "https://example.com/a.pdf" })).toBe("https://example.com/a.pdf");
    expect(ownBrochure({})).toBe("");
  });

  it("makes a complete PDF for every product", () => {
    for (const p of withSlugs(rawProducts as SourceProduct[])) {
      const pdf = read(brochurePdf({ ...p, brand: brand(p), code: sku(p), price: price(p), company }));
      expect(pdf.startsWith("%PDF-1.4"), p.slug).toBe(true);
      expect(pdf, p.slug).not.toMatch(/\bNaN\b|undefined|Infinity/);
      // Every object is where the table at the end says it is.
      const start = Number(pdf.match(/startxref\n(\d+)/)![1]);
      const offsets = [...pdf.slice(start).matchAll(/^(\d{10}) 00000 n/gm)].map(m => Number(m[1]));
      offsets.forEach((o, i) => expect(pdf.startsWith(`${i + 1} 0 obj`, o), p.slug).toBe(true));
    }
  });

  it("breaks lines within the width, also inside a very long word", () => {
    for (const l of wrapText(`Kit ${"A".repeat(200)} for α and β`, 10, 100)) expect(textWidth(l, 10)).toBeLessThanOrEqual(100);
  });
});
