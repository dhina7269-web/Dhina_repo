import { spawn } from "node:child_process";
import fs from "node:fs";
import path from "node:path";
import { createRequire } from "node:module";
import { and, desc, eq, inArray, isNotNull, lt, sql } from "drizzle-orm";
import { TRPCError } from "@trpc/server";
import { products, publishes } from "../../drizzle/schema";
import { requireDb } from "../db";
import { logActivity } from "../activity/store";
import { applyUpdate, prepareUpdate } from "./siteData";
import { dataDir, projectRoot, publicImagesDir, UPLOADED_IMAGE } from "./paths";
import { diffSnapshots, summarise, type PublishChanges } from "./changes";
import { buildLegacyRedirects, loadCatalogueEntries, mergeCardImages, remapPhotos, type CatalogueEntry } from "./catalogue";
import {
  exportGalleryPhotos,
  exportHeroSlides,
  exportHomeFeatured,
  exportHomeImages,
  exportJobs,
  exportReviews,
  exportHomeContent,
  getStoredHome,
  getSettings,
  publicSettings,
} from "../content/store";
import { galleryPhotos, heroSlides, homeImageSlots } from "../../drizzle/schema";
import { homePictures } from "../../shared/homeContent";

/**
 * "Publish changes" and "Roll back".
 *
 * Both run as a background job: the request that starts one returns at once
 * with the publish id, and the admin panel polls `publishState` until it
 * finishes: a full build can take longer than a proxy will hold a request open.
 *
 * Usually only the data and the pages are written again (siteData.ts), which
 * takes seconds. The site is bundled anew only when its code has changed since
 * the live site was built.
 *
 * The site is made in a side folder (dist/.build-<id>) and put live only when
 * everything in it is ready, so visitors never see a missing or half-built
 * dist/public. If anything fails, the catalogue files are put back as they
 * were and the live site is untouched.
 */

/** The one job that may run at a time (file writes and builds must not interleave). */
let running: { id: number; done: Promise<void> } | null = null;

/** Snapshots older than this many publishes lose their file payload. */
const KEEP_SNAPSHOTS = 15;
/** Uploaded pictures no product uses are removed once they are this old. */
const ORPHAN_IMAGE_AGE_MS = 24 * 60 * 60_000;
type Snapshot = NonNullable<(typeof publishes.$inferSelect)["snapshot"]>;

function run(cmd: string, args: string[], cwd: string, env: NodeJS.ProcessEnv = process.env): Promise<string> {
  return new Promise((resolve, reject) => {
    const child = spawn(cmd, args, { cwd, env, windowsHide: true });
    let out = "";
    child.stdout.on("data", d => (out += d));
    child.stderr.on("data", d => (out += d));
    const timer = setTimeout(() => {
      child.kill();
      reject(new Error(`\`${path.basename(cmd)} ${args.join(" ")}\` timed out.`));
    }, 10 * 60_000);
    child.on("error", err => {
      clearTimeout(timer);
      reject(err);
    });
    child.on("close", code => {
      clearTimeout(timer);
      if (code === 0) resolve(out);
      else reject(new Error(`\`${path.basename(cmd)} ${args.join(" ")}\` failed (exit ${code}):\n${out.slice(-3000)}`));
    });
  });
}

/** vite's JS entry, resolved through the package so pnpm's layout works. */
function viteBin(): string {
  const require = createRequire(import.meta.url);
  try {
    return path.join(path.dirname(require.resolve("vite/package.json")), "bin", "vite.js");
  } catch {
    throw new TRPCError({
      code: "PRECONDITION_FAILED",
      message: "vite is not installed; run pnpm install before publishing.",
    });
  }
}

function readJson<T>(file: string, fallback: T): T {
  try {
    return JSON.parse(fs.readFileSync(file, "utf8")) as T;
  } catch {
    return fallback;
  }
}

export function dataFiles() {
  const dir = dataDir();
  return {
    products: path.join(dir, "products.json"),
    cardImages: path.join(dir, "card-images.json"),
    photos: path.join(dir, "photos.json"),
    redirects: path.join(dir, "legacy-redirects.json"),
    settings: path.join(dir, "settings.json"),
    jobs: path.join(dir, "jobs.json"),
    reviews: path.join(dir, "reviews.json"),
    heroSlides: path.join(dir, "hero-slides.json"),
    homeFeatured: path.join(dir, "home-featured.json"),
    homeImages: path.join(dir, "home-images.json"),
    homeContent: path.join(dir, "home-content.json"),
  };
}

