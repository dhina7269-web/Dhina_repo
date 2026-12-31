import { and, asc, count, desc, eq, ilike, inArray, sql, type SQL } from "drizzle-orm";
import type { AnyPgColumn } from "drizzle-orm/pg-core";
import { z } from "zod";
import { categories, products, type Category, type Product } from "../../drizzle/schema";
import { requireDb } from "../db";
import { diffFields, logActivities, logActivity } from "../activity/store";
import { slugify, uniqueSlug } from "./catalogue";
import { recordPriceChange } from "./priceHistory";
import { HSN_RE } from "@shared/quote";
import { GAPS, type Gap } from "@shared/gaps";

const text = (max: number) => z.string().max(max);
const stringList = (maxItems: number, maxLen = 5000) =>
  z.array(z.string().max(maxLen)).max(maxItems);

/**
 * Everything the admin form can change. Mirrors the products.json fields one
 * to one; `extraTables` stays read-only in the UI but is still accepted here
 * so an export→import round trip loses nothing.
 */
/** "" shows no badge on the site. */
export const availabilityInput = z.enum(["", "in_stock", "out_of_stock", "made_to_order", "discontinued"]);

export const hsnInput = z.string().trim().regex(HSN_RE, "An HSN code is 4 to 8 digits.").or(z.literal(""));

export const productInput = z.object({
  name: z.string().trim().min(1, "Name is required").max(300),
  categoryId: z.number().int().positive(),
  price: text(40).default(""),
  unit: text(40).default(""),
  url: text(500).default(""),
  brochure: text(500).default(""),
  mainImage: text(255).default(""),
  seoTitle: text(300).default(""),
  seoDescription: text(500).default(""),
  /** URL segment. Empty = auto from name (create) / keep current (update). */
  slug: text(300).default(""),
  specs: z.array(z.tuple([text(300), text(2000)])).max(100).default([]),
  description: stringList(100).default([]),
  additional: stringList(100).default([]),
  images: z.array(text(255)).max(50).default([]),
  youtube: z.array(text(200)).max(20).default([]),
  extraTables: z.array(z.array(z.array(text(1000)))).max(50).default([]),
  hidden: z.boolean().default(false),
  /** Badge on the product page; "" shows none. */
  availability: availabilityInput.default(""),
  /** GST tariff code for quotations; not shown on the site. */
  hsn: hsnInput.default(""),
});
export type ProductInput = z.infer<typeof productInput>;

/** What the fix list can fill in; empty values are refused. */
export const gapFillInput = z.object({
  price: z.string().trim().min(1).max(40).optional(),
  unit: z.string().trim().max(40).optional(),
  description: z.array(z.string().trim().min(1).max(5000)).min(1).max(100).optional(),
  availability: availabilityInput.exclude([""]).optional(),
  hsn: z.string().trim().regex(HSN_RE, "An HSN code is 4 to 8 digits.").optional(),
  brochure: z.string().trim().url("Enter a full link, starting with https://").max(500).optional(),
  seoDescription: z.string().trim().min(1).max(500).optional(),
});
export type GapFill = z.infer<typeof gapFillInput>;

/** The admin list's stock filter: one of the badges. */
export const listInput = z.object({
  stock: z.enum(["in_stock", "out_of_stock", "made_to_order", "discontinued"]).optional(),
  q: z.string().trim().max(200).optional(),
  categoryId: z.number().int().positive().optional(),
  visibility: z.enum(["all", "live", "hidden"]).default("all"),
  /** Products with a gap to fill (the dashboard links here). */
  missing: z.enum(GAPS).optional(),
  sort: z.enum(["site", "updated", "name", "price"]).default("site"),
  page: z.number().int().min(1).max(10_000).default(1),
});
export type ListInput = z.infer<typeof listInput>;

/** SQL for "no picture" and "no price", shared with the dashboard counts. */
export const missingImagesSql = sql`(${products.images} = '[]'::jsonb and (${products.mainImage} is null or ${products.mainImage} = ''))`;
export const missingPriceSql = sql`(${products.price} is null or btrim(${products.price}) = '')`;
/** No search-result text of its own: no SEO description and under 150 characters of description. */
export const weakSeoSql = sql`((${products.seoDescription} is null or btrim(${products.seoDescription}) = '') and length(coalesce((select string_agg(x, ' ') from jsonb_array_elements_text(${products.description}) as x), '')) < 150)`;

