import cardImagesData from "@/data/card-images.json";
import legacyRedirectsData from "@/data/legacy-redirects.json";
import rawProducts from "@/data/products.json";
import { sharedNames } from "@shared/seo.mjs";
import {
  groupByCategory,
  ownImages,
  withSlugs,
  type SourceProduct,
} from "./catalogueCore";

// The full product list. Over 1 MB, so only the pages in
// routes/cataloguePages.ts, the quote panel, the enquiry form's product list
// the search suggestions and the request status page may import this file; they are
// loaded when needed. Everything else uses lib/catalogueCore.
export * from "./catalogueCore";

export const sourceProducts = rawProducts as SourceProduct[];
// Fixed card photo per product id, chosen from that product's own photos so neighbouring cards differ.
export const cardImages = cardImagesData as Record<string, string>;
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
export const products = withSlugs(sourceProducts);
export const cats = groupByCategory(products);
/** Names that more than one page has; those get a longer title (shared/seo.mjs). */
export const takenNames = sharedNames(products);
export const bySlug = new Map(products.map(p => [p.slug, p]));
// Old product URLs (name-position or an earlier slug) → current slug path,
// accumulated by "Publish changes". Used for client-side redirects.
export const legacyRedirects = legacyRedirectsData as Record<string, string>;
export const legacyProductTarget = (routeSlug: string) =>
  legacyRedirects[`/products/${routeSlug}`];