type DataFiles = ReturnType<typeof dataFiles>;
/** Snapshot keys are the same names as the data files they write. */
type FileKey = keyof DataFiles;
const FILE_KEYS = Object.keys(dataFiles()) as FileKey[];

/** Every catalogue + content file exactly as it is now (to put back on failure). */
function readCurrentFiles(): Record<FileKey, string | null> {
  const f = dataFiles();
  const read = (p: string) => (fs.existsSync(p) ? fs.readFileSync(p, "utf8") : null);
  return Object.fromEntries(FILE_KEYS.map(k => [k, read(f[k])])) as Record<FileKey, string | null>;
}

function restoreFiles(saved: Record<FileKey, string | null>) {
  const f = dataFiles();
  for (const key of FILE_KEYS) {
    const content = saved[key];
    if (content === null) fs.rmSync(f[key], { force: true });
    else fs.writeFileSync(f[key], content);
  }
}

export function writeSnapshotFiles(s: Snapshot) {
  const f = dataFiles();
  const entries: [FileKey, unknown][] = [
    ["products", s.products],
    ["cardImages", s.cardImages],
    ["photos", s.photos],
    ["redirects", s.redirects],
    ["settings", s.settings && publicSettings(s.settings)],
    ["jobs", s.jobs],
    ["reviews", s.reviews],
    ["heroSlides", s.heroSlides],
    ["homeFeatured", s.homeFeatured],
    ["homeImages", s.homeImages],
    // Versions from before these texts could be changed showed the originals.
    ["homeContent", s.homeContent ?? {}],
  ];
  for (const [key, value] of entries) {
    if (value !== undefined) fs.writeFileSync(f[key], JSON.stringify(value));
  }
}

/** Rename with a few retries: on Windows a file being sent to a visitor briefly locks its folder. */
async function renameWithRetry(from: string, to: string) {
  for (let attempt = 0; ; attempt++) {
    try {
      fs.renameSync(from, to);
      return;
    } catch (err) {
      if (attempt >= 9) throw err;
      await new Promise(r => setTimeout(r, 300));
    }
  }
}

/** Delete a folder. Leftovers are harmless (removed at the next start), so a locked one is not an error. */
function removeFolder(dir: string) {
  try {
    fs.rmSync(dir, { recursive: true, force: true, maxRetries: 5, retryDelay: 200 });
  } catch (err) {
    console.warn(`[Publish] Could not remove ${path.basename(dir)}:`, (err as Error).message);
  }
}

const filesIn = (dir: string): string[] =>
  fs.existsSync(dir)
    ? fs.readdirSync(dir, { recursive: true, withFileTypes: true })
        .filter(e => e.isFile())
        .map(e => path.relative(dir, path.join(e.parentPath, e.name)))
    : [];

/**
 * Make `live` the same as `next` file by file. Pages are copied last, once
 * every script and picture they need is there; files the new site no longer
 * has are removed after that.
 */
async function copyOver(next: string, live: string) {
  const files = filesIn(next);
  const isPage = (f: string) => f.endsWith(".html");
  for (const f of [...files.filter(f => !isPage(f)), ...files.filter(isPage)]) {
    const to = path.join(live, f);
    fs.mkdirSync(path.dirname(to), { recursive: true });
    for (let attempt = 0; ; attempt++) {
      try {
        fs.copyFileSync(path.join(next, f), to);
        break;
      } catch (err) {
        if (attempt >= 9) throw err;
        await new Promise(r => setTimeout(r, 200));
      }
    }
  }
  const keep = new Set(files);
  for (const f of filesIn(live)) if (!keep.has(f)) fs.rmSync(path.join(live, f), { force: true });
}

/**
 * Put the finished build in place of the live site. Normally the folders are
 * renamed. Windows refuses that while any program (an editor, a file watcher,
 * the virus scanner) has a folder inside open; the files are then copied over.
 */
export async function swapSite(next: string, live: string, old: string) {
  const hadLive = fs.existsSync(live);
  try {
    if (hadLive) await renameWithRetry(live, old);
    await renameWithRetry(next, live);
  } catch (err) {
    console.warn("[Publish] The site folder is in use; copying the files instead.", (err as Error).message);
    if (hadLive && !fs.existsSync(live)) {
      try {
        fs.renameSync(old, live);
      } catch {
        await copyOver(old, live);
      }
    }
    await copyOver(next, live);
  }
  removeFolder(old);
}

