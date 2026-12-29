import { createHash } from "node:crypto";
import fs from "node:fs";
import fsp from "node:fs/promises";
import path from "node:path";
import { buildHomeCatalogue } from "../../client/src/lib/homeCatalogue";
import { siteOriginFrom } from "../../shared/siteOrigin";

/**
 * What the admin panel publishes, kept apart from the site's code.
 *
 * The built site loads its products, settings, reviews and so on from
 * /site-data/<name>.js (vite.config.ts leaves those imports out of the
 * bundle). A publish therefore only has to write these small files and the
 * pre-rendered pages again. Bundling the whole site for it took minutes on a
 * small server, and ran out of time there.
 */

/** The files in client/src/data that "Publish changes" writes. */
export const SITE_DATA_NAMES = [
  "products",
  "card-images",
  "photos",
  "legacy-redirects",
  "settings",
  "jobs",
  "reviews",
  "hero-slides",
  "home-featured",
  "home-images",
  "home-content",
] as const;
export const HOME_CATALOGUE = "home-catalogue";

/** Address of a data file in the built site. */
export const siteDataUrl = (name: string) => `/site-data/${name}.js`;

const read = (root: string, name: string) =>
  JSON.parse(fs.readFileSync(path.join(root, "client", "src", "data", `${name}.json`), "utf8"));

/** Browsers read a long JSON string faster than the same thing as code. */
const asModule = (value: unknown) =>
  `export default JSON.parse('${JSON.stringify(value).replace(/[\\']/g, "\\$&")}');\n`;

/** Write every data file of the site in `out` from client/src/data. */
export function writeSiteData(root: string, out: string) {
  const dir = path.join(out, "site-data");
  fs.mkdirSync(dir, { recursive: true });
  for (const name of SITE_DATA_NAMES) fs.writeFileSync(path.join(dir, `${name}.js`), asModule(read(root, name)));
  const home = buildHomeCatalogue(read(root, "products"), read(root, "home-featured"), read(root, "home-content").mobile?.featured);
  fs.writeFileSync(path.join(dir, `${HOME_CATALOGUE}.js`), asModule(home));
}

const buildInfo = (out: string) => path.join(out, ".build-info");

function* sourceFiles(root: string, rel: string): Generator<string> {
  const full = path.join(root, rel);
  if (!fs.existsSync(full)) return;
  if (fs.statSync(full).isFile()) {
    yield rel;
    return;
  }
  for (const name of fs.readdirSync(full).sort()) yield* sourceFiles(root, `${rel}/${name}`);
}

/** Fingerprint of the code a build was made from: everything but the published data. */
export function sourceStamp(root: string, siteUrl: string | undefined) {
  const published = new Set<string>(SITE_DATA_NAMES.map(n => `client/src/data/${n}.json`));
  const hash = createHash("sha256").update(siteOriginFrom(siteUrl));
  for (const top of ["client/index.html", "client/src", "shared", "server/products/siteData.ts", "scripts/prerender.mjs", "vite.config.ts", "package.json", "pnpm-lock.yaml", "patches"]) {
    for (const file of sourceFiles(root, top)) {
      if (published.has(file)) continue;
      hash.update(`\0${file}\0`).update(fs.readFileSync(path.join(root, file)));
    }
  }
  return hash.digest("hex");
}

/** After a full build: remember its code and its empty page, for later publishes. */
export function saveBuildInfo(root: string, out: string, siteUrl: string | undefined) {
  fs.mkdirSync(buildInfo(out), { recursive: true });
  fs.copyFileSync(path.join(out, "index.html"), path.join(buildInfo(out), "page.html"));
  fs.writeFileSync(path.join(buildInfo(out), "source"), sourceStamp(root, siteUrl));
}

/**
 * Start a publish that keeps the live site's code: puts the empty page and the
 * current data in `next`, ready for the pages to be pre-rendered there. False
 * (nothing written) when the live site was not built from the code that is
 * here now; it then needs a full build.
 */
export function prepareUpdate(root: string, live: string, next: string, siteUrl: string | undefined): boolean {
  const page = path.join(buildInfo(live), "page.html");
  const stamp = path.join(buildInfo(live), "source");
  if (!fs.existsSync(page) || !fs.existsSync(stamp)) return false;
  if (fs.readFileSync(stamp, "utf8") !== sourceStamp(root, siteUrl)) return false;
  fs.mkdirSync(next, { recursive: true });
  fs.copyFileSync(page, path.join(next, "index.html"));
  writeSiteData(root, next);
  return true;
}

/** On Windows a file being sent to a visitor is briefly locked. */
async function retry(work: () => Promise<unknown>) {
  for (let attempt = 0; ; attempt++) {
    try {
      await work();
      return;
    } catch (err) {
      if (attempt >= 9) throw err;
      await new Promise(r => setTimeout(r, 200));
    }
  }
}

async function filesUnder(dir: string): Promise<string[]> {
  if (!fs.existsSync(dir)) return [];
  const entries = await fsp.readdir(dir, { recursive: true, withFileTypes: true });
  return entries.filter(e => e.isFile()).map(e => path.relative(dir, path.join(e.parentPath, e.name)));
}

/**
 * Put a prepared and pre-rendered `next` live: pictures first, then the data,
 * then the pages that use them, and last the removal of what is gone. Works
 * file by file without blocking the server, which keeps answering meanwhile.
 */
export async function applyUpdate(root: string, next: string, live: string) {
  // A rename replaces a file in one go, so no visitor ever gets half of one.
  const move = async (from: string, to: string) => {
    await fsp.mkdir(path.dirname(to), { recursive: true });
    await retry(() => fsp.rename(from, to));
  };

  const publicDir = path.join(root, "client", "public");
  const pictures = await filesUnder(path.join(publicDir, "images"));
  for (const name of pictures) {
    const from = path.join(publicDir, "images", name);
    const to = path.join(live, "images", name);
    const [a, b] = await Promise.all([fsp.stat(from), fsp.stat(to).catch(() => null)]);
    if (!b || b.size !== a.size || b.mtimeMs < a.mtimeMs) {
      // Staged beside the rest first: the original has to stay.
      const copy = path.join(next, "picture.part");
      await fsp.copyFile(from, copy);
      await move(copy, to);
    }
  }

  const files = await filesUnder(next);
  const isPage = (f: string) => f.endsWith(".html");
  for (const f of [...files.filter(f => !isPage(f)), ...files.filter(isPage)]) {
    await move(path.join(next, f), path.join(live, f));
  }

  const pages = new Set(files.filter(isPage));
  for (const f of await filesUnder(live)) {
    if (isPage(f) && !pages.has(f) && !f.startsWith(".build-info")) await retry(() => fsp.rm(path.join(live, f), { force: true }));
  }
  const kept = new Set(pictures);
  for (const f of await filesUnder(path.join(live, "images"))) {
    if (!kept.has(f)) await retry(() => fsp.rm(path.join(live, "images", f), { force: true }));
  }
}
