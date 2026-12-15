import { readdir, stat, unlink } from "node:fs/promises";
import path from "node:path";
import { heroSlides, homeImageSlots, products } from "../../drizzle/schema";
import { requireDb } from "../db";
import { publicImagesDir, UPLOADED_IMAGE } from "../products/paths";
import { stripExt } from "../products/catalogue";

export interface MediaFile {
  name: string;
  size: number;
  modified: string;
  /** Products + content rows referencing this image (0 = safe to delete). */
  usedBy: number;
}

/** Every image file on disk with a count of catalogue/content references. */
export async function listMedia(): Promise<MediaFile[]> {
  const dir = publicImagesDir();
  const names = (await readdir(dir)).filter(n => /\.(webp|png|jpe?g|gif|avif|svg)$/i.test(n));
  const db = await requireDb();
  const [prods, slides, slots] = await Promise.all([
    db.select({ images: products.images, mainImage: products.mainImage }).from(products),
    db.select({ image: heroSlides.image }).from(heroSlides),
    db.select({ image: homeImageSlots.image }).from(homeImageSlots),
  ]);
  const used = new Map<string, number>();
  const bump = (file: string | null | undefined) => {
    if (!file) return;
    const key = stripExt(path.basename(file));
    used.set(key, (used.get(key) ?? 0) + 1);
  };
  for (const p of prods) {
    for (const im of p.images ?? []) bump(im);
    bump(p.mainImage);
  }
  for (const s of slides) bump(s.image);
  for (const s of slots) bump(s.image);
  const out: MediaFile[] = [];
  for (const name of names) {
    const st = await stat(path.join(dir, name)).catch(() => null);
    out.push({
      name,
      size: st?.size ?? 0,
      modified: st?.mtime.toISOString() ?? "",
      usedBy: used.get(stripExt(name)) ?? 0,
    });
  }
  return out.sort((a, b) => b.modified.localeCompare(a.modified));
}

/**
 * Delete an uploaded image that nothing references. Imported catalogue
 * photos (not matching the upload pattern) can never be deleted here.
 */
export async function deleteMedia(name: string): Promise<"deleted" | "in_use" | "not_found" | "protected"> {
  if (!UPLOADED_IMAGE.test(name)) return "protected";
  const files = await listMedia();
  const f = files.find(x => x.name === name);
  if (!f) return "not_found";
  if (f.usedBy > 0) return "in_use";
  await unlink(path.join(publicImagesDir(), name));
  return "deleted";
}

/** Names of uploaded images nothing references — for the cleanup report. */
export async function unusedUploads(): Promise<string[]> {
  return (await listMedia()).filter(f => f.usedBy === 0 && UPLOADED_IMAGE.test(f.name)).map(f => f.name);
}
