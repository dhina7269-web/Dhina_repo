import { brand, sku, type Product } from "./catalogueCore";

/**
 * Product search used by the suggestions under the search boxes and by the
 * Products page, so both always agree. Spaces, hyphens and brackets do not
 * matter: "IL-6", "il6" and "IL 6" find the same kit. Every word typed must
 * be found in the name, category, catalogue number or brand.
 */

/** "IL-6 (Mouse)" → ["il", "6", "mouse"]; letters and digits are split. */
export const searchWords = (s: string) =>
  s
    .normalize("NFKD")
    .replace(/[\u0300-\u036f]/g, "")
    .toLowerCase()
    .match(/[a-z]+|\d+/g) ?? [];

type Entry = { p: Product; name: string[]; code: string; words: string[]; text: string };
const entries = new WeakMap<Product, Entry>();
const entryOf = (p: Product): Entry => {
  let e = entries.get(p);
  if (!e) {
    const name = searchWords(p.name);
    const words = [...name, ...searchWords(`${p.category} ${sku(p)} ${brand(p)}`)];
    e = { p, name, code: searchWords(sku(p)).join(""), words, text: words.join(" ") };
    entries.set(p, e);
  }
  return e;
};

/** A word matches from its start. A single digit must be the whole number, so
 * "IL 1" does not bring up IL 10, 12 and 17. */
const hits = (typed: string, word: string) =>
  /^\d$/.test(typed) ? word === typed : word.startsWith(typed);

/** How well a product fits; 0 = not at all. */
function score(e: Entry, typed: string[]): number {
  let total = 1;
  for (const t of typed) {
    if (e.name.includes(t)) total += 6;
    else if (e.name.some(w => hits(t, w))) total += 4;
    else if (e.words.some(w => hits(t, w))) total += 2;
    // Part of a longer word, e.g. "phoresis".
    else if (!(t.length >= 3 && e.text.includes(t))) return 0;
  }
  // The words next to each other, as typed: "IL 6" before "IL 10 … 6".
  if (e.name.some((_, i) => typed.every((t, k) => e.name[i + k] !== undefined && hits(t, e.name[i + k])))) total += 12;
  if (typed.length > 1 && e.code.startsWith(typed.join(""))) total += 20;
  return total;
}

/** True when the product belongs in the results for this text. */
export function matchesSearch(p: Product, query: string): boolean {
  const typed = searchWords(query);
  return !typed.length || score(entryOf(p), typed) > 0;
}

/** All matching products, best first; shorter names first among equals. */
export function searchProducts(products: Product[], query: string): Product[] {
  const typed = searchWords(query);
  if (!typed.length) return [];
  return products
    .map(p => ({ p, s: score(entryOf(p), typed) }))
    .filter(r => r.s > 0)
    .sort((a, b) => b.s - a.s || a.p.name.length - b.p.name.length)
    .map(r => r.p);
}

/**
 * What "Refine results" offers: only categories and brands that the search
 * really has, each with the number of products picking it would show (so the
 * category counts respect the chosen brand, and the other way round).
 */
export function refineOptions(products: Product[], query: string, cat: string, br: string) {
  const categories = new Map<string, number>();
  const brands = new Map<string, number>();
  let found = 0;
  let inBrand = 0;
  let inCategory = 0;
  for (const p of products) {
    if (!matchesSearch(p, query)) continue;
    found++;
    const b = brand(p);
    if (!br || b === br) {
      inBrand++;
      categories.set(p.category, (categories.get(p.category) ?? 0) + 1);
    }
    if (!cat || p.category === cat) {
      inCategory++;
      if (b) brands.set(b, (brands.get(b) ?? 0) + 1);
    }
  }
  // A choice already made stays listed, so it can be taken off again.
  if (cat && !categories.has(cat)) categories.set(cat, 0);
  if (br && !brands.has(br)) brands.set(br, 0);
  return { found, categories, brands, allCategories: inBrand, allBrands: inCategory };
}
