export type PageSeo = { title: string; description: string };
type SeoProduct = {
  name: string;
  category: string;
  price?: string;
  unit?: string;
  seoTitle?: string;
  seoDescription?: string;
};
export const PAGE_SEO: Record<
  "/" | "/about" | "/products" | "/photos" | "/reviews" | "/careers" | "/contact" | "/track" | "/site-map" | "/terms",
  PageSeo
>;
export const OLD_PAGES: Record<string, string>;
export function categorySeo(name: string, description?: string): PageSeo;
export function sharedNames(products: { name: string; category: string }[]): Set<string>;
export function productSeo(product: SeoProduct, sku: string, shared: Set<string>): PageSeo;
export function oldPageRedirects(
  categories: { slug: string; items: { categoryPage?: string }[] }[]
): Record<string, string>;