/** Make the new site in a side folder, then swap it in for dist/public. */
async function rebuild(jobId: number) {
  const root = projectRoot();
  const dist = path.join(root, "dist");
  const next = path.join(dist, `.build-${jobId}`);
  const live = path.join(dist, "public");
  removeFolder(next);
  try {
    const dataOnly = prepareUpdate(root, live, next, process.env.SITE_URL);
    if (!dataOnly) await run(process.execPath, [viteBin(), "build", "--outDir", next, "--emptyOutDir"], root);
    await run(process.execPath, [path.join("scripts", "prerender.mjs")], root, { ...process.env, PRERENDER_OUT: next });
    if (dataOnly) await applyUpdate(root, next, live);
    else await swapSite(next, live, path.join(dist, `.old-${jobId}`));
  } finally {
    removeFolder(next);
  }
}

/** Keep publish history, but only the newest few rows keep full snapshots. */
async function pruneSnapshots() {
  const db = await requireDb();
  await db.execute(sql`
    UPDATE "publishes" SET "snapshot" = NULL
    WHERE "snapshot" IS NOT NULL
      AND "id" NOT IN (
        SELECT "id" FROM "publishes" WHERE "snapshot" IS NOT NULL ORDER BY "id" DESC LIMIT ${KEEP_SNAPSHOTS}
      )
  `);
}

