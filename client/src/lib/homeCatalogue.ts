import {
  brand,
  groupByCategory,
  imgSrc,
  photoOwnerIn,
  price,
  productPath,
  sku,
  topSpecs,
  withSlugs,
  type SourceProduct,
} from "./catalogueCore";

/**
 * The few catalogue facts the home page shows, worked out while the site is
 * built (vite.config.ts serves them as "virtual:home-catalogue"), so a phone
 * does not download every product to open it.
 */
// Home mosaic photo per category. Each file is a photo of a product inside that category (checked against products.json).
const categoryPhoto: Record<string, string> = {
  "Elisa Kit":
    "7352e97d_human-carbonic-anhydrase-ix-enzyme-linked-immunosorbent-assay-kit-1000x1000.jpg",
  "DNA Extraction Kit":
    "086d324f_pro-techex-dna-silver-staining-teaching-kit-1000x1000.jpg",
  "Horizontal Gel Electrophoresis Equipment":
    "72878cb4_maxi-horizontal-gel-electrophoresis-with-water-circulation-unit-standard-model-1000x1000.jpeg",
  "Vertical Gel Electrophoresis Equipment":
    "cb8461cc_midi-dual-vertical-gel-electrophoresis-unit-sds-page-apparatus-1000x1000.jpeg",
  "UV Transilluminator":
    "18dfd560_uv-transilluminator-blb-research-1000x1000.jpg",
  "Blotting Apparatus":
    "8263a149_midi-dual-wet-blot-apparatus-rapid-model-1000x1000.jpg",
  "GEL DOC System": "a8f672e9_gel-imaging-system-500x500.jpg",
  "Electrophoresis Power Supply":
    "89d3ed12_electrophoresis-programmable-power-supply-300v-400ma-1000x1000.jpg",
};
const homeCategoryNames = Object.keys(categoryPhoto);

export function buildHomeCatalogue(records: SourceProduct[], featuredImages: string[], mobileFeatured?: string[]) {
  const products = withSlugs(records);
  const cats = groupByCategory(products);
  return {
    categories: cats.map(c => ({ name: c.name, slug: c.slug, count: c.items.length })),
    tiles: homeCategoryNames.flatMap(name => {
      const c = cats.find(x => x.name === name);
      if (!c) return [];
      const pick = categoryPhoto[name];
      const img =
        (c.items.some(p => p.mainImage === pick || (p.images || []).includes(pick))
          ? pick
          : undefined) || c.items.find(p => p.mainImage)?.mainImage;
      // Up to 2 more product photos from the same category for the slow crossfade.
      const extras = img
        ? [
            ...new Set(
              c.items
                .map(p => p.mainImage)
                .filter(m => !!m && m !== img && !!imgSrc(m))
            ),
          ].slice(0, 2)
        : [];
      return [{ name, count: c.items.length, photos: img ? [img, ...extras] : [] }];
    }),
    featured: shelf(featuredImages),
    /** The phones' own shelf; null = the same as desktop. */
    featuredMobile: mobileFeatured ? shelf(mobileFeatured) : null,
  };

  function shelf(images: string[]) {
    return images.flatMap(name => {
      const p = photoOwnerIn(products, name);
      if (!p) return [];
      return [
        {
          key: name,
          image: `/images/${name}.webp`,
          alt: p.name,
          href: productPath(p),
          category: p.category,
          brand: brand(p),
          sku: sku(p),
          title: p.name,
          price: price(p),
          quoteHref: `/contact?product=${encodeURIComponent(p.name)}#enquiry`,
          specs: topSpecs(p),
        },
      ];
    });
  }
}

export type HomeCatalogue = ReturnType<typeof buildHomeCatalogue>;
