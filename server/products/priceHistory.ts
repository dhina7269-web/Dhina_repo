import { desc, eq } from "drizzle-orm";
import { productPriceHistory, users } from "../../drizzle/schema";
import { requireDb } from "../db";

const norm = (v: string | null | undefined) => (v ?? "").trim() || null;

/**
 * Record a price or unit change. Does nothing when neither changed, and never
 * throws: a history problem must not undo a saved product.
 */
export async function recordPriceChange(entry: {
  productId: number;
  oldPrice: string | null | undefined;
  newPrice: string | null | undefined;
  oldUnit: string | null | undefined;
  newUnit: string | null | undefined;
  source: "edit" | "bulk" | "import";
  userId: number;
}) {
  const oldPrice = norm(entry.oldPrice);
  const newPrice = norm(entry.newPrice);
  const oldUnit = norm(entry.oldUnit);
  const newUnit = norm(entry.newUnit);
  if (oldPrice === newPrice && oldUnit === newUnit) return;
  try {
    const db = await requireDb();
    await db.insert(productPriceHistory).values({
      productId: entry.productId,
      oldPrice,
      newPrice,
      oldUnit,
      newUnit,
      source: entry.source,
      userId: entry.userId,
    });
  } catch (err) {
    console.error("[Price history] Could not record:", (err as Error).message);
  }
}

export async function listPriceHistory(productId: number) {
  const db = await requireDb();
  return db
    .select({
      id: productPriceHistory.id,
      oldPrice: productPriceHistory.oldPrice,
      newPrice: productPriceHistory.newPrice,
      oldUnit: productPriceHistory.oldUnit,
      newUnit: productPriceHistory.newUnit,
      source: productPriceHistory.source,
      createdAt: productPriceHistory.createdAt,
      userName: users.name,
    })
    .from(productPriceHistory)
    .leftJoin(users, eq(users.id, productPriceHistory.userId))
    .where(eq(productPriceHistory.productId, productId))
    .orderBy(desc(productPriceHistory.id))
    .limit(100);
}