/** The stored file name an image reference points to ("/images/x.jpg" → "x.webp"). */
export const imageKey = (n: string) => n.replace(/^.*\//, "").replace(/\.[^.]+$/, "") + ".webp";

/**
 * Images the live site or a kept rollback copy uses: every product, hero
 * slide, home picture and Photos-page row inside a stored snapshot.
 */
export async function imagesInSnapshots(): Promise<Set<string>> {
  const db = await requireDb();
  const used = new Set<string>();
  const add = (n: string | null | undefined) => n && used.add(imageKey(n));
  for (const s of await db.select({ snapshot: publishes.snapshot }).from(publishes).where(isNotNull(publishes.snapshot))) {
    for (const e of s.snapshot?.products ?? []) {
      e.images?.forEach(add);
      add(e.mainImage);
    }
    for (const slide of (s.snapshot?.heroSlides ?? []) as { image?: string | null }[]) add(slide.image);
    for (const slot of Object.values(s.snapshot?.homeImages ?? {}) as { src?: string }[]) add(slot.src);
    homePictures(s.snapshot?.homeContent).forEach(add);
    for (const row of (s.snapshot?.photos ?? []) as [number, string, string][]) add(row?.[1]);
  }
  return used;
}

/** Images the admin panel's own data uses now, published or not. */
export async function imagesInDatabase(): Promise<Set<string>> {
  const db = await requireDb();
  const used = new Set<string>();
  const add = (n: string | null | undefined) => n && used.add(imageKey(n));
  for (const p of await db.select({ images: products.images, mainImage: products.mainImage }).from(products)) {
    p.images?.forEach(add);
    add(p.mainImage);
  }
  for (const s of await db.select({ image: heroSlides.image }).from(heroSlides)) add(s.image);
  for (const s of await db.select({ image: homeImageSlots.image }).from(homeImageSlots)) add(s.image);
  homePictures(await getStoredHome()).forEach(add);
  for (const s of await db.select({ image: galleryPhotos.image }).from(galleryPhotos)) add(s.image);
  return used;
}

/**
 * Remove uploaded pictures that nothing uses — no product (hidden ones
 * included), content row, live site or kept rollback copy — once they are a
 * day old: uploads that were never saved, and pictures taken off a product.
 */
export async function removeOrphanImages(now = Date.now()): Promise<number> {
  const used = new Set([...(await imagesInSnapshots()), ...(await imagesInDatabase())]);
  const dir = publicImagesDir();
  let removed = 0;
  for (const name of fs.existsSync(dir) ? fs.readdirSync(dir) : []) {
    if (!UPLOADED_IMAGE.test(name) || used.has(name)) continue;
    const file = path.join(dir, name);
    if (now - fs.statSync(file).mtimeMs < ORPHAN_IMAGE_AGE_MS) continue;
    fs.rmSync(file, { force: true });
    removed++;
  }
  return removed;
}

async function finish(id: number, patch: Partial<typeof publishes.$inferInsert>) {
  const db = await requireDb();
  await db.update(publishes).set({ ...patch, finishedAt: new Date() }).where(eq(publishes.id, id));
}

/** Work out the four catalogue files from the database. */
async function snapshotFromDatabase(): Promise<Snapshot> {
  const f = dataFiles();
  const entries = await loadCatalogueEntries();
  if (!entries.length) {
    throw new TRPCError({ code: "PRECONDITION_FAILED", message: "The catalogue is empty; nothing to publish." });
  }
  // Card picks and photo rows are carried over by matching, not recomputed from scratch.
  const previousEntries = readJson<CatalogueEntry[]>(f.products, []);
  const previousPicks = readJson<Record<string, string>>(f.cardImages, {});
  const photoRows = readJson<[number, string, string][]>(f.photos, []);
  const previousRedirects = readJson<Record<string, string>>(f.redirects, {});
  // The gallery owns photos.json once it has rows; until then carry the file over.
  const gallery = await exportGalleryPhotos(entries);
  return {
    products: entries,
    cardImages: mergeCardImages({ entries: previousEntries, picks: previousPicks }, entries),
    photos: gallery ?? remapPhotos(photoRows, entries),
    redirects: buildLegacyRedirects(previousEntries, entries, previousRedirects),
    settings: publicSettings(await getSettings()),
    jobs: await exportJobs(),
    reviews: await exportReviews(),
    heroSlides: await exportHeroSlides(),
    homeFeatured: await exportHomeFeatured(),
    homeImages: await exportHomeImages(),
    homeContent: await exportHomeContent(),
  };
}

/** The version that was live before publish `id`; null when it was the first. */
async function snapshotBefore(id: number): Promise<{ id: number; snapshot: Snapshot } | null> {
  const db = await requireDb();
  const [row] = await db
    .select({ id: publishes.id, snapshot: publishes.snapshot })
    .from(publishes)
    .where(and(lt(publishes.id, id), isNotNull(publishes.snapshot), inArray(publishes.status, ["success", "rollback"])))
    .orderBy(desc(publishes.id))
    .limit(1);
  return row?.snapshot?.products ? { id: row.id, snapshot: row.snapshot } : null;
}

/** The one-line summary kept in the activity log, so it outlives the pruned snapshots. */
async function summaryFor(id: number, snapshot: Snapshot): Promise<string> {
  try {
    const before = await snapshotBefore(id);
    return before ? summarise(diffSnapshots(snapshot, before.snapshot)) : "First publish";
  } catch (err) {
    console.error("[Publish] Could not summarise the changes:", (err as Error).message);
    return "";
  }
}

async function runJob(id: number, userId: number, kind: "publish" | "rollback", fromPublishId?: number, rollbackTo?: Snapshot) {
  const saved = readCurrentFiles();
  let snapshot: Snapshot | undefined;
  try {
    snapshot = rollbackTo ?? (await snapshotFromDatabase());
    writeSnapshotFiles(snapshot);
    await rebuild(id);
    await finish(id, {
      status: kind === "publish" ? "success" : "rollback",
      productCount: snapshot.products.length,
      snapshot,
    });
    const summary = await summaryFor(id, snapshot);
    await pruneSnapshots();
    await logActivity(
      kind === "publish"
        ? { action: "published", entityType: "publish", entityId: id, userId, changes: { productCount: snapshot.products.length, summary } }
        : { action: "rollback", entityType: "publish", entityId: id, userId, changes: { fromPublishId, summary } }
    );
    await removeOrphanImages().catch(err => console.error("[Publish] Image clean-up failed:", err.message));
  } catch (err) {
    // The live site was never touched; put the catalogue files back to match it.
    try {
      restoreFiles(saved);
    } catch (restoreErr) {
      console.error("[Publish] Could not restore catalogue files:", (restoreErr as Error).message);
    }
    const message = err instanceof Error ? err.message : String(err);
    console.error(`[Publish] Job ${id} failed:`, message);
    await finish(id, { status: "failed", error: message.slice(0, 4000) }).catch(() => {});
  }
}

async function start(userId: number, kind: "publish" | "rollback", fromPublishId?: number, rollbackTo?: Snapshot) {
  if (running) {
    throw new TRPCError({ code: "CONFLICT", message: "A publish is already running. Wait for it to finish." });
  }
  if (kind === "publish") viteBin(); // fail fast, before a history row is written
  const db = await requireDb();
  const [{ id }] = await db.insert(publishes).values({ userId, status: "running" }).returning({ id: publishes.id });
  const done = runJob(id, userId, kind, fromPublishId, rollbackTo).finally(() => {
    if (running?.id === id) running = null;
  });
  running = { id, done };
  return { publishId: id };
}

/** Start rebuilding the site from the database. Returns at once. */
export function publishCatalogue(userId: number) {
  return start(userId, "publish");
}

/**
 * Start restoring the site files from a past publish. The database is not
 * changed: the products as they are now show up as unpublished changes, and
 * the next publish puts them live again.
 */
export async function rollbackPublish(publishId: number, userId: number) {
  const db = await requireDb();
  const rows = await db.select().from(publishes).where(eq(publishes.id, publishId)).limit(1);
  const pub = rows[0];
  if (!pub) throw new TRPCError({ code: "NOT_FOUND", message: "Publish not found." });
  if (!pub.snapshot) {
    throw new TRPCError({ code: "PRECONDITION_FAILED", message: "This publish's snapshot was pruned; it cannot be restored." });
  }
  return start(userId, "rollback", publishId, pub.snapshot);
}

/** The newest publish job, for the admin panel to show progress. */
export async function latestPublish() {
  const db = await requireDb();
  const rows = await db
    .select({
      id: publishes.id,
      status: publishes.status,
      error: publishes.error,
      productCount: publishes.productCount,
      createdAt: publishes.createdAt,
      finishedAt: publishes.finishedAt,
    })
    .from(publishes)
    .orderBy(desc(publishes.id))
    .limit(1);
  return rows[0] ?? null;
}

/**
 * At server start no job can be running, so a "running" row was cut short by
 * a restart or crash. Mark it failed so the history is truthful.
 */
export async function markInterruptedPublishes() {
  const db = await requireDb();
  await db
    .update(publishes)
    .set({ status: "failed", error: "The server restarted while this was running. The live site was not changed.", finishedAt: new Date() })
    .where(eq(publishes.status, "running"));
  // Side folders left behind by an interrupted build. If it stopped halfway
  // through the swap, the previous site is still in .old-<id>: put it back.
  const dist = path.join(projectRoot(), "dist");
  const live = path.join(dist, "public");
  for (const name of fs.existsSync(dist) ? fs.readdirSync(dist).sort() : []) {
    if (!/^\.(build|old)-\d+$/.test(name)) continue;
    const dir = path.join(dist, name);
    if (name.startsWith(".old-") && !fs.existsSync(live)) await copyOver(dir, live);
    removeFolder(dir);
  }
}

/**
 * What one past publish changed, against the version that was live before it.
 * `first` when there was none; null when either copy is no longer kept.
 */
export async function publishChanges(id: number): Promise<({ first: false } & PublishChanges) | { first: true } | null> {
  const db = await requireDb();
  const [row] = await db.select({ status: publishes.status, snapshot: publishes.snapshot }).from(publishes).where(eq(publishes.id, id)).limit(1);
  if (!row) throw new TRPCError({ code: "NOT_FOUND", message: "Publish not found." });
  if (!row.snapshot?.products) return null;
  const before = await snapshotBefore(id);
  if (before) return { first: false, ...diffSnapshots(row.snapshot, before.snapshot) };
  // Nothing earlier is kept: either this was the first, or the earlier copies were pruned.
  const [earlier] = await db
    .select({ id: publishes.id })
    .from(publishes)
    .where(and(lt(publishes.id, id), inArray(publishes.status, ["success", "rollback"])))
    .limit(1);
  return earlier ? null : { first: true };
}

/**
 * What "Publish changes" will change, against the newest published snapshot.
 * Null before the first publish.
 */
export async function pendingPublishChanges(): Promise<PublishChanges | null> {
  const db = await requireDb();
  const [latest] = await db
    .select({ snapshot: publishes.snapshot })
    .from(publishes)
    .where(and(isNotNull(publishes.snapshot), inArray(publishes.status, ["success", "rollback"])))
    .orderBy(desc(publishes.id))
    .limit(1);
  if (!latest?.snapshot?.products) return null;
  return diffSnapshots(await snapshotFromDatabase(), latest.snapshot);
}
