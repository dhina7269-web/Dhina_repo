import { eq } from "drizzle-orm";
import { categories, products } from "../../drizzle/schema";
import { requireDb } from "../db";
import { logActivity } from "../activity/store";
import { csvCell } from "../enquiries/csv";
import { SLUG_RE } from "./store";
import { recordPriceChange } from "./priceHistory";
import { HSN_RE } from "@shared/quote";

/**
 * CSV export/import for the product catalogue. Complex fields travel as
 * compact JSON inside their cell so a round trip loses nothing; scalar
 * columns stay plain so they can be edited in Excel directly.
 * An empty cell on import means "leave unchanged" — imports never clear
 * a field by accident.
 */

const LIST_FIELDS = ["description", "additional", "images", "youtube"] as const;
const JSON_FIELDS = ["specs", ...LIST_FIELDS] as const;

export const PRODUCTS_CSV_HEADER = [
  "id",
  "slug",
  "name",
  "category",
  "price",
  "unit",
  "hidden",
  "availability",
  "hsn",
  "seoTitle",
  "seoDescription",
  "brochure",
  "url",
  "mainImage",
  "specs",
  "description",
  "additional",
  "images",
  "youtube",
];

export async function productsCsv(): Promise<string> {
  const db = await requireDb();
  const rows = await db
    .select({ product: products, categoryName: categories.name })
    .from(products)
    .innerJoin(categories, eq(categories.id, products.categoryId))
    .orderBy(products.position, products.id);
  const lines = [PRODUCTS_CSV_HEADER.map(csvCell).join(",")];
  for (const { product: p, categoryName } of rows) {
    const cell = (v: unknown) => csvCell(v);
    const json = (v: unknown) => JSON.stringify(v ?? []);
    lines.push(
      [
        p.id,
        p.slug,
        p.name,
        categoryName,
        p.price ?? "",
        p.unit ?? "",
        p.hidden ? "yes" : "no",
        p.availability ?? "",
        p.hsn ?? "",
        p.seoTitle ?? "",
        p.seoDescription ?? "",
        p.brochure ?? "",
        p.url ?? "",
        p.mainImage ?? "",
        json(p.specs),
        json(p.description),
        json(p.additional),
        json(p.images),
        json(p.youtube),
      ]
        .map(cell)
        .join(",")
    );
  }
  return "﻿" + lines.join("\r\n") + "\r\n";
}

/** Minimal RFC-4180-ish parser: quoted cells, "" escapes, CRLF/LF, BOM. */
export function parseCsv(text: string): string[][] {
  const src = text.replace(/^﻿/, "");
  const rows: string[][] = [];
  let row: string[] = [];
  let cell = "";
  let inQ = false;
  for (let i = 0; i < src.length; i++) {
    const c = src[i];
    if (inQ) {
      if (c === '"') {
        if (src[i + 1] === '"') {
          cell += '"';
          i++;
        } else inQ = false;
      } else cell += c;
    } else if (c === '"') inQ = true;
    else if (c === ",") {
      row.push(cell);
      cell = "";
    } else if (c === "\n") {
      row.push(cell);
      rows.push(row);
      row = [];
      cell = "";
    } else if (c !== "\r") cell += c;
  }
  if (cell !== "" || row.length) {
    row.push(cell);
    rows.push(row);
  }
  return rows.filter(r => r.some(c => c.trim() !== ""));
}

const parseJsonCell = (raw: string): unknown => {
  try {
    return JSON.parse(raw);
  } catch {
    return undefined;
  }
};

const TRUTHY = new Set(["yes", "true", "1", "hidden", "y"]);
const FALSY = new Set(["no", "false", "0", "live", "n"]);

export interface ImportSummary {
  updated: number;
  skipped: { row: number; reason: string }[];
}

/**
 * Apply a parsed CSV (header + rows) to the products table. Rows are matched
 * by id first, then slug, then exact name. Returns per-row skip reasons.
 */
