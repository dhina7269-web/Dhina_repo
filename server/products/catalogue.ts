import { asc, eq } from "drizzle-orm";
import { categories, products } from "../../drizzle/schema";
import { requireDb } from "../db";

/**
 * One products.json record. The file is the published form of the catalogue;
 * the admin edits the database and "Publish changes" writes this shape back.
 */
export type CatalogueEntry = {
  /** Stable database id. Present in published files; absent in the seed file,
   *  where position + 1 plays the same role. */
  id?: number;
  /** Public URL segment (/products/<slug>). Written by publish; the seed file
   *  has none and consumers fall back to the old name-position format. */
  slug?: string;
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
  /** Optional SEO overrides written by the admin; absent = auto-generated. */
  seoTitle?: string;
  seoDescription?: string;
  /** in_stock | out_of_stock | made_to_order | discontinued; absent = no badge. */
  availability?: string;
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
      id: r.id,
      slug: r.slug,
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
      ...(r.seoTitle ? { seoTitle: r.seoTitle } : {}),
      ...(r.seoDescription ? { seoDescription: r.seoDescription } : {}),
      ...(r.availability ? { availability: r.availability } : {}),
    };
  });
}

// --- Pure helpers (unit-tested, shared by publish and the import check) ---

/** Same slug rules as client/src/lib/catalog.ts. */
export const slugify = (s: string) =>
  s
    .normalize("NFKD")
    .replace(/\p{M}/gu, "")
    .toLowerCase()
    .replace(/[^a-z0-9]+/g, "-")
    .replace(/^-|-$/g, "");

/** First free slug: base, base-2, base-3, … */
export function uniqueSlug(base: string, used: Set<string>): string {
  const root = base || "product";
  let slug = root;
  for (let n = 2; used.has(slug); n++) slug = `${root}-${n}`;
  used.add(slug);
  return slug;
}

/** The public path a catalogue entry had before slugs existed. */
export const legacyProductPath = (e: CatalogueEntry, index: number) =>
  e.slug ? `/products/${e.slug}` : `/products/${slugify(e.name)}-${e.id ?? index + 1}`;

export const productPathOf = (e: CatalogueEntry) => `/products/${e.slug ?? slugify(e.name)}`;

/**
 * old-path → new-path map accumulated across publishes. Each publish adds a
 * row for every product whose URL changed since the previous file; rows are
 * never removed, so links shared years ago keep working. Chains are
 * compressed (A→B plus B→C becomes A→C).
 */
export function buildLegacyRedirects(
  previous: CatalogueEntry[],
  next: CatalogueEntry[],
  existing: Record<string, string> = {}
): Record<string, string> {
  const nextById = new Map<number, CatalogueEntry>();
  next.forEach((e, i) => nextById.set(e.id ?? i + 1, e));
  const out: Record<string, string> = { ...existing };
  previous.forEach((e, i) => {
    const prod = nextById.get(e.id ?? i + 1);
    if (!prod) return; // deleted or hidden: the old URL correctly 404s
    const from = legacyProductPath(e, i);
    const to = productPathOf(prod);
    if (from !== to) out[from] = to;
  });
  for (const [from, to] of Object.entries(out)) {
    if (out[to]) out[from] = out[to];
  }
  return out;
}

/** Key-order-insensitive stringify: jsonb does not preserve object key order. */
export function canon(v: unknown): string {
  if (v === null || typeof v !== "object") return JSON.stringify(v) ?? "null";
  if (Array.isArray(v)) return `[${v.map(canon).join(",")}]`;
  const o = v as Record<string, unknown>;
  return `{${Object.keys(o)
    .filter(k => o[k] !== undefined)
    .sort()
    .map(k => `${JSON.stringify(k)}:${canon(o[k])}`)
    .join(",")}}`;
}

const withoutIds = (e: CatalogueEntry) => {
  const { id: _id, slug: _slug, ...rest } = e;
  return rest;
};

/**
 * How far the database catalogue has drifted from the last published files.
 * Matches entries by stable id; hidden products are absent from both sides
 * (exports only contain live products), so hiding one counts as "removed".
 */
export function countCatalogueDiff(
  current: CatalogueEntry[],
  published: CatalogueEntry[]
): { changed: number; added: number; removed: number; total: number } {
  const pubById = new Map(published.map(e => [e.id ?? -1, canon(withoutIds(e))]));
  const curIds = new Set(current.map(e => e.id ?? -1));
  let changed = 0;
  for (const e of current) {
    const id = e.id ?? -1;
    const p = pubById.get(id);
    if (p !== undefined && p !== canon(withoutIds(e))) changed++;
  }
  const added = current.filter(e => !pubById.has(e.id ?? -1)).length;
  const removed = published.filter(e => !curIds.has(e.id ?? -1)).length;
  return { changed, added, removed, total: current.length };
}

const FIELD_LABEL: Record<string, string> = {
  name: "name",
  category: "category",
  categoryPage: "category",
  categoryDescription: "category text",
  price: "price",
  unit: "unit",
  url: "source link",
  specs: "specifications",
  description: "description",
  extraTables: "tables",
  additional: "additional info",
  images: "pictures",
  mainImage: "main picture",
  youtube: "videos",
  brochure: "brochure",
  seoTitle: "SEO title",
  seoDescription: "SEO description",
  availability: "availability",
};

export type CatalogueChange = {
  id: number | null;
  name: string;
  kind: "changed" | "added" | "removed";
  /** Readable names of what changed (changed entries only). */
  fields: string[];
  /** Old → new price when the price changed. */
  price?: { from: string; to: string };
};

/** Which products a publish will change, and what about them, for the review list. */
export function listCatalogueDiff(current: CatalogueEntry[], published: CatalogueEntry[]): CatalogueChange[] {
  const pubById = new Map(published.map(e => [e.id ?? -1, e]));
  const curIds = new Set(current.map(e => e.id ?? -1));
  const out: CatalogueChange[] = [];
  for (const e of current) {
    const p = pubById.get(e.id ?? -1);
    if (!p) {
      out.push({ id: e.id ?? null, name: e.name, kind: "added", fields: [] });
      continue;
    }
    const a = withoutIds(e) as Record<string, unknown>;
    const b = withoutIds(p) as Record<string, unknown>;
    const keys = new Set([...Object.keys(a), ...Object.keys(b)]);
    const fields = new Set<string>();
    keys.forEach(k => {
      if (canon(a[k] ?? null) !== canon(b[k] ?? null)) fields.add(FIELD_LABEL[k] ?? k);
    });
    if (!fields.size) continue;
    const change: CatalogueChange = { id: e.id ?? null, name: e.name, kind: "changed", fields: [...fields] };
    if ((e.price || "") !== (p.price || "")) change.price = { from: p.price || "", to: e.price || "" };
    out.push(change);
  }
  for (const p of published) {
    if (!curIds.has(p.id ?? -1)) out.push({ id: p.id ?? null, name: p.name, kind: "removed", fields: [] });
  }
  return out;
}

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
 * card-images.json maps the stable product id to a card photo. Reuse the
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
      const old = previous.picks[String(o.id ?? j + 1)];
      if (old && own.includes(old)) pick = old;
      break;
    }
    out[String(e.id ?? i + 1)] = pick ?? pickCardImage(e)!;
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