const emptySql = (col: AnyPgColumn) => sql`(${col} is null or btrim(${col}) = '')`;
/** Every kind of gap in a product's details. */
const gapSql: Record<Gap, SQL> = {
  images: missingImagesSql,
  price: missingPriceSql,
  description: sql`${products.description} = '[]'::jsonb`,
  stock: emptySql(products.availability),
  hsn: emptySql(products.hsn),
  brochure: emptySql(products.brochure),
  seo: weakSeoSql,
};

/** How many products on the site have each gap. */
export async function gapCounts(): Promise<Record<Gap, number>> {
  const db = await requireDb();
  const rows = await Promise.all(
    GAPS.map(g => db.select({ n: count() }).from(products).where(and(eq(products.hidden, false), gapSql[g])))
  );
  return Object.fromEntries(GAPS.map((g, i) => [g, Number(rows[i][0].n)])) as Record<Gap, number>;
}

/** Products on the site with this gap, in catalogue order, for filling in one after another. */
export async function gapQueue(gap: Gap) {
  const db = await requireDb();
  return db
    .select({
      id: products.id,
      name: products.name,
      categoryId: products.categoryId,
      categoryName: categories.name,
      price: products.price,
      unit: products.unit,
      mainImage: products.mainImage,
      images: products.images,
      specs: products.specs,
      url: products.url,
    })
    .from(products)
    .innerJoin(categories, eq(categories.id, products.categoryId))
    .where(and(eq(products.hidden, false), gapSql[gap]))
    .orderBy(asc(categories.position), asc(products.position), asc(products.id));
}

/** Fill gaps in one product. Only the fields given change. */
export async function fillProduct(id: number, patch: GapFill, userId: number): Promise<boolean> {
  const db = await requireDb();
  const [before] = await db.select().from(products).where(eq(products.id, id));
  if (!before) return false;
  await db.update(products).set(patch).where(eq(products.id, id));
  if (patch.price !== undefined || patch.unit !== undefined) {
    await recordPriceChange({ productId: id, oldPrice: before.price, newPrice: patch.price ?? before.price, oldUnit: before.unit, newUnit: patch.unit ?? before.unit, source: "edit", userId });
  }
  await logActivity({ action: "updated", entityType: "product", entityId: id, userId, changes: diffFields(before as unknown as Record<string, unknown>, patch, Object.keys(patch)) });
  return true;
}

/** Set the stock or HSN code of every product in a category that has none yet. */
export async function fillCategory(categoryId: number, patch: { availability?: string; hsn?: string }, userId: number): Promise<number> {
  const db = await requireDb();
  const gap = patch.hsn !== undefined ? gapSql.hsn : gapSql.stock;
  const updated = await db
    .update(products)
    .set(patch)
    .where(and(eq(products.categoryId, categoryId), eq(products.hidden, false), gap))
    .returning({ id: products.id });
  await logActivities(updated.map(r => ({ action: "updated" as const, entityType: "product" as const, entityId: r.id, userId, changes: { bulk: true, ...patch } })));
  return updated.length;
}

/** Prices are stored as shown ("4,850"); sort on the number inside. */
const priceNumber = sql`nullif(regexp_replace(coalesce(${products.price}, ''), '[^0-9.]', '', 'g'), '')::numeric`;

function listOrder(sort: ListInput["sort"]) {
  switch (sort) {
    case "updated":
      return [desc(products.updatedAt), desc(products.id)];
    case "name":
      return [asc(products.name), asc(products.id)];
    case "price":
      return [sql`${priceNumber} asc nulls last`, asc(products.id)];
    default:
      return [asc(products.position), asc(products.id)];
  }
}

