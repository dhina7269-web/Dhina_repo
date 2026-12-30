import { describe, expect, it } from "vitest";
import type { Product } from "../../client/src/lib/catalogueCore";
import { matchesSearch, refineOptions, searchProducts } from "../../client/src/lib/productSearch";

const product = (id: number, name: string, category: string, code = "") =>
  ({ id, slug: String(id), name, category, additional: [], specs: code ? [["Model Name/Number", code]] : [] }) as unknown as Product;

const list = [
  product(1, "Mouse Interleukin 10 IL10 ELISA Kit", "Elisa Kit"),
  product(2, "Mouse Interleukin 6 IL 6 ELISA Kit", "Elisa Kit"),
  product(3, "Electrophoresis Digital Power Supply 300V/400mA", "Electrophoresis Power Supply", "DPS3004"),
  product(4, "Pro CheMol- Tris Buffer (pH 8)", "Laboratory Reagents", "OP-5236-100ml"),
];
const ids = (q: string) => searchProducts(list, q).map(p => p.id);

describe("product search", () => {
  it("finds a name however it is spaced or hyphenated", () => {
    for (const q of ["IL-6", "il6", "IL 6", "interleukin-6"]) expect(ids(q)).toEqual([2]);
  });
  it("takes words in any order and unfinished words", () => {
    expect(ids("elisa mouse il6")).toEqual([2]);
    expect(ids("electro pow")).toEqual([3]);
    expect(ids("phoresis")).toEqual([3]);
  });
  it("finds catalogue numbers while they are typed", () => {
    expect(ids("DPS30")).toEqual([3]);
    expect(ids("op-52")).toEqual([4]);
  });
  it("needs every word", () => {
    expect(ids("mouse buffer")).toEqual([]);
  });
  it("shows no suggestions, but filters nothing out, for an empty search", () => {
    expect(ids(" - ")).toEqual([]);
    expect(matchesSearch(list[0], " ")).toBe(true);
  });
});

describe("refine options", () => {
  const branded = [
    { ...list[0], specs: [["Brand", "Elabscience"]] },
    { ...list[1], specs: [["Brand", "Orange"]] },
    { ...list[2], specs: [["Brand", "Orange"]] },
  ] as unknown as Product[];
  const of = (q: string, cat = "", br = "") => {
    const r = refineOptions(branded, q, cat, br);
    return { found: r.found, cats: Object.fromEntries(r.categories), brands: Object.fromEntries(r.brands) };
  };

  it("offers nothing when the search finds nothing", () => {
    expect(of("hospital chairs")).toEqual({ found: 0, cats: {}, brands: {} });
  });
  it("offers everything without a search", () => {
    expect(of("")).toEqual({
      found: 3,
      cats: { "Elisa Kit": 2, "Electrophoresis Power Supply": 1 },
      brands: { Elabscience: 1, Orange: 2 },
    });
  });
  it("offers only what the search has", () => {
    expect(of("mouse")).toEqual({ found: 2, cats: { "Elisa Kit": 2 }, brands: { Elabscience: 1, Orange: 1 } });
  });
  it("counts what a click would show, given the other choice", () => {
    expect(of("", "Elisa Kit", "Orange")).toEqual({
      found: 3,
      cats: { "Elisa Kit": 1, "Electrophoresis Power Supply": 1 },
      brands: { Elabscience: 1, Orange: 1 },
    });
  });
  it("keeps a choice listed when the search leaves it empty", () => {
    expect(of("mouse", "Electrophoresis Power Supply").cats).toEqual({ "Elisa Kit": 2, "Electrophoresis Power Supply": 0 });
  });
});
