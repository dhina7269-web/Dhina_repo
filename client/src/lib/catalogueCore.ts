/**
 * Product helpers that do not need the catalogue itself (over 1 MB). Pages
 * that show only a few products, such as Home, import from here; lib/catalog
 * adds the full product list. No "@/" imports: vite.config.ts uses this too.
 */
export type Product = {
  id: number;
  slug: string;
  category: string;
  categoryPage: string;
  categoryDescription: string;
  name: string;
  url: string;
  price: string;
  unit: string;
  specs: [string, string][];
  description: string[];
  extraTables: string[][][];
  additional: string[];
  images: string[];
  youtube: string[];
  brochure: string;
  mainImage: string;
  /** Optional SEO overrides from the admin; absent = auto-generated. */
  seoTitle?: string;
  seoDescription?: string;
  /** in_stock | out_of_stock | made_to_order | discontinued; absent = no badge. */
  availability?: string;
};
// id and slug are written by "Publish changes"; the seed file has neither,
// so position + 1 and a derived slug stand in until the first publish.
export type SourceProduct = Omit<Product, "id" | "slug"> & {
  id?: number;
  slug?: string;
};
export const slug = (s: string) =>
  s
    .normalize("NFKD")
    .replace(/[\u0300-\u036f]/g, "")
    .toLowerCase()
    .replace(/[^a-z0-9]+/g, "-")
    .replace(/^-|-$/g, "");
export const ownImages = (p: { images?: string[]; mainImage?: string }) =>
  p.images?.length ? p.images : p.mainImage ? [p.mainImage] : [];
export const image = (name: string) =>
  name ? `/images/${name.replace(/\.[^.]+$/, " ").trim()}.webp` : "";
export const imgSrc = (name: string) => image(name) || "";
export const brand = (p: Product) =>
  p.specs?.find(([k]) => /brand/i.test(k))?.[1] || "";
export const sku = (p: Product) =>
  p.additional
    ?.find(v => /item code/i.test(v))
    ?.split(":")
    .slice(1)
    .join(":")
    .trim() ||
  p.specs?.find(([k]) => /model name|catalog|cat\.\s*no/i.test(k))?.[1] ||
  "";
export const price = (p: Product) =>
  p.price?.trim()
    ? `Approx. Rs ${p.price} / ${p.unit || "unit"}`
    : "Ask for Price";
/** The price as a number; 0 when there is none. */
export const priceValue = (p: Product) =>
  parseFloat((p.price ?? "").replace(/,/g, "")) || 0;
/** The brochure link set in the admin panel. Old IndiaMART links do not count: the site makes its own. */
export const ownBrochure = (p: { brochure?: string }) => {
  const link = p.brochure?.trim() ?? "";
  return /(indiamart|imimg)\.com/i.test(link) ? "" : link;
};
export const catPath = (name: string) => `/category/${slug(name)}`;
export const productPath = (p: Product) => `/products/${p.slug}`;
export const nameWords = (s: string) =>
  s
    .toLowerCase()
    .replace(/[^a-z0-9]+/g, " ")
    .split(" ")
    .filter(Boolean);
/** The published records with their ids and unique URL segments filled in. */
export function withSlugs(records: SourceProduct[]): Product[] {
  const used = new Set<string>();
  return records.map((p, i) => {
    const base = p.slug?.trim() || slug(p.name) || `product-${i + 1}`;
    let s = base;
    for (let n = 2; used.has(s); n++) s = `${base}-${n}`;
    used.add(s);
    return { ...p, id: p.id ?? i + 1, slug: s };
  });
}
export const groupByCategory = (products: Product[]) =>
  [...new Set(products.map(p => p.category))].map(name => ({
    name,
    slug: slug(name),
    items: products.filter(p => p.category === name),
  }));
/** The product a photo belongs to: of those that use it, the best name match. */
export const photoOwnerIn = (products: Product[], name: string) => {
  const f = nameWords(name.replace(/^[0-9a-f]{8}_/, ""));
  const score = (p: Product) =>
    nameWords(p.name).filter(w => f.includes(w)).length;
  return products
    .filter(p =>
      (p.images || []).some(img => img.replace(/\.[^.]+$/, "") === name)
    )
    .sort((a, b) => score(b) - score(a))[0];
};
export const topSpecs = (p: Product) => {
  const clean = (p.specs || []).filter(
    ([k, v]) => k && v && !/brand/i.test(k) && v.length <= 36
  );
  const tech = clean.filter(([k]) => !/minimum order/i.test(k));
  const moq = clean.filter(([k]) => /minimum order/i.test(k));
  return [...tech, ...moq].slice(0, 3);
};
