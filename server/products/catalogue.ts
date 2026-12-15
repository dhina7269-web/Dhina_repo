import { asc, eq } from "drizzle-orm";
import { categories, products } from "../../drizzle/schema";
import { requireDb } from "../db";

/**
 * One products.json record. The file is the published form of the catalogue;
 * the admin edits the database and "Publish changes" writes this shape back.
 */
export type CatalogueEntry = {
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
};

/** The catalogue as the site consumes it: visible products in position order. */
export async function loadCatalogueEntries(): Promise<CatalogueEntry[]> {
  const db = await requireDb();
  const [cats, rows] = await Promise.all([
    db.select().from(categories).orderBy(asc(categories.position), asc(categories.id)),
    db
      .select()
      .from(products)
      .where(eq(products.hidden, false))
      .orderBy(asc(products.position), asc(products.id)),
  ]);
  const catById = new Map(cats.map(c => [c.id, c]));
  return rows.map(r => {
    const c = catById.get(r.categoryId);
    return {
      category: c?.name ?? "",
      categoryPage: c?.page ?? "",
      categoryDescription: c?.description ?? "",
      name: r.name,
      url: r.url ?? "",
      price: r.price ?? "",
      unit: r.unit ?? "",
      specs: r.specs ?? [],
      description: r.description ?? [],
      extraTables: r.extraTables ?? [],
      additional: r.additional ?? [],
      images: r.images ?? [],
      youtube: r.youtube ?? [],
      brochure: r.brochure ?? "",
      mainImage: r.mainImage ?? "",
    };
  });
}

// --- Pure helpers (unit-tested, shared by publish and the import check) ---

const nameWords = (s: string) =>
  s
    .toLowerCase()
    .replace(/[^a-z0-9]+/g, " ")
    .split(" ")
    .filter(Boolean);

export const stripExt = (n: string) => n.replace(/\.[^.]+$/, "");

export const ownImagesOf = (e: { images?: string[]; mainImage?: string }) =>
  e.images?.length ? e.images : e.mainImage ? [e.mainImage] : [];

/**
 * Card photo for a product: the own photo whose file name shares the most
 * words with the product name; ties and no-match fall back to catalogue order.
 */
export function pickCardImage(e: { name: string; images?: string[]; mainImage?: string }): string | undefined {
  const own = ownImagesOf(e);
  if (!own.length) return undefined;
  const words = new Set(nameWords(e.name));
  let best = own[0];
  let bestScore = -1;
  for (const img of own) {
    const fileWords = nameWords(stripExt(img).replace(/^[0-9a-f]{8}_/, ""));
    const score = fileWords.filter(w => words.has(w)).length;
    if (score > bestScore) {
      bestScore = score;
      best = img;
    }
  }
  return best;
}

/**
 * card-images.json maps the 1-based catalogue id to a card photo. Reuse the
 * previous pick whenever the product is unchanged (same category, name and
 * image set), so the curated neighbour-dedup work survives a publish; only
 * new or re-imaged products get a fresh pick.
 */
export function mergeCardImages(
  previous: { entries: CatalogueEntry[]; picks: Record<string, string> },
  next: CatalogueEntry[]
): Record<string, string> {
  const used = new Set<number>();
  const out: Record<string, string> = {};
  next.forEach((e, i) => {
    const own = ownImagesOf(e);
    if (!own.length) return;
    let pick: string | undefined;
    for (let j = 0; j < previous.entries.length; j++) {
      if (used.has(j)) continue;
      const o = previous.entries[j];
      const same =
        o.category === e.category &&
        o.name === e.name &&
        JSON.stringify(o.images) === JSON.stringify(e.images) &&
        (o.mainImage || "") === (e.mainImage || "");
      if (!same) continue;
      used.add(j);
      const old = previous.picks[String(j + 1)];
      if (old && own.includes(old)) pick = old;
      break;
    }
    out[String(i + 1)] = pick ?? pickCardImage(e)!;
  });
  return out;
}

/**
 * photos.json rows are [productIndex, imageName, priceText] with a 0-based
 * index into products.json. Re-resolve each row against the new catalogue so
 * reordered or renumbered products still link to the right page; rows whose
 * product or photo is gone are dropped.
 */
export function remapPhotos(
  rows: [number, string, string][],
  next: CatalogueEntry[]
): [number, string, string][] {
  const out: [number, string, string][] = [];
  for (const [, img, ] of rows) {
    const wanted = stripExt(img);
    const index = next.findIndex(e => ownImagesOf(e).some(im => stripExt(im) === wanted));
    if (index < 0) continue;
    const e = next[index];
    const priceText = e.price?.trim() ? `Rs ${e.price} / ${e.unit || "unit"}` : "Ask for Price";
    out.push([index, img, priceText]);
  }
  return out;
}
