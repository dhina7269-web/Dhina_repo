import fs from "node:fs";
import path from "node:path";
import { asc, eq, inArray, sql } from "drizzle-orm";
import {
  categories,
  galleryPhotos,
  heroSlides,
  homeFeatured,
  homeImageSlots,
  jobs,
  products,
  reviews,
  siteSettings,
  type HeroSlideJson,
  type HomeImageSlotJson,
  type JobJson,
  type SiteSettingsJson,
} from "../../drizzle/schema";
import {
  cleanLayout,
  DEVICES,
  type Device,
  type HomeContent,
  type HomeLayout,
  type HomeSlide,
  type StoredHome,
  type StoredSlide,
} from "../../shared/homeContent";
import { customerOptions, hiddenParts, type CustomerOptions } from "../../shared/customerOptions";
import { requireDb } from "../db";
import { dataDir } from "../products/paths";
import { logActivities, logActivity } from "../activity/store";

/**
 * Site content (settings, jobs, reviews, hero slides, home page, gallery).
 *
 * Each content type follows the same rule: once the admin has saved rows in
 * the database they are the source of truth and publish exports them to the
 * matching client/src/data/*.json file; until then the export falls back to
 * the file as committed, so nothing changes until someone edits it.
 */

function readJson<T>(file: string, fallback: T): T {
  try {
    return JSON.parse(fs.readFileSync(file, "utf8")) as T;
  } catch {
    return fallback;
  }
}