function listWhere(f: ListInput): SQL | undefined {
  const parts: SQL[] = [];
  if (f.categoryId) parts.push(eq(products.categoryId, f.categoryId));
  if (f.visibility === "live") parts.push(eq(products.hidden, false));
  if (f.visibility === "hidden") parts.push(eq(products.hidden, true));
  if (f.stock) parts.push(eq(products.availability, f.stock));
  if (f.missing) parts.push(gapSql[f.missing]);
  const q = f.q?.trim();
  if (q) {
    const pat = `%${q.replace(/[\\%_]/g, m => `\\${m}`)}%`;
    parts.push(ilike(products.name, pat));
  }
  return parts.length ? and(...parts) : undefined;
}

export async function listCategories() {
  const db = await requireDb();
  return db.select().from(categories).orderBy(asc(categories.position), asc(categories.id));
}

export async function categoryNameMap() {
  const rows = await listCategories();
  return new Map(rows.map(c => [c.id, c]));
}

export async function listProducts(f: ListInput, pageSize = 25) {
  const db = await requireDb();
  const w = listWhere(f);
  const [rows, [{ total }]] = await Promise.all([
    db
      .select({
        id: products.id,
        categoryId: products.categoryId,
        position: products.position,
        name: products.name,
        price: products.price,
        unit: products.unit,
        mainImage: products.mainImage,
        images: products.images,
        hidden: products.hidden,
        availability: products.availability,
        updatedAt: products.updatedAt,
        categoryName: categories.name,
      })
      .from(products)
      .innerJoin(categories, eq(categories.id, products.categoryId))
      .where(w)
      .orderBy(...listOrder(f.sort))
      .limit(pageSize)
      .offset((f.page - 1) * pageSize),
    db.select({ total: count() }).from(products).where(w),
  ]);
  return { rows, total: Number(total) };
}

export async function visibilityCounts() {
  const db = await requireDb();
  const rows = await db.select({ hidden: products.hidden, n: sql<number>`count(*)` }).from(products).groupBy(products.hidden);
  const out = { all: 0, live: 0, hidden: 0 };
  for (const r of rows) {
    out.all += Number(r.n);
    if (r.hidden) out.hidden = Number(r.n);
    else out.live = Number(r.n);
  }
  return out;
}

export type ProductWithCategory = Product & { category: Category };

export const SLUG_RE = /^[a-z0-9]+(?:-[a-z0-9]+)*$/;

/**
 * Resolve the slug to store. `wanted` empty keeps `fallback` (the current
 * slug on update, auto-generated on create). Throws on a bad or taken slug.
 */
async function resolveSlug(wanted: string, fallback: string | undefined, excludeId?: number): Promise<string> {
  const slug = (wanted.trim() || fallback || "").toLowerCase();
  if (!slug) return uniqueSlug(slugify("product"), new Set());
  if (!SLUG_RE.test(slug) || slug.length > 300) {
    throw new Error("Slug must be lowercase letters, numbers and dashes only.");
  }
  const db = await requireDb();
  const rows = await db.select({ id: products.id }).from(products).where(eq(products.slug, slug)).limit(1);
  const taken = rows[0] && rows[0].id !== excludeId;
  if (taken) throw new Error(`Slug "${slug}" is already used by another product.`);
  return slug;
}

export async function getProduct(id: number): Promise<ProductWithCategory | undefined> {
  const db = await requireDb();
  const rows = await db
    .select({ product: products, category: categories })
    .from(products)
    .innerJoin(categories, eq(categories.id, products.categoryId))
    .where(eq(products.id, id))
    .limit(1);
  const row = rows[0];
  return row ? { ...row.product, category: row.category } : undefined;
}

export async function createProduct(input: ProductInput, userId: number): Promise<number> {
  const db = await requireDb();
  const [{ next }] = await db
    .select({ next: sql<number>`coalesce(max(${products.position}), -1) + 1` })
    .from(products);
  const used = new Set((await db.select({ slug: products.slug }).from(products)).map(r => r.slug));
  const slug = input.slug.trim()
    ? await resolveSlug(input.slug, undefined)
    : uniqueSlug(slugify(input.name), used);
  const [{ id }] = await db
    .insert(products)
    .values({
      ...input,
      seoTitle: input.seoTitle || null,
      seoDescription: input.seoDescription || null,
      availability: input.availability || null,
      hsn: input.hsn || null,
      slug,
      position: Number(next),
    })
    .returning({ id: products.id });
  await logActivity({ action: "created", entityType: "product", entityId: id, userId, changes: { name: input.name, categoryId: input.categoryId } });
  return id;
}

