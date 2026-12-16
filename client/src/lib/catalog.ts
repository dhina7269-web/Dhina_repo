import cardImagesData from "@/data/card-images.json";
import legacyRedirectsData from "@/data/legacy-redirects.json";
import rawProducts from "@/data/products.json";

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
  /** in_stock | made_to_order | discontinued; absent = no badge. */
  availability?: string;
};
// id and slug are written by "Publish changes"; the seed file has neither,
// so position + 1 and a derived slug stand in until the first publish.
export const sourceProducts = rawProducts as (Omit<Product, "id" | "slug"> & {
  id?: number;
  slug?: string;
})[];
export const slug = (s: string) =>
  s
    .normalize("NFKD")
    .replace(/[\u0300-\u036f]/g, "")
    .toLowerCase()
    .replace(/[^a-z0-9]+/g, "-")
    .replace(/^-|-$/g, "");
// Fixed card photo per product id, chosen from that product's own photos so neighbouring cards differ.
export const cardImages = cardImagesData as Record<string, string>;
export const ownImages = (p: { images?: string[]; mainImage?: string }) =>
  p.images?.length ? p.images : p.mainImage ? [p.mainImage] : [];
export const cardImage = (p: {
  id: number;
  images?: string[];
  mainImage?: string;
}) => {
  const c = cardImages[String(p.id)];
  return c && ownImages(p).includes(c) ? c : p.mainImage;
};
// The catalogue is published from the admin panel (products.json is generated
// from the database on "Publish changes"). id is the stable database id and
// slug the stable URL segment — neither changes when products are reordered,
// hidden or renamed.
const usedSlugs = new Set<string>();
export const products: Product[] = sourceProducts.map((p, i) => {
  const base = p.slug?.trim() || slug(p.name) || `product-${i + 1}`;
  let s = base;
  for (let n = 2; usedSlugs.has(s); n++) s = `${base}-${n}`;
  usedSlugs.add(s);
  return { ...p, id: p.id ?? i + 1, slug: s };
});
export const cats = [...new Set(products.map(p => p.category))].map(name => ({
  name,
  slug: slug(name),
  items: products.filter(p => p.category === name),
}));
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
export const bySlug = new Map(products.map(p => [p.slug, p]));
export const catPath = (name: string) => `/category/${slug(name)}`;
export const productPath = (p: Product) => `/products/${p.slug}`;
// Old product URLs (name-position or an earlier slug) → current slug path,
// accumulated by "Publish changes". Used for client-side redirects.
export const legacyRedirects = legacyRedirectsData as Record<string, string>;
export const legacyProductTarget = (routeSlug: string) =>
  legacyRedirects[`/products/${routeSlug}`];
export const nameWords = (s: string) =>
  s
    .toLowerCase()
    .replace(/[^a-z0-9]+/g, " ")
    .split(" ")
    .filter(Boolean);
export const photoOwner = (name: string) => {
  const f = nameWords(name.replace(/^[0-9a-f]{8}_/, ""));
  const score = (p: (typeof products)[number]) =>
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
