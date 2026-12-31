/**
 * Page titles, search descriptions and old-site addresses, in one place.
 *
 * Used by scripts/prerender.mjs (the pages as built) and by the site itself
 * (the same pages once JavaScript runs), so search engines never see two
 * different titles for one page. A plain .mjs file, because the prerender
 * script cannot import TypeScript; the types are in seo.d.mts.
 */
const BRAND = "Oprl Biosciences";
/** Google cuts titles and descriptions at roughly these lengths. */
const TITLE_MAX = 60;
const DESCRIPTION_MAX = 160;

export const PAGE_SEO = {
  "/": { title: BRAND, description: "Browse biotech kits, ELISA kits, reagents and electrophoresis equipment from Oprl Biosciences, Chennai." },
  "/about": { title: `About ${BRAND} | Chennai`, description: "Company profile, facilities, quality assurance and manufacturing information for Oprl Biosciences Pvt. Ltd." },
  "/products": { title: `Product catalogue | ${BRAND}`, description: "Search and browse biotech kits, ELISA kits, teaching kits, reagents and laboratory equipment from Oprl Biosciences." },
  "/photos": { title: `Photos | ${BRAND}`, description: "Product photo gallery from Oprl Biosciences." },
  "/reviews": { title: `Ratings & reviews | ${BRAND}`, description: "Customer ratings and reviews of Oprl Biosciences from our IndiaMART listing." },
  "/careers": { title: `Careers | ${BRAND}`, description: "Careers and job applications at Oprl Biosciences Pvt. Ltd., Chennai." },
  "/contact": { title: `Contact ${BRAND} | Chennai`, description: "Contact Oprl Biosciences in Chennai to request product information or a quotation." },
  "/track": { title: `Track your request | ${BRAND}`, description: "Check the progress of your Oprl Biosciences quote request with your email address." },
  "/site-map": { title: `Site map | ${BRAND}`, description: "All Oprl Biosciences company pages and product categories." },
  "/terms": { title: `Terms & Privacy policy | ${BRAND}`, description: "Terms and privacy information for the Oprl Biosciences product enquiry website." },
};

/** Shorten at a word, never in the middle of one. */
function shorten(text, max) {
  const clean = text.replace(/\s+/g, " ").trim();
  if (clean.length <= max) return clean;
  return `${clean.slice(0, max).replace(/\s+\S*$/, "").replace(/[\s,;:.&-]+$/, "")}…`;
}

const withBrand = name => (`${name} | ${BRAND}`.length <= TITLE_MAX ? `${name} | ${BRAND}` : name);

export function categorySeo(name, description) {
  return {
    title: `${name} | ${BRAND}`,
    description: shorten(`${name} from ${BRAND}, Chennai: specifications and quotations. ${description || ""}`, DESCRIPTION_MAX),
  };
}

/** Product names (lower case) that another product or a category also has. */
export function sharedNames(products) {
  const seen = new Set(products.map(p => p.category.toLowerCase()));
  const shared = new Set();
  for (const { name } of products) {
    const key = name.toLowerCase();
    if (seen.has(key)) shared.add(key);
    seen.add(key);
  }
  return shared;
}

/** What staff typed in the admin panel wins; otherwise made from the product's own facts. */
export function productSeo(product, sku, shared) {
  const { name, category, price, unit } = product;
  const title = shared.has(name.toLowerCase()) ? `${name} (${sku || category})` : name;
  let description = sku ? `${name} (${sku})` : `${name} – ${category}`;
  description += ` from ${BRAND}, Chennai.`;
  const extras = [
    price?.trim() && `Approx. Rs ${price.trim()} / ${unit || "unit"}.`,
    "See specifications and request a quotation.",
  ];
  for (const extra of extras) {
    if (extra && `${description} ${extra}`.length <= DESCRIPTION_MAX) description += ` ${extra}`;
  }
  return {
    title: product.seoTitle?.trim() || withBrand(title),
    description: product.seoDescription?.trim() || description,
  };
}

/**
 * Pages of the old IndiaMART-built site that are not product categories.
 * Old category pages are found by the products' own `categoryPage`.
 */
export const OLD_PAGES = {
  "index.html": "/",
  "about-us.html": "/about",
  "industrial-equipment.html": "/products",
  "photos.html": "/photos",
  "testimonial.html": "/reviews",
  "testimonial-all-40-reviews.html": "/reviews",
  "jobs.html": "/careers",
  "enquiry.html": "/contact",
  "sitemap.html": "/site-map",
  "terms-of-use.html": "/terms",
};
/** No longer on the old site but still in search results; its kits are now in this category. */
const OLD_CATEGORY_NAMES = {
  "bio-tech-teaching-kit-proteomics.html": "pro-tech-ex-native-page-teaching-kit.html",
};

/** "/biotech-kit.html" → "/category/biotech-kit", for every old page. */
export function oldPageRedirects(categories) {
  const map = {};
  for (const [page, to] of Object.entries(OLD_PAGES)) map[`/${page}`] = to;
  for (const { slug, items } of categories) {
    for (const { categoryPage } of items) if (categoryPage) map[`/${categoryPage}`] ??= `/category/${slug}`;
  }
  for (const [page, now] of Object.entries(OLD_CATEGORY_NAMES)) map[`/${page}`] ??= map[`/${now}`] ?? "/products";
  return map;
}
