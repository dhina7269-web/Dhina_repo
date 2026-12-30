import { nameWords, priceValue, type Product } from "./catalogueCore";

/** Words that say nothing about what a product is. */
const COMMON = new Set(["kit", "kits", "pro", "the", "for", "of", "and", "with", "without", "from"]);
const wordsOf = (p: Product) => new Set(nameWords(p.name).filter(w => !COMMON.has(w)));

/**
 * Other products to look at: the same category first, those with the most
 * similar name and price in front. A small category is filled up with products
 * of a similar name from elsewhere, never with unrelated ones.
 */
export function relatedProducts(products: Product[], product: Product, count = 4): Product[] {
  const mine = wordsOf(product);
  const cost = priceValue(product);
  const seen = new Set([product.name.trim().toLowerCase()]);
  return products
    .filter(p => p.id !== product.id && p.availability !== "discontinued")
    .map(p => {
      const words = wordsOf(p);
      const shared = [...words].filter(w => mine.has(w)).length;
      const name = shared / (mine.size + words.size - shared || 1);
      const theirs = priceValue(p);
      // 1 = same price, 0 = ten times dearer or cheaper.
      const near = cost && theirs ? Math.max(0, 1 - Math.abs(Math.log10(theirs / cost))) : 0;
      const same = p.category === product.category;
      return { p, same, name, score: (same ? 10 : 0) + name + near * 0.6 };
    })
    .filter(r => r.same || r.name >= 0.25)
    .sort((a, b) => b.score - a.score)
    .map(r => r.p)
    .filter(p => {
      // A few products are listed twice under one name.
      const key = p.name.trim().toLowerCase();
      return !seen.has(key) && !!seen.add(key);
    })
    .slice(0, count);
}
