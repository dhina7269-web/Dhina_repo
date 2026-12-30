import { describe, expect, it } from "vitest";
import { priceValue, type Product } from "../../client/src/lib/catalogueCore";
import { nearestStop, priceStops, rupees } from "../../client/src/lib/priceScale";
import { relatedProducts } from "../../client/src/lib/relatedProducts";

const product = (id: number, name: string, category: string, price: string) =>
  ({ id, slug: String(id), name, category, price }) as unknown as Product;

describe("price slider stops", () => {
  it("runs from the cheapest to the dearest, always upwards", () => {
    for (const [min, max] of [[40, 650000], [40, 3000], [6000, 26000], [100, 5000], [0, 4_200_000]]) {
      const stops = priceStops(min, max);
      expect(stops[0]).toBe(min);
      expect(stops.at(-1)).toBe(max);
      expect(stops.every((s, i) => !i || s > stops[i - 1])).toBe(true);
    }
  });
  it("gives most of its length to prices up to 25,000", () => {
    const stops = priceStops(40, 650000);
    expect(nearestStop(stops, 25000) / (stops.length - 1)).toBeGreaterThan(0.6);
  });
  it("copes with one price for everything", () => expect(priceStops(500, 500)).toEqual([500]));
  it("reads and writes Indian amounts", () => {
    expect(priceValue(product(1, "a", "b", "1,62,200"))).toBe(162200);
    expect(priceValue(product(1, "a", "b", ""))).toBe(0);
    expect(rupees(650000)).toBe("₹6,50,000");
  });
});

describe("related products", () => {
  const rocker = product(1, "Gel Rocker Dual Tier", "Rockers", "35,400");
  const list = [
    rocker,
    product(2, "Vortex Mixer", "Rockers", "9,000"),
    product(3, "Gel Rocker without timer", "Rockers", "26,800"),
    product(4, "Gel Rocker without timer", "Rockers", "20,000"),
    product(5, "Gel Rocker Tray", "Spares", "900"),
    product(6, "Tris Buffer", "Reagents", "35,000"),
  ];
  it("puts the most similar of its category first, then similar names elsewhere", () => {
    expect(relatedProducts(list, rocker).map(p => p.id)).toEqual([3, 2, 5]);
  });
});
