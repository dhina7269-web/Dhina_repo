import { readdir, stat, unlink } from "node:fs/promises";
import path from "node:path";
import { eq } from "drizzle-orm";
import {
  categories,
  galleryPhotos,
  heroSlides,
  homeImageSlots,
  products,
} from "../../drizzle/schema";
import { requireDb } from "../db";
import { publicImagesDir, UPLOADED_IMAGE } from "../products/paths";
import { imageKey, imagesInSnapshots } from "../products/publish";
import { homePictures } from "../../shared/homeContent";
import { getStoredHome } from "../content/store";
import { siteUsage, type ProductRef } from "./usage";

export interface MediaFile {
  name: string;
  size: number;
  modified: string;
  /** Products + content rows in the admin panel referencing this image. */
  usedBy: number;
  /** Still on the live site or in a kept rollback copy, even if no row uses it now. */
  onSite: boolean;
  /** Products that show this image (catalogue data and admin rows). */
  products: ProductRef[];
  /** Website sections that show it: Home, About, Contact, Header & footer… */
  sections: string[];
  /** Nothing anywhere uses it: no product, page, admin row, live site or rollback copy. */
  unused: boolean;
}

/** Every image file on disk with a count of catalogue/content references. */
export async function listMedia(): Promise<MediaFile[]> {
  const dir = publicImagesDir();
  const names = (await readdir(dir)).filter(n =>
    /\.(webp|png|jpe?g|gif|avif|svg)$/i.test(n)
  );
  // A reference as written ("/images/x.jpg", "x") → the file on disk it shows.
  const exact = new Set(names);
  const byBase = new Map<string, string>();
  for (const n of names) {
    const base = n.replace(/\.[^.]+$/, "").toLowerCase();
    if (!byBase.has(base) || n.endsWith(".webp")) byBase.set(base, n);
  }
  const resolve = (ref: string): string | null => {
    const name = ref.trim().replace(/^.*\//, "");
    if (exact.has(name)) return name;
    const key = imageKey(name);
    if (exact.has(key)) return key;
    return byBase.get(name.replace(/\.[^.]+$/, "").toLowerCase()) ?? null;
  };
  const db = await requireDb();
  const [prods, slides, slots, gallery, published, site, homeContent] = await Promise.all([
    db
      .select({
        name: products.name,
        category: categories.name,
        images: products.images,
        mainImage: products.mainImage,
      })
      .from(products)
      .leftJoin(categories, eq(products.categoryId, categories.id)),
    db.select({ image: heroSlides.image }).from(heroSlides),
    db.select({ image: homeImageSlots.image }).from(homeImageSlots),
    db.select({ image: galleryPhotos.image }).from(galleryPhotos),
    imagesInSnapshots(),
    siteUsage(resolve),
    getStoredHome(),
  ]);
  const sectionOf = (file: string | null, section: string) => {
    if (!file) return;
    (
      site.sections.get(file) ?? site.sections.set(file, new Set()).get(file)!
    ).add(section);
  };
  const used = new Map<string, number>();
  const bump = (file: string | null | undefined) => {
    // Counted against the exact file it shows, so "x.png" is not credited for "x.webp".
    const target = file ? resolve(file) : null;
    if (!target) return;
    used.set(target, (used.get(target) ?? 0) + 1);
  };
  for (const p of prods) {
    const ref = { name: p.name, category: p.category ?? "" };
    for (const im of [...(p.images ?? []), p.mainImage]) {
      if (!im) continue;
      bump(im);
      const file = resolve(im);
      if (file)
        (
          site.products.get(file) ??
          site.products.set(file, new Map()).get(file)!
        ).set(ref.name, ref);
    }
  }
  for (const s of slides) {
    bump(s.image);
    if (s.image) sectionOf(resolve(s.image), "Home");
  }
  for (const s of slots) {
    bump(s.image);
    if (s.image) sectionOf(resolve(s.image), "Home");
  }
  for (const v of homePictures(homeContent)) {
    bump(v);
    sectionOf(resolve(v), "Home");
  }
  for (const g of gallery) {
    bump(g.image);
    if (g.image) sectionOf(resolve(g.image), "Photos");
  }
  const out: MediaFile[] = [];
  for (const name of names) {
    const st = await stat(path.join(dir, name)).catch(() => null);
    const key = imageKey(name);
    const usedBy = used.get(name) ?? 0;
    const onSite = published.has(key) && resolve(key) === name;
    const prodRefs = [...(site.products.get(name)?.values() ?? [])].sort(
      (a, b) => a.name.localeCompare(b.name)
    );
    const sections = [...(site.sections.get(name) ?? [])].sort();
    out.push({
      name,
      size: st?.size ?? 0,
      modified: st?.mtime.toISOString() ?? "",
      usedBy,
      onSite,
      products: prodRefs,
      sections,
      unused:
        usedBy === 0 &&
        !onSite &&
        prodRefs.length === 0 &&
        sections.length === 0,
    });
  }
  return out.sort((a, b) => b.modified.localeCompare(a.modified));
}

export type MediaDeletion = "deleted" | "in_use" | "on_site" | "not_found" | "protected";

/**
 * Delete images that nothing references: no product, content row or page,
 * and not the live site or a kept rollback copy. Pictures that came with the
 * website (not uploaded here) are for admins only.
 */
export async function deleteMedia(
  names: string[],
  isAdmin: boolean
): Promise<Map<string, MediaDeletion>> {
  // Only names from the folder's own list are ever deleted, never a path.
  const files = new Map((await listMedia()).map(f => [f.name, f]));
  const remove = async (name: string): Promise<MediaDeletion> => {
    if (!isAdmin && !UPLOADED_IMAGE.test(name)) return "protected";
    const f = files.get(name);
    if (!f) return "not_found";
    if (f.usedBy > 0 || f.products.length > 0 || f.sections.length > 0)
      return "in_use";
    if (f.onSite) return "on_site";
    try {
      await unlink(path.join(publicImagesDir(), name));
    } catch (err) {
      // Someone else deleted it a moment ago.
      if ((err as NodeJS.ErrnoException).code === "ENOENT") return "not_found";
      throw err;
    }
    // Its smaller copy for phones, when there is one.
    await unlink(path.join(publicImagesDir(), "phone", name)).catch(() => {});
    return "deleted";
  };
  const out = new Map<string, MediaDeletion>();
  for (const name of new Set(names)) out.set(name, await remove(name));
  return out;
}

/** Names of uploaded images nothing references — for the cleanup report. */
export async function unusedUploads(): Promise<string[]> {
  return (await listMedia())
    .filter(f => f.unused && UPLOADED_IMAGE.test(f.name))
    .map(f => f.name);
}