const file = (name: string) => path.join(dataDir(), name);
/** "/images/x.webp" or "x.webp" → "x.webp"; "" stays "". */
const imgName = (p: string | null | undefined) => (p || "").replace(/^\/images\//, "");
/** "x.jpg"/"x" → "x" (photos.json and home-featured.json use bare names). */
const baseName = (p: string | null | undefined) => imgName(p).replace(/\.[^.]+$/, "");

// ---------- settings ----------

export const SETTINGS_FILE = "settings.json";
export const DEFAULT_SETTINGS: SiteSettingsJson = {
  phone: "08047643705",
  phoneIntl: "+918047643705",
  whatsapp: "",
  email: "",
  address: [
    "2nd, 3/5, 3rd Cross Street,",
    "Vigneshwara Nagar, Ullagaram,",
    "Madipakkam, Chennai – 600091",
    "Tamil Nadu, India",
  ],
  alertTo: "",
};

export async function getSettings(): Promise<SiteSettingsJson> {
  const db = await requireDb();
  const rows = await db.select().from(siteSettings).limit(1);
  const fileValues = readJson<Partial<SiteSettingsJson>>(file(SETTINGS_FILE), {});
  const base = { ...DEFAULT_SETTINGS, ...fileValues };
  const r = rows[0];
  if (!r) return base;
  const hide = hiddenParts(customerOptions(r.customerOptions));
  return {
    phone: r.phone ?? base.phone,
    phoneIntl: r.phoneIntl ?? base.phoneIntl,
    whatsapp: r.whatsapp ?? base.whatsapp,
    email: r.email ?? base.email,
    address: r.address ?? base.address,
    alertTo: r.alertTo ?? base.alertTo,
    // Only present when set, so older published copies still compare equal.
    ...((r.announcement ?? base.announcement) ? { announcement: (r.announcement ?? base.announcement)! } : {}),
    ...(hide.length ? { hide } : {}),
  };
}

/** What customers are sent and may use after a request. */
export async function getCustomerOptions(): Promise<CustomerOptions> {
  const db = await requireDb();
  const [row] = await db.select({ saved: siteSettings.customerOptions }).from(siteSettings).limit(1);
  return customerOptions(row?.saved);
}

export async function saveCustomerOptions(options: CustomerOptions, userId: number) {
  const db = await requireDb();
  await db
    .insert(siteSettings)
    .values({ id: 1, customerOptions: options })
    .onConflictDoUpdate({ target: siteSettings.id, set: { customerOptions: options, updatedAt: new Date() } });
  await logActivity({ action: "updated", entityType: "content", entityId: 0, userId, changes: { content: "customer options" } });
}

export async function saveSettings(input: SiteSettingsJson, userId: number) {
  const db = await requireDb();
  if ((input.announcement ?? "") !== ((await getSettings()).announcement ?? "")) await keepMobileCopy("announcement");
  await db
    .insert(siteSettings)
    .values({ id: 1, ...input, announcement: input.announcement ?? "" })
    .onConflictDoUpdate({ target: siteSettings.id, set: { ...input, announcement: input.announcement ?? "", updatedAt: new Date() } });
  await logActivity({ action: "updated", entityType: "publish", entityId: 0, userId, changes: { content: "site settings" } });
  return getSettings();
}

/**
 * The copy of the settings that goes into the public website bundle. The alert
 * recipient is internal (it would expose the inbox to anyone reading the site's
 * files), so it is always left out — including when an older snapshot that
 * still has it is restored.
 */
export function publicSettings(s: SiteSettingsJson): SiteSettingsJson {
  const { alertTo: _internal, ...rest } = s;
  return rest;
}

/** The alert recipient for enquiry emails: DB setting wins over SMTP env. */
export async function alertRecipient(): Promise<string> {
  try {
    const s = await getSettings();
    return s.alertTo || process.env.ALERT_TO || "";
  } catch {
    return process.env.ALERT_TO || "";
  }
}

// ---------- home page, desktop and mobile ----------

/** What was changed on the home page, each version apart. */
export async function getStoredHome(): Promise<StoredHome> {
  const db = await requireDb();
  const [row] = await db.select({ homeContent: siteSettings.homeContent }).from(siteSettings).limit(1);
  return row?.homeContent ?? {};
}

/** Change part of it. The row is locked meanwhile, so two people saving different versions both keep their work. */
export async function updateStoredHome<T>(change: (home: StoredHome) => T): Promise<T> {
  const db = await requireDb();
  return db.transaction(async tx => {
    await tx.insert(siteSettings).values({ id: 1 }).onConflictDoNothing();
    const [row] = await tx.select({ homeContent: siteSettings.homeContent }).from(siteSettings).where(eq(siteSettings.id, 1)).for("update");
    const home = structuredClone(row?.homeContent ?? {}) as StoredHome;
    const result = change(home);
    await tx.update(siteSettings).set({ homeContent: home, updatedAt: new Date() }).where(eq(siteSettings.id, 1));
    return result;
  });
}

/** Save the texts, pictures and layout of one version; the other is not touched. */
export async function saveHomeVersion(device: Device, texts: Record<string, string>, layout: HomeLayout, userId: number) {
  const saved = await updateStoredHome(home => {
    home[device] = { ...home[device], texts, layout };
    return home;
  });
  await logActivity({ action: "updated", entityType: "content", entityId: 0, userId, changes: { content: `home page, ${device} version` } });
  return saved;
}

/**
 * The mobile banner, featured products and announcement start as the desktop
 * ones. Before the desktop ones change, mobile gets its own copy of how they
 * were, so the change stays on desktop.
 */
export async function keepMobileCopy(part: "slides" | "featured" | "announcement") {
  if ((await getStoredHome()).mobile?.[part] !== undefined) return;
  const copy = {
    slides: part === "slides" ? await listMobileSlides() : undefined,
    featured: part === "featured" ? (await listHomeFeatured()).map(r => r.productId) : undefined,
    announcement: part === "announcement" ? ((await getSettings()).announcement ?? "") : undefined,
  }[part];
  await updateStoredHome(home => {
    home.mobile = { ...home.mobile, [part]: home.mobile?.[part] ?? copy };
  });
}

/** The mobile banner slides: its own, or the desktop ones until either is changed. */
export async function listMobileSlides(): Promise<StoredSlide[]> {
  return (await getStoredHome()).mobile?.slides ?? listDesktopSlides();
}

export async function listDesktopSlides(): Promise<StoredSlide[]> {
  return (await listHeroSlides()).map(s => ({
    id: s.id,
    image: s.image,
    tone: s.tone,
    position: s.position ?? "",
    title: s.title,
    em: s.em,
    subtitle: s.subtitle,
    active: s.active,
  }));
}

/** Change the mobile slides, starting from the desktop ones the first time. */
export async function changeMobileSlides<T>(change: (slides: StoredSlide[]) => { slides: StoredSlide[]; result: T }): Promise<T> {
  const start = await listMobileSlides();
  return updateStoredHome(home => {
    const { slides, result } = change(home.mobile?.slides ?? start);
    home.mobile = { ...home.mobile, slides };
    return result;
  });
}

/** home-content.json: only what differs from the original page, or from desktop for the lists. */
export async function exportHomeContent(): Promise<HomeContent> {
  const home = await getStoredHome();
  const out: HomeContent = {};
  for (const device of DEVICES) {
    const texts = home[device]?.texts ?? {};
    const layout = cleanLayout(home[device]?.layout ?? {});
    const version = {
      ...(Object.keys(texts).length ? { texts } : {}),
      ...(Object.keys(layout).length ? { layout } : {}),
    };
    if (Object.keys(version).length) out[device] = version;
  }
  const { slides, featured, announcement } = home.mobile ?? {};
  const same = (a: unknown, b: unknown) => JSON.stringify(a) === JSON.stringify(b);
  if (slides) {
    const shown = slides.filter(s => s.active).map(slideJson);
    if (!same(shown, await exportHeroSlides())) out.mobile = { ...out.mobile, slides: shown };
  }
  if (featured) {
    const byId = new Map((await listProductOptions()).map(p => [p.id, p]));
    const names = featuredNames(featured.map(id => byId.get(id)));
    if (!same(names, await exportHomeFeatured())) out.mobile = { ...out.mobile, featured: names };
  }
  if (announcement !== undefined && announcement !== ((await getSettings()).announcement ?? "")) {
    out.mobile = { ...out.mobile, announcement };
  }
  return out;
}

// ---------- jobs ----------

/**
 * The tables start empty while the site still runs on the committed JSON
 * files. On first read we copy the file into rows so the admin sees (and can
 * edit) what is actually live; from then on the database is the source.
 */
async function seedOnce(table: object, count: number, rows: Record<string, unknown>[]) {
  if (count > 0 || !rows.length) return;
  const db = await requireDb();
  // eslint-disable-next-line @typescript-eslint/no-explicit-any
  await (db as any).insert(table).values(rows);
}

export async function listJobs() {
  const db = await requireDb();
  const [{ n }] = await db.select({ n: sql<number>`count(*)` }).from(jobs);
  await seedOnce(
    jobs,
    Number(n),
    readJson<JobJson[]>(file("jobs.json"), []).map((j, i) => ({
      title: j.title,
      location: j.location || null,
      points: j.points || [],
      requirements: j.requirements || [],
      onHold: Boolean(j.onHold),
      active: true,
      position: i,
    }))
  );
  return db.select().from(jobs).orderBy(asc(jobs.position), asc(jobs.id));
}

export async function exportJobs(): Promise<JobJson[]> {
  const rows = await listJobs();
  if (!rows.length) return readJson<JobJson[]>(file("jobs.json"), []);
  return rows
    .filter(j => j.active)
    .map(j => ({
      title: j.title,
      location: j.location || "",
      points: j.points || [],
      ...(j.requirements?.length ? { requirements: j.requirements } : {}),
      ...(j.onHold ? { onHold: true } : {}),
    }));
}

// ---------- reviews ----------

export async function listReviews() {
  const db = await requireDb();
  const [{ n }] = await db.select({ n: sql<number>`count(*)` }).from(reviews);
  await seedOnce(
    reviews,
    Number(n),
    readJson<string[][]>(file("reviews.json"), []).map((r, i) => ({
      name: String(r[0] || ""),
      place: r[1] || null,
      reviewDate: r[2] || null,
      rating: Math.min(5, Math.max(1, Number(r[3]) || 5)),
      product: r[4] || null,
      comment: r[5] || null,
      reply: r[6] || null,
      visible: true,
      position: i,
    }))
  );
  return db.select().from(reviews).orderBy(asc(reviews.position), asc(reviews.id));
}

/** reviews.json rows are tuples: [name, place, date, stars, product, comment, reply]. */
export async function exportReviews(): Promise<string[][]> {
  const rows = await listReviews();
  if (!rows.length) return readJson<string[][]>(file("reviews.json"), []);
  return rows
    .filter(r => r.visible)
    .map(r => [r.name, r.place || "", r.reviewDate || "", String(r.rating), r.product || "", r.comment || "", r.reply || ""]);
}

// ---------- hero slides ----------

export async function listHeroSlides() {
  const db = await requireDb();
  const [{ n }] = await db.select({ n: sql<number>`count(*)` }).from(heroSlides);
  await seedOnce(
    heroSlides,
    Number(n),
    readJson<HeroSlideJson[]>(file("hero-slides.json"), []).map((s, i) => ({
      image: s.image ? imgName(s.image) : null,
      tone: s.tone === "light" ? "light" : "dark",
      position: s.position || null,
      title: s.title || "",
      em: s.em || "",
      subtitle: s.subtitle || "",
      active: true,
      sortOrder: i,
    }))
  );
  return db.select().from(heroSlides).orderBy(asc(heroSlides.sortOrder), asc(heroSlides.id));
}

/** A slide as the site reads it. */
const slideJson = (s: Omit<HomeSlide, "position"> & { position?: string | null }): HeroSlideJson => ({
  image: s.image ? (s.image.startsWith("/") ? s.image : `/images/${imgName(s.image)}`) : null,
  tone: s.tone === "light" ? "light" : "dark",
  ...(s.position ? { position: s.position } : {}),
  title: s.title,
  em: s.em,
  subtitle: s.subtitle,
});

export async function exportHeroSlides(): Promise<HeroSlideJson[]> {
  const rows = await listHeroSlides();
  if (!rows.length) return readJson<HeroSlideJson[]>(file("hero-slides.json"), []);
  return rows
    .filter(s => s.active)
    .map(slideJson);
}

// ---------- home page ----------

/** Product picks for admin dropdowns: id, name, price display, image names. */
export async function listProductOptions() {
  const db = await requireDb();
  return db
    .select({
      id: products.id,
      name: products.name,
      category: categories.name,
      price: products.price,
      unit: products.unit,
      images: products.images,
      mainImage: products.mainImage,
      hidden: products.hidden,
    })
    .from(products)
    .innerJoin(categories, eq(categories.id, products.categoryId))
    .orderBy(asc(products.name));
}

export async function listHomeFeatured() {
  const db = await requireDb();
  const [{ n }] = await db.select({ n: sql<number>`count(*)` }).from(homeFeatured);
  if (Number(n) === 0) {
    // Seed from home-featured.json: each entry is a bare image name; find the
    // product that owns it (same match the site uses).
    const names = readJson<string[]>(file("home-featured.json"), []);
    const all = await db.select({ id: products.id, images: products.images }).from(products);
    const rows = names
      .map((name, i) => {
        const p = all.find(p => (p.images || []).some(img => baseName(img) === name));
        return p ? { productId: p.id, position: i } : null;
      })
      .filter((r): r is { productId: number; position: number } => Boolean(r));
    await seedOnce(homeFeatured, 0, rows);
  }
  const rows = await db.select().from(homeFeatured).orderBy(asc(homeFeatured.position), asc(homeFeatured.id));
  const opts = await listProductOptions();
  const byId = new Map(opts.map(p => [p.id, p]));
  return rows.map(r => ({ ...r, product: byId.get(r.productId) ?? null }));
}

const featuredNames = (list: ({ mainImage: string | null; images: string[] | null } | null | undefined)[]) =>
  list
    .map(p => {
      const img = p?.mainImage || p?.images?.[0];
      return img ? baseName(img) : null;
    })
    .filter((n): n is string => Boolean(n));

/** home-featured.json holds bare image names (no extension, no /images/). */
export async function exportHomeFeatured(): Promise<string[]> {
  const rows = await listHomeFeatured();
  if (!rows.length) return readJson<string[]>(file("home-featured.json"), []);
  return featuredNames(rows.map(r => r.product));
}

export async function listHomeImageSlots() {
  const db = await requireDb();
  const [{ n }] = await db.select({ n: sql<number>`count(*)` }).from(homeImageSlots);
  const fileSlots = readJson<Record<string, HomeImageSlotJson>>(file("home-images.json"), {});
  if (Number(n) === 0 && Object.keys(fileSlots).length) {
    await seedOnce(
      homeImageSlots,
      0,
      Object.entries(fileSlots).map(([key, slot]) => ({
        key,
        image: slot.src ? imgName(String(slot.src)) : null,
      }))
    );
  }
  const rows = await db.select().from(homeImageSlots);
  const byKey = new Map(rows.map(r => [r.key, r.image]));
  return Object.entries(fileSlots).map(([key, slot]) => ({
    key,
    slot,
    image: byKey.has(key) ? byKey.get(key) || null : (slot.src ? imgName(String(slot.src)) : null),
  }));
}

/** home-images.json keeps its layout metadata; only each slot's src is content. */
export async function exportHomeImages(): Promise<Record<string, HomeImageSlotJson>> {
  const slots = await listHomeImageSlots();
  const out: Record<string, HomeImageSlotJson> = {};
  for (const { key, slot, image } of slots) {
    out[key] = { ...slot, src: image ? `/images/${imgName(image)}` : "" };
  }
  return out;
}

// ---------- gallery (photos.json) ----------

export async function listGalleryPhotos() {
  const db = await requireDb();
  const [{ n }] = await db.select({ n: sql<number>`count(*)` }).from(galleryPhotos);
  if (Number(n) === 0) {
    // Seed from photos.json: [productIndex, imageName, priceText]; the index
    // points into products.json, whose records carry the stable product id.
    const entries = readJson<{ id?: number }[]>(file("products.json"), []);
    const photoRows = readJson<[number, string, string][]>(file("photos.json"), []);
    const all = await db.select({ id: products.id, images: products.images }).from(products);
    const byId = new Map(all.map(p => [p.id, p.images || []]));
    const rows = photoRows
      .map(([index, img, priceText], i) => {
        const productId = entries[index]?.id;
        if (!productId) return null;
        const images = byId.get(productId) || [];
        const match = images.find(im => baseName(im) === baseName(img)) || img;
        return { productId, image: match, priceText: priceText || null, position: i };
      })
      .filter((r): r is { productId: number; image: string; priceText: string | null; position: number } => Boolean(r));
    await seedOnce(galleryPhotos, 0, rows);
  }
  const rows = await db.select().from(galleryPhotos).orderBy(asc(galleryPhotos.position), asc(galleryPhotos.id));
  const opts = await listProductOptions();
  const byId = new Map(opts.map(p => [p.id, p]));
  return rows.map(r => ({ ...r, product: byId.get(r.productId) ?? null }));
}

/** photos.json rows are [productIndex, imageName, priceText]; index is into products.json.
 *  Returns null while the gallery table is empty so publish can carry the file over. */
export async function exportGalleryPhotos(entries: { id?: number }[]): Promise<[number, string, string][] | null> {
  const rows = await listGalleryPhotos();
  if (!rows.length) return null; // caller falls back to carrying the file over
  const indexById = new Map(entries.map((e, i) => [e.id, i]));
  return rows
    .filter(r => r.visible && indexById.has(r.productId))
    .map(r => [indexById.get(r.productId)!, baseName(r.image), r.priceText || ""]);
}

// ---------- shared row helpers ----------

async function removeRows<T extends { id: number }>(
  table: typeof jobs | typeof reviews | typeof heroSlides | typeof galleryPhotos,
  ids: number[],
  userId: number,
  label: string
) {
  const db = await requireDb();
  const gone = await db.delete(table).where(inArray(table.id, ids)).returning();
  await logActivities(gone.map(r => ({ action: "deleted" as const, entityType: "publish" as const, entityId: r.id, userId, changes: { content: label } })));
  return { count: gone.length };
}

/** Rewrite position/sortOrder = index for the given ids, in the given order. */
async function reorderPositions(
  table: typeof jobs | typeof reviews | typeof galleryPhotos | typeof heroSlides,
  col: "position" | "sortOrder",
  ids: number[]
) {
  const db = await requireDb();
  await Promise.all(
    ids.map((id, i) =>
      db.update(table).set((col === "sortOrder" ? { sortOrder: i } : { position: i }) as never).where(eq(table.id, id))
    )
  );
}

export const contentStore = {
  removeRows,
  reorder: (kind: "jobs" | "reviews" | "hero" | "gallery", ids: number[]) =>
    reorderPositions(kind === "hero" ? heroSlides : kind === "jobs" ? jobs : kind === "reviews" ? reviews : galleryPhotos, kind === "hero" ? "sortOrder" : "position", ids),
};
