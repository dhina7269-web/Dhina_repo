import { and, asc, count, eq, like, sql, type SQL } from "drizzle-orm";
import { z } from "zod";
import { categories, products, type Category, type Product } from "../../drizzle/schema";
import { requireDb } from "../db";

const text = (max: number) => z.string().max(max);
const stringList = (maxItems: number, maxLen = 5000) =>
  z.array(z.string().max(maxLen)).max(maxItems);

/**
 * Everything the admin form can change. Mirrors the products.json fields one
 * to one; `extraTables` stays read-only in the UI but is still accepted here
 * so an export→import round trip loses nothing.
 */
export const productInput = z.object({
  name: z.string().trim().min(1, "Name is required").max(300),
  categoryId: z.number().int().positive(),
  price: text(40).default(""),
  unit: text(40).default(""),
  url: text(500).default(""),
  brochure: text(500).default(""),
  mainImage: text(255).default(""),
  specs: z.array(z.tuple([text(300), text(2000)])).max(100).default([]),
  description: stringList(100).default([]),
  additional: stringList(100).default([]),
  images: z.array(text(255)).max(50).default([]),
  youtube: z.array(text(200)).max(20).default([]),
  extraTables: z.array(z.array(z.array(text(1000)))).max(50).default([]),
  hidden: z.boolean().default(false),
});
export type ProductInput = z.infer<typeof productInput>;

export const listInput = z.object({
  q: z.string().trim().max(200).optional(),
  categoryId: z.number().int().positive().optional(),
  visibility: z.enum(["all", "live", "hidden"]).default("all"),
  page: z.number().int().min(1).max(10_000).default(1),
});
export type ListInput = z.infer<typeof listInput>;

function listWhere(f: ListInput): SQL | undefined {
  const parts: SQL[] = [];
  if (f.categoryId) parts.push(eq(products.categoryId, f.categoryId));
  if (f.visibility === "live") parts.push(eq(products.hidden, false));
  if (f.visibility === "hidden") parts.push(eq(products.hidden, true));
  const q = f.q?.trim();
  if (q) {
    const pat = `%${q.replace(/[\\%_]/g, m => `\\${m}`)}%`;
    parts.push(like(products.name, pat));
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
        updatedAt: products.updatedAt,
        categoryName: categories.name,
      })
      .from(products)
      .innerJoin(categories, eq(categories.id, products.categoryId))
      .where(w)
      .orderBy(asc(products.position), asc(products.id))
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

export async function createProduct(input: ProductInput): Promise<number> {
  const db = await requireDb();
  const [{ next }] = await db
    .select({ next: sql<number>`coalesce(max(${products.position}), -1) + 1` })
    .from(products);
  const [{ id }] = await db
    .insert(products)
    .values({ ...input, position: Number(next) })
    .returning({ id: products.id });
  return id;
}

export async function updateProduct(id: number, input: ProductInput) {
  const db = await requireDb();
  await db
    .update(products)
    .set({
      categoryId: input.categoryId,
      name: input.name,
      price: input.price || null,
      unit: input.unit || null,
      url: input.url || null,
      brochure: input.brochure || null,
      mainImage: input.mainImage || null,
      specs: input.specs,
      description: input.description,
      additional: input.additional,
      images: input.images,
      youtube: input.youtube,
      extraTables: input.extraTables,
      hidden: input.hidden,
    })
    .where(eq(products.id, id));
  return getProduct(id);
}

export async function deleteProduct(id: number) {
  const db = await requireDb();
  await db.delete(products).where(eq(products.id, id));
}