export async function importProductsCsv(rows: string[][], userId: number): Promise<ImportSummary> {
  const db = await requireDb();
  if (rows.length < 2) return { updated: 0, skipped: [{ row: 0, reason: "File has no data rows." }] };

  const header = rows[0].map(h => h.trim().toLowerCase());
  const col = (name: string) => header.indexOf(name);
  const need = ["id", "slug", "name"].filter(n => col(n) === -1);
  if (need.length === 3) {
    return { updated: 0, skipped: [{ row: 1, reason: "Header must include id, slug or name columns." }] };
  }
  const ci = { id: col("id"), slug: col("slug"), name: col("name") };
  const scalarCols = {
    price: col("price"),
    unit: col("unit"),
    hidden: col("hidden"),
    availability: col("availability"),
    hsn: col("hsn"),
    seoTitle: col("seotitle"),
    seoDescription: col("seodescription"),
    brochure: col("brochure"),
    url: col("url"),
    mainImage: col("mainimage"),
    slugEdit: col("slug"),
  };
  const jsonCols = Object.fromEntries(JSON_FIELDS.map(f => [f, col(f)])) as Record<
    (typeof JSON_FIELDS)[number],
    number
  >;

  const all = await db
    .select({ product: products, categoryName: categories.name })
    .from(products)
    .innerJoin(categories, eq(categories.id, products.categoryId));
  const byId = new Map(all.map(r => [r.product.id, r]));
  const bySlug = new Map(all.map(r => [r.product.slug, r]));
  const byName = new Map(all.map(r => [r.product.name.toLowerCase(), r]));
  const catByName = new Map(all.map(r => [r.categoryName.toLowerCase(), r.product.categoryId]));

  const summary: ImportSummary = { updated: 0, skipped: [] };
  for (let ri = 1; ri < rows.length; ri++) {
    const cells = rows[ri];
    const at = (i: number) => (i >= 0 ? (cells[i] ?? "").trim() : "");
    const rowNo = ri + 1;
    const found =
      (ci.id >= 0 && /^\d+$/.test(at(ci.id)) ? byId.get(Number(at(ci.id))) : undefined) ??
      (ci.slug >= 0 && at(ci.slug) ? bySlug.get(at(ci.slug).toLowerCase()) : undefined) ??
      (ci.name >= 0 && at(ci.name) ? byName.get(at(ci.name).toLowerCase()) : undefined);
    if (!found) {
      summary.skipped.push({ row: rowNo, reason: "No product matches this row." });
      continue;
    }
    const p = found.product;
    const set: Record<string, unknown> = {};
    const changed: Record<string, unknown> = {};

    // Scalar columns: raw string → stored value; empty cell = unchanged.
    const scalar = (key: string, colIdx: number) => {
      if (colIdx < 0 || at(colIdx) === "") return;
      set[key] = at(colIdx);
      changed[key] = at(colIdx);
    };
    scalar("price", scalarCols.price);
    scalar("unit", scalarCols.unit);
    scalar("seoTitle", scalarCols.seoTitle);
    scalar("seoDescription", scalarCols.seoDescription);
    scalar("brochure", scalarCols.brochure);
    scalar("url", scalarCols.url);
    scalar("mainImage", scalarCols.mainImage);

    if (scalarCols.hidden >= 0 && at(scalarCols.hidden) !== "") {
      const h = at(scalarCols.hidden).toLowerCase();
      if (TRUTHY.has(h)) set.hidden = true;
      else if (FALSY.has(h)) set.hidden = false;
      else {
        summary.skipped.push({ row: rowNo, reason: `Bad hidden value: "${at(scalarCols.hidden)}".` });
        continue;
      }
      changed.hidden = set.hidden;
    }

    if (scalarCols.availability >= 0 && at(scalarCols.availability) !== "") {
      const a = at(scalarCols.availability).toLowerCase().replace(/[\s-]+/g, "_");
      if (a === "none" || a === "clear") set.availability = null;
      else if (["in_stock", "out_of_stock", "made_to_order", "discontinued"].includes(a)) set.availability = a;
      else {
        summary.skipped.push({ row: rowNo, reason: `Bad availability: "${at(scalarCols.availability)}" (use in_stock, out_of_stock, made_to_order, discontinued or none).` });
        continue;
      }
      changed.availability = set.availability;
    }

    if (scalarCols.hsn >= 0 && at(scalarCols.hsn) !== "") {
      if (!HSN_RE.test(at(scalarCols.hsn))) {
        summary.skipped.push({ row: rowNo, reason: `Bad HSN code: "${at(scalarCols.hsn)}" (4 to 8 digits).` });
        continue;
      }
      scalar("hsn", scalarCols.hsn);
    }

    const catIdx = header.indexOf("category");
    if (catIdx >= 0 && at(catIdx) !== "") {
      const id = catByName.get(at(catIdx).toLowerCase());
      if (!id) {
        summary.skipped.push({ row: rowNo, reason: `Unknown category: "${at(catIdx)}".` });
        continue;
      }
      set.categoryId = id;
      changed.categoryId = id;
    }

    if (scalarCols.slugEdit >= 0 && at(scalarCols.slugEdit) !== "") {
      const s = at(scalarCols.slugEdit).toLowerCase();
      if (!SLUG_RE.test(s) || s.length > 300) {
        summary.skipped.push({ row: rowNo, reason: `Bad slug: "${at(scalarCols.slugEdit)}".` });
        continue;
      }
      const clash = bySlug.get(s);
      if (clash && clash.product.id !== p.id) {
        summary.skipped.push({ row: rowNo, reason: `Slug "${s}" is already used.` });
        continue;
      }
      set.slug = s;
      changed.slug = s;
    }

    for (const f of JSON_FIELDS) {
      const idx = jsonCols[f];
      if (idx < 0 || at(idx) === "") continue;
      const parsed = parseJsonCell(at(idx));
      if (parsed === undefined) {
        summary.skipped.push({ row: rowNo, reason: `Invalid JSON in ${f} column.` });
        continue;
      }
      set[f] = parsed;
      changed[f] = parsed;
    }

    if (!Object.keys(set).length) {
      summary.skipped.push({ row: rowNo, reason: "Nothing to update (all editable cells empty)." });
      continue;
    }
    await db.update(products).set(set).where(eq(products.id, p.id));
    if ("price" in set || "unit" in set) {
      await recordPriceChange({
        productId: p.id,
        oldPrice: p.price,
        newPrice: "price" in set ? (set.price as string) : p.price,
        oldUnit: p.unit,
        newUnit: "unit" in set ? (set.unit as string) : p.unit,
        source: "import",
        userId,
      });
    }
    await logActivity({
      action: "updated",
      entityType: "product",
      entityId: p.id,
      userId,
      changes: { via: "csv-import", fields: Object.keys(changed) },
    });
    summary.updated++;
  }
  return summary;
}
