/**
 * Import the supplied catalogue (client/src/data/products.json) into Postgres.
 *
 *   pnpm products:import            wipe products + categories, import all 554
 *   pnpm products:import --verify   compare the database export with the file
 *
 * The import is destructive for these two tables only; run it once, before
 * staff start editing in the admin panel. --verify re-reads the database and
 * checks every field of every record against the file, in file order.
 */
import "dotenv/config";
import fs from "node:fs";
import path from "node:path";
import { fileURLToPath } from "node:url";
import { count, sql } from "drizzle-orm";
import { categories, products } from "../drizzle/schema";
import { loadCatalogueEntries, slugify, uniqueSlug, type CatalogueEntry } from "../server/products/catalogue";
import { requireDb } from "../server/db";

const root = path.resolve(path.dirname(fileURLToPath(import.meta.url)), "..");
const sourceFile = path.join(root, "client", "src", "data", "products.json");
const source = JSON.parse(fs.readFileSync(sourceFile, "utf8")) as CatalogueEntry[];

const FIELDS: (keyof CatalogueEntry)[] = [
  "category",
  "categoryPage",
  "categoryDescription",
  "name",
  "url",
  "price",
  "unit",
  "specs",
  "description",
  "extraTables",
  "additional",
  "images",
  "youtube",
  "brochure",
  "mainImage",
];

function eq(a: unknown, b: unknown) {
  return JSON.stringify(a ?? null) === JSON.stringify(b ?? null);
}

/** Field-by-field diff of the database export against the source file. */
export function diffCatalogue(expected: CatalogueEntry[], actual: CatalogueEntry[]) {
  const problems: string[] = [];
  if (expected.length !== actual.length) {
    problems.push(`record count: file has ${expected.length}, database exports ${actual.length}`);
  }
  const n = Math.min(expected.length, actual.length);
  for (let i = 0; i < n; i++) {
    for (const f of FIELDS) {
      if (!eq(expected[i][f], actual[i][f])) {
        problems.push(`#${i + 1} ${expected[i].name.slice(0, 60)} → ${f}`);
        if (problems.length >= 50) return problems;
      }
    }
  }
  return problems;
}

async function importAll() {
  const db = await requireDb();

  // Categories in first-seen order, exactly as the file presents them.
  const catOrder = new Map<string, { page: string; description: string }>();
  for (const p of source) {
    if (!catOrder.has(p.category)) catOrder.set(p.category, { page: p.categoryPage, description: p.categoryDescription });
  }
  const catId = new Map<string, number>();
  let pos = 0;
  for (const [name, info] of catOrder) {
    const [{ id }] = await db
      .insert(categories)
      .values({ name, page: info.page || null, description: info.description || null, position: pos++ })
      .returning({ id: categories.id });
    catId.set(name, id);
  }

  // Ids are written explicitly so they always equal the catalogue position
  // (seed file) or the id stored in a published file — product URLs depend on
  // them never changing. Slugs come from the file when present.
  const usedSlugs = new Set<string>();
  const rows = source.map((p, i) => ({
    id: p.id ?? i + 1,
    slug: uniqueSlug(p.slug?.trim() || slugify(p.name), usedSlugs),
    categoryId: catId.get(p.category)!,
    position: i,
    name: p.name,
    url: p.url || null,
    price: p.price || null,
    unit: p.unit || null,
    specs: p.specs ?? [],
    description: p.description ?? [],
    extraTables: p.extraTables ?? [],
    additional: p.additional ?? [],
    images: p.images ?? [],
    youtube: p.youtube ?? [],
    brochure: p.brochure || null,
    mainImage: p.mainImage || null,
    hidden: false,
  }));
  // Batched inserts keep each statement well under packet limits.
  for (let i = 0; i < rows.length; i += 50) {
    await db.insert(products).values(rows.slice(i, i + 50));
  }
  // Explicit ids do not advance the serial sequence; resync it so products
  // created later in the admin panel cannot collide.
  await db.execute(
    sql`SELECT setval(pg_get_serial_sequence('products', 'id'), (SELECT MAX(id) FROM products))`
  );
  return { categories: catOrder.size, products: rows.length };
}

async function verify() {
  const actual = await loadCatalogueEntries();
  const problems = diffCatalogue(source, actual);
  if (problems.length) {
    console.error(`Verification FAILED — ${problems.length}+ field differences:`);
    problems.slice(0, 50).forEach(p => console.error("  " + p));
    process.exitCode = 1;
  } else {
    console.log(`Verification OK — all ${source.length} records across ${catOrderCount()} categories match the file field by field.`);
  }
}

function catOrderCount() {
  return new Set(source.map(p => p.category)).size;
}

async function main() {
  if (process.argv.includes("--verify")) {
    await verify();
    return;
  }
  const db = await requireDb();
  const [{ n: existing }] = await db.select({ n: count() }).from(products);
  if (Number(existing) > 0 && !process.argv.includes("--force")) {
    throw new Error("The products table is not empty. Pass --force to wipe and re-import.");
  }
  await db.delete(products);
  await db.delete(categories);
  const done = await importAll();
  console.log(`Imported ${done.products} products in ${done.categories} categories.`);
  await verify();
}

main()
  .then(() => process.exit(process.exitCode ?? 0))
  .catch(err => {
    console.error(err instanceof Error ? err.message : err);
    process.exit(1);
  });
