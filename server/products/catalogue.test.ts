import { describe, expect, it } from "vitest";
import { buildLegacyRedirects, countCatalogueDiff, legacyProductPath, mergeCardImages, ownImagesOf, pickCardImage, productPathOf, remapPhotos, slugify, stripExt, uniqueSlug, type CatalogueEntry } from "./catalogue";

const entry = (over: Partial<CatalogueEntry>): CatalogueEntry => ({
  category: "Cat",
  categoryPage: "cat.html",
  categoryDescription: "desc",
  name: "Product",
  url: "",
  price: "",
  unit: "",
  specs: [],
  description: [],
  extraTables: [],
  additional: [],
  images: [],
  youtube: [],
  brochure: "",
  mainImage: "",
  ...over,
});

describe("card image pick", () => {
  it("prefers the own photo whose name matches the product", () => {
    const e = entry({
      name: "Pro TechEx Total RNA Extraction Kit",
      images: [
        "aaaaaaaa_other-product-1000x1000.jpg",
        "bbbbbbbb_total-rna-extraction-kit-1000x1000.jpg",
      ],
      mainImage: "aaaaaaaa_other-product-1000x1000.jpg",
    });
    expect(pickCardImage(e)).toBe("bbbbbbbb_total-rna-extraction-kit-1000x1000.jpg");
  });

  it("falls back to the first own image and ignores products without photos", () => {
    const e = entry({ name: "X", images: ["c1_name-a.jpg", "c2_name-b.jpg"] });
    expect(pickCardImage(e)).toBe("c1_name-a.jpg");
    expect(pickCardImage(entry({ name: "No photos" }))).toBeUndefined();
  });

  it("uses mainImage when images is empty", () => {
    expect(ownImagesOf({ images: [], mainImage: "m.jpg" })).toEqual(["m.jpg"]);
    expect(stripExt("a.b.c.jpg")).toBe("a.b.c");
  });
});

describe("card-images merge", () => {
  it("keeps the old pick for unchanged products and repicks changed ones", () => {
    const oldE = entry({ name: "Same", images: ["h1_same-product.jpg"] });
    const next = [
      entry({ name: "Same", images: ["h1_same-product.jpg"] }), // unchanged → keep
      entry({ name: "Same", images: ["h2_same-product.jpg", "h3_same-product.jpg"] }), // images changed → repick
    ];
    const out = mergeCardImages({ entries: [oldE, oldE], picks: { "1": "h1_same-product.jpg", "2": "h1_same-product.jpg" } }, next);
    expect(out["1"]).toBe("h1_same-product.jpg");
    // second product's images no longer contain the old pick, so a fresh pick is made
    expect(["h2_same-product.jpg", "h3_same-product.jpg"]).toContain(out["2"]);
  });
});

describe("slugs and legacy redirects", () => {
  it("slugifies like the client and dedupes deterministically", () => {
    expect(slugify("Pro TechEx™ Total RNA Kit!")).toBe("pro-techextm-total-rna-kit");
    const used = new Set<string>();
    expect(uniqueSlug("kit", used)).toBe("kit");
    expect(uniqueSlug("kit", used)).toBe("kit-2");
    expect(uniqueSlug("kit", used)).toBe("kit-3");
  });

  it("maps old name-position URLs to slug URLs and keeps old mappings", () => {
    const seed = [entry({ name: "Alpha Kit" }), entry({ name: "Beta Kit" })]; // no id/slug → ids 1,2
    const next = [
      { ...seed[1], id: 2, slug: "beta-kit" },
      { ...seed[0], id: 1, slug: "alpha-kit" }, // reordered
    ];
    const out = buildLegacyRedirects(seed, next);
    expect(out).toEqual({
      "/products/alpha-kit-1": "/products/alpha-kit",
      "/products/beta-kit-2": "/products/beta-kit",
    });
    // second publish: alpha renamed → new slug; old slug URL must redirect too
    const third = [{ ...next[1], slug: "alpha-kit-pro" }, next[0]];
    const out2 = buildLegacyRedirects(next, third, out);
    expect(out2["/products/alpha-kit"]).toBe("/products/alpha-kit-pro");
    expect(out2["/products/alpha-kit-1"]).toBe("/products/alpha-kit-pro"); // chain compressed
  });

  it("does not redirect products that were deleted or hidden", () => {
    const seed = [entry({ name: "Gone" }), entry({ name: "Stays" })];
    const next = [{ ...seed[1], id: 2, slug: "stays" }];
    const out = buildLegacyRedirects(seed, next);
    expect(out["/products/stays-2"]).toBe("/products/stays");
    expect(out["/products/gone-1"]).toBeUndefined();
  });

  it("legacyProductPath prefers slug, productPathOf falls back to name", () => {
    expect(legacyProductPath(entry({ name: "A B", id: 7 }), 0)).toBe("/products/a-b-7");
    expect(legacyProductPath({ ...entry({ name: "A B" }), slug: "a-b" }, 0)).toBe("/products/a-b");
    expect(productPathOf(entry({ name: "No Slug" }))).toBe("/products/no-slug");
  });
});

describe("unpublished-changes diff", () => {
  it("counts edits, additions and removals by stable id, ignoring key order", () => {
    const pub = [
      entry({ id: 1, slug: "a", name: "Alpha", price: "10" }),
      entry({ id: 2, slug: "b", name: "Beta" }),
    ];
    // same data with keys in a different order — what a jsonb round-trip produces
    const reordered = JSON.parse(JSON.stringify(pub[1], Object.keys(pub[1]).reverse())) as CatalogueEntry;
    const cur = [
      { ...pub[0], price: "12" }, // edited
      reordered, // unchanged
      entry({ id: 3, slug: "c", name: "Gamma" }), // added
    ];
    const out = countCatalogueDiff(cur, pub);
    expect(out).toEqual({ changed: 1, added: 1, removed: 0, total: 3 });
  });

  it("counts a product missing from the current export as removed", () => {
    const pub = [entry({ id: 1, slug: "a" }), entry({ id: 2, slug: "b" })];
    const cur = [entry({ id: 1, slug: "a" })];
    expect(countCatalogueDiff(cur as CatalogueEntry[], pub as CatalogueEntry[])).toEqual({
      changed: 0, added: 0, removed: 1, total: 1,
    });
  });
});

describe("photos.json remap", () => {
  it("re-resolves product indexes after reordering and drops dead rows", () => {
    const a = entry({ name: "Alpha", images: ["aa_alpha.jpg"], price: "100", unit: "Kit" });
    const b = entry({ name: "Beta", images: ["bb_beta.jpg"], price: "200", unit: "Piece" });
    // old order was [b, a]; rows referenced old indexes
    const rows: [number, string, string][] = [
      [0, "bb_beta", "Rs 200 / Piece"],
      [1, "aa_alpha", "Rs 100 / Kit"],
      [5, "gone", "Rs 3 / Kit"],
    ];
    const out = remapPhotos(rows, [a, b]);
    expect(out).toEqual([
      [1, "bb_beta", "Rs 200 / Piece"],
      [0, "aa_alpha", "Rs 100 / Kit"],
    ]);
  });
});