/** Fields compared for the activity log. */
const LOGGED_FIELDS = [
  "name", "slug", "categoryId", "price", "unit", "url", "brochure", "mainImage", "seoTitle", "seoDescription", "hidden", "availability", "hsn",
  "specs", "description", "additional", "images", "youtube",
] as const;

/**
 * Save a product. With `expectedUpdatedAt` the save only goes through if
 * nobody else saved the product since the editor loaded it.
 */
export async function updateProduct(
  id: number,
  input: ProductInput,
  userId: number,
  expectedUpdatedAt?: Date
): Promise<ProductWithCategory | "not_found" | "conflict"> {
  const db = await requireDb();
  const before = (await db.select().from(products).where(eq(products.id, id)).limit(1))[0];
  if (!before) return "not_found";
  const sameVersion = expectedUpdatedAt
    ? sql`date_trunc('milliseconds', ${products.updatedAt}) = ${expectedUpdatedAt.toISOString()}::timestamptz`
    : undefined;
  const slug = await resolveSlug(input.slug, before.slug, id);
  const saved = await db
    .update(products)
    .set({
      slug,
      categoryId: input.categoryId,
      name: input.name,
      price: input.price || null,
      unit: input.unit || null,
      url: input.url || null,
      brochure: input.brochure || null,
      mainImage: input.mainImage || null,
      seoTitle: input.seoTitle || null,
      seoDescription: input.seoDescription || null,
      specs: input.specs,
      description: input.description,
      additional: input.additional,
      images: input.images,
      youtube: input.youtube,
      extraTables: input.extraTables,
      hidden: input.hidden,
      availability: input.availability || null,
      hsn: input.hsn || null,
    })
    .where(sameVersion ? and(eq(products.id, id), sameVersion) : eq(products.id, id))
    .returning({ id: products.id });
  if (!saved.length) return "conflict";
  const norm = (v: string) => v || null;
  const after = {
    ...input,
    price: norm(input.price),
    unit: norm(input.unit),
    url: norm(input.url),
    brochure: norm(input.brochure),
    mainImage: norm(input.mainImage),
    seoTitle: norm(input.seoTitle),
    seoDescription: norm(input.seoDescription),
    availability: norm(input.availability),
    hsn: norm(input.hsn),
  };
  await recordPriceChange({ productId: id, oldPrice: before.price, newPrice: after.price, oldUnit: before.unit, newUnit: after.unit, source: "edit", userId });
  const changes = diffFields(before as unknown as Record<string, unknown>, after, [...LOGGED_FIELDS]);
  await logActivity({ action: "updated", entityType: "product", entityId: id, userId, changes: Object.keys(changes).length ? changes : undefined });
  return (await getProduct(id))!;
}

/** Hide, show or move several products; returns how many changed. */
export async function bulkUpdateProducts(ids: number[], patch: { hidden?: boolean; categoryId?: number; availability?: z.infer<typeof availabilityInput> }, userId: number) {
  const db = await requireDb();
  if (patch.categoryId !== undefined) {
    const cat = await db.select({ id: categories.id }).from(categories).where(eq(categories.id, patch.categoryId)).limit(1);
    if (!cat[0]) throw new Error("Category not found.");
  }
  const set: Partial<typeof products.$inferInsert> = {};
  if (patch.hidden !== undefined) set.hidden = patch.hidden;
  if (patch.categoryId !== undefined) set.categoryId = patch.categoryId;
  if (patch.availability !== undefined) set.availability = patch.availability || null;
  const updated = await db.update(products).set(set).where(inArray(products.id, ids)).returning({ id: products.id });
  await logActivities(updated.map(r => ({ action: "updated" as const, entityType: "product" as const, entityId: r.id, userId, changes: { bulk: true, ...patch } })));
  return { count: updated.length };
}

/**
 * Copy a product as a starting point for a similar one. The copy is hidden
 * so it can't reach the site before someone reviews and publishes it.
 */
