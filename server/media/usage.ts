import fs from "node:fs/promises";
import path from "node:path";
import { dataDir, projectRoot } from "../products/paths";

/** A catalogue product that shows an image. */
export interface ProductRef {
  name: string;
  category: string;
}

/**
 * Where the website itself uses each image, read from the files the site is
 * built from: the catalogue data (products, card pictures, Photos page, home
 * featured strip) and every image file name written in the page code,
 * stylesheets and the pre-rendered pages.
 */
export interface SiteUsage {
  /** Exact file name → website sections that show it. */
  sections: Map<string, Set<string>>;
  /** Exact file name → products that show it. */
  products: Map<string, Map<string, ProductRef>>;
}

const IMAGE_PATH =
  /([A-Za-z0-9_.\-]+\.(?:webp|png|jpe?g|gif|avif|svg))/g;
const SOURCE_FILE = /\.(tsx?|jsx?|mjs|css|json|html)$/;

const PAGE_LABELS: Record<string, string> = {
  Home: "Home",
  About: "About",
  Products: "Products",
  ProductDetail: "Product pages",
  Contact: "Contact",
  Careers: "Careers",
  Photos: "Photos",
  Reviews: "Reviews",
  Legal: "Legal",
  SiteMap: "Site map",
  RequestStatus: "Request status",
  Quote: "Quotation",
  NotFound: "Page not found",
};

/** The website section a source file belongs to (path relative to the project root, forward slashes). */
export function sectionFor(file: string): string {
  const page = /^client\/src\/pages\/([^/.]+)/.exec(file);
  if (page) return PAGE_LABELS[page[1]] ?? page[1];
  if (
    /^client\/src\/data\/(hero-slides|home-images|home-content|home-featured)\.json$/.test(
      file
    )
  )
    return "Home";
  if (file === "shared/homeContent.ts") return "Home";
  if (file === "client/src/data/photos.json") return "Photos";
  if (file.startsWith("client/src/components/layout/"))
    return "Header & footer";
  if (file.startsWith("client/src/admin/")) return "Admin panel";
  // The pre-rendered HTML only adds About-page pictures (and the share-image fallback).
  if (file === "scripts/prerender.mjs") return "About";
  return "Site-wide";
}

async function walk(dir: string): Promise<string[]> {
  const entries = await fs
    .readdir(dir, { withFileTypes: true })
    .catch(() => []);
  const out: string[] = [];
  for (const e of entries) {
    const full = path.join(dir, e.name);
    if (e.isDirectory()) out.push(...(await walk(full)));
    else if (SOURCE_FILE.test(e.name)) out.push(full);
  }
  return out;
}

async function readJson<T>(file: string, fallback: T): Promise<T> {
  try {
    return JSON.parse(await fs.readFile(file, "utf8")) as T;
  } catch {
    return fallback;
  }
}

type CatalogueRow = {
  name: string;
  category?: string;
  images?: string[];
  mainImage?: string;
};

/**
 * Builds the usage index. `resolve` turns a reference as written (with or
 * without folder or extension) into the image file it shows, or null.
 */
export async function siteUsage(
  resolve: (ref: string) => string | null
): Promise<SiteUsage> {
  const root = projectRoot();
  const sections = new Map<string, Set<string>>();
  const products = new Map<string, Map<string, ProductRef>>();
  const addSection = (ref: string, section: string) => {
    const file = resolve(ref);
    if (!file) return;
    (sections.get(file) ?? sections.set(file, new Set()).get(file)!).add(
      section
    );
  };
  const addProduct = (
    ref: string | null | undefined,
    p: ProductRef | undefined
  ) => {
    const file = ref ? resolve(ref) : null;
    if (!file || !p) return;
    const m = products.get(file) ?? products.set(file, new Map()).get(file)!;
    m.set(p.name, p);
  };

  // Catalogue data: which product each picture belongs to.
  const data = dataDir();
  const catalogue = await readJson<CatalogueRow[]>(
    path.join(data, "products.json"),
    []
  );
  const refs = catalogue.map(row => ({
    name: row.name,
    category: row.category ?? "",
  }));
  catalogue.forEach((row, i) => {
    row.images?.forEach(im => addProduct(im, refs[i]));
    addProduct(row.mainImage, refs[i]);
  });
  // card-images.json only picks one of a product's own images, so it adds nothing here.
  // photos.json rows are [position in products.json, image, price], as the Photos page reads them.
  const photos = await readJson<[number, string, string][]>(
    path.join(data, "photos.json"),
    []
  );
  for (const row of photos) {
    if (!Array.isArray(row)) continue;
    addProduct(row[1], refs[row[0]]);
    addSection(row[1], "Photos");
  }
  const featured = await readJson<string[]>(
    path.join(data, "home-featured.json"),
    []
  );
  for (const im of featured) addSection(im, "Home");

  // Page code, styles and pre-rendered pages: every image name written in them.
  const files = [
    ...(await walk(path.join(root, "client", "src"))),
    path.join(root, "client", "index.html"),
    path.join(root, "shared", "homeContent.ts"),
    path.join(root, "scripts", "prerender.mjs"),
  ];
  for (const file of files) {
    const rel = path.relative(root, file).split(path.sep).join("/");
    // The catalogue lists were handled above; their product photos are not page sections.
    if (/^client\/src\/data\/(products|card-images)\.json$/.test(rel)) continue;
    const text = await fs.readFile(file, "utf8").catch(() => "");
    const section = sectionFor(rel);
    for (const m of text.matchAll(IMAGE_PATH)) addSection(m[1], section);
  }
  return { sections, products };
}
