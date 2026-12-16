/**
 * Write the catalogue files (products.json, card-images.json, photos.json,
 * legacy-redirects.json) from the newest successful publish in the database.
 *
 *   pnpm catalogue:restore
 *
 * Why: those files are in git, but on a live site the admin panel's
 * "Publish changes" is what writes them. Pulling new code from git brings
 * back the committed copies, which would quietly undo everything published
 * since. `pnpm build` runs this first, so a deploy always builds the
 * published catalogue. Without DATABASE_URL (or with no publish yet) it
 * leaves the files alone.
 */
import "dotenv/config";
import { desc, inArray, isNotNull, and } from "drizzle-orm";
import { publishes } from "../drizzle/schema";
import { getDb } from "../server/db";
import { writeSnapshotFiles } from "../server/products/publish";

async function main() {
  const db = await getDb();
  if (!db) {
    console.log("[catalogue:restore] No DATABASE_URL; keeping the catalogue files as they are.");
    return;
  }
  const rows = await db
    .select({ id: publishes.id, snapshot: publishes.snapshot })
    .from(publishes)
    .where(and(isNotNull(publishes.snapshot), inArray(publishes.status, ["success", "rollback"])))
    .orderBy(desc(publishes.id))
    .limit(1);
  const latest = rows[0];
  if (!latest?.snapshot) {
    console.log("[catalogue:restore] Nothing has been published from the admin panel yet; keeping the files.");
    return;
  }
  writeSnapshotFiles(latest.snapshot);
  console.log(`[catalogue:restore] Wrote the catalogue from publish #${latest.id} (${latest.snapshot.products.length} products).`);
}

main()
  .then(() => process.exit(0))
  .catch(err => {
    console.error("[catalogue:restore]", err instanceof Error ? err.message : err);
    process.exit(1);
  });