export async function duplicateProduct(id: number, userId: number): Promise<number | "not_found"> {
  const p = await getProduct(id);
  if (!p) return "not_found";
  const newId = await createProduct(
    {
      name: `${p.name} (copy)`.slice(0, 300),
      slug: "",
      categoryId: p.categoryId,
      price: p.price ?? "",
      unit: p.unit ?? "",
      availability: (p.availability ?? "") as ProductInput["availability"],
      hsn: p.hsn ?? "",
      url: p.url ?? "",
      brochure: p.brochure ?? "",
      mainImage: p.mainImage ?? "",
      seoTitle: p.seoTitle ?? "",
      seoDescription: p.seoDescription ?? "",
      specs: p.specs ?? [],
      description: p.description ?? [],
      additional: p.additional ?? [],
      images: p.images ?? [],
      youtube: p.youtube ?? [],
      extraTables: p.extraTables ?? [],
      hidden: true,
    },
    userId
  );
  await logActivity({ action: "created", entityType: "product", entityId: newId, userId, changes: { duplicatedFrom: id } });
  return newId;
}

/** "4,850" / "Rs. 1,20,000" → 4850 / 120000; null when no number. */
export function parsePriceNumber(s: string | null | undefined): number | null {
  const n = Number(String(s ?? "").replace(/[^\d.]/g, ""));
  return Number.isFinite(n) && n > 0 ? n : null;
}

/** Indian digit grouping: 53350 → "53,350", 1200000 → "12,00,000". */
export function formatPriceIN(n: number): string {
  const r = Math.round(n * 100) / 100;
  const neg = r < 0 ? "-" : "";
  const [i, d] = Math.abs(r).toString().split(".");
  const grouped =
    i.length <= 3 ? i : `${i.slice(0, -3).replace(/\B(?=(\d{2})+(?!\d))/g, ",")},${i.slice(-3)}`;
  return neg + grouped + (d ? `.${d}` : "");
}

/**
 * Raise or lower the price of several products by a percentage
 * (+10 = 10% increase, -5 = 5% decrease). Products without a readable
 * price are skipped and reported back.
 */
export async function bulkPriceUpdate(ids: number[], percent: number, userId: number) {
  const db = await requireDb();
  const rows = await db
    .select({ id: products.id, name: products.name, price: products.price })
    .from(products)
    .where(inArray(products.id, ids));
  const factor = 1 + percent / 100;
  let updated = 0;
  let skipped = 0;
  for (const r of rows) {
    const n = parsePriceNumber(r.price);
    const next = n == null ? null : formatPriceIN(n * factor);
    if (next == null || next === r.price) {
      skipped++;
      continue;
    }
    await db.update(products).set({ price: next }).where(eq(products.id, r.id));
    await recordPriceChange({ productId: r.id, oldPrice: r.price, newPrice: next, oldUnit: null, newUnit: null, source: "bulk", userId });
    await logActivity({
      action: "updated",
      entityType: "product",
      entityId: r.id,
      userId,
      changes: { bulk: "price", percent, from: r.price, to: next },
    });
    updated++;
  }
  return { updated, skipped, total: rows.length };
}

export async function deleteProduct(id: number, userId: number) {
  const db = await requireDb();
  const before = await db.select({ name: products.name }).from(products).where(eq(products.id, id)).limit(1);
  await db.delete(products).where(eq(products.id, id));
  await logActivity({ action: "deleted", entityType: "product", entityId: id, userId, changes: before[0] ? { name: before[0].name } : undefined });
}

/** Lightweight suggestions for autocomplete: id, name, slug (for links). */
export async function searchSuggestions(q: string, limit = 10) {
  const db = await requireDb();
  const trimmed = q.trim();
  if (!trimmed) return [];
  const pat = `%${trimmed.replace(/[\\%_]/g, m => `\\${m}`)}%`;
  return db
    .select({ id: products.id, name: products.name, slug: products.slug, hidden: products.hidden })
    .from(products)
    // Hidden products are included: staff often need to find them to bring them back.
    .where(ilike(products.name, pat))
    .orderBy(asc(products.position), asc(products.id))
    .limit(limit);
}

