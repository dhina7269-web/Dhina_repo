import express, { type Express, type Request, type Response } from "express";
import fs from "node:fs";
import path from "node:path";
import { promisify } from "node:util";
import { brotliCompress, constants, gzip } from "node:zlib";

/**
 * Serves the built website:
 *  - every page at one address (no slash at the end, lower case); other
 *    spellings and the old site's pages get a permanent redirect;
 *  - a real 404 for addresses that do not exist;
 *  - text files compressed, and cached for as long as is safe.
 */

const TEXT = new Set([".html", ".js", ".css", ".json", ".svg", ".xml", ".txt", ".map"]);
const CACHE_BYTES = 48 * 1024 * 1024;
const DAY = 86_400;

/** Pages that exist only in the app: the admin panel, and private request and quote links. */
const APP_PAGE = /^\/(admin|request|quote)(\/|$)/i;

export function cacheControl(urlPath: string): string {
  // Built file names change with their content.
  if (urlPath.startsWith("/assets/")) return "public, max-age=31536000, immutable";
  if (urlPath.startsWith("/fonts/")) return `public, max-age=${30 * DAY}`;
  if (/^\/(images|videos)\//.test(urlPath)) return `public, max-age=${DAY}`;
  // Pages and published data: always ask whether there is a newer one.
  return "no-cache";
}

const brotli = promisify(brotliCompress);
const gz = promisify(gzip);
const compress = (body: Buffer, encoding: string) =>
  encoding === "br" ? brotli(body, { params: { [constants.BROTLI_PARAM_QUALITY]: 5 } }) : gz(body);

export function serveSite(app: Express, dist: string) {
  const compressed = new Map<string, { version: string; body: Buffer }>();
  let bytes = 0;
  const remember = (key: string, version: string, body: Buffer) => {
    bytes += body.length - (compressed.get(key)?.body.length ?? 0);
    compressed.delete(key);
    compressed.set(key, { version, body });
    for (const [old, entry] of compressed) {
      if (bytes <= CACHE_BYTES) break;
      compressed.delete(old);
      bytes -= entry.body.length;
    }
  };

  /** The file for an address, or null. Never outside `dist`, never a hidden file. */
  const fileAt = (urlPath: string) => {
    let name: string;
    try {
      name = decodeURIComponent(urlPath);
    } catch {
      return null;
    }
    if (/[\\\0]/.test(name) || name.split("/").some(part => part.startsWith("."))) return null;
    const file = path.join(dist, name);
    return fs.statSync(file, { throwIfNoEntry: false })?.isFile() ? file : null;
  };

  async function send(req: Request, res: Response, file: string, status = 200) {
    const { mtimeMs, size } = await fs.promises.stat(file);
    const encoding = size > 1024 ? req.acceptsEncodings("br", "gzip") : false;
    let body: Buffer;
    if (encoding === "br" || encoding === "gzip") {
      const key = `${encoding}:${file}`;
      const version = `${mtimeMs}:${size}`;
      const known = compressed.get(key);
      if (known?.version === version) body = known.body;
      else {
        body = await compress(await fs.promises.readFile(file), encoding);
        remember(key, version, body);
      }
      res.setHeader("Content-Encoding", encoding);
    } else {
      body = await fs.promises.readFile(file);
    }
    res.vary("Accept-Encoding");
    // Adds the ETag, and answers 304 when the visitor already has this version.
    res.status(status).type(path.extname(file)).send(body);
  }

  // Written by scripts/prerender.mjs, again at every publish.
  const redirectsFile = path.join(dist, "_redirects");
  let redirects = { mtimeMs: -1, map: new Map<string, string>() };
  const redirectFor = (urlPath: string) => {
    const mtimeMs = fs.statSync(redirectsFile, { throwIfNoEntry: false })?.mtimeMs;
    if (mtimeMs === undefined) return undefined;
    if (mtimeMs !== redirects.mtimeMs) {
      const lines = fs.readFileSync(redirectsFile, "utf8").split("\n").map(line => line.trim().split(/\s+/));
      redirects = { mtimeMs, map: new Map(lines.filter(l => l.length === 3).map(([from, to]) => [from, to])) };
    }
    return redirects.map.get(urlPath);
  };

  app.use(async (req, res, next) => {
    if (req.method !== "GET" && req.method !== "HEAD") return next();
    try {
      const address = req.path.replace(/\/index\.html$/i, "/").replace(/^\/+/, "/").replace(/\/+$/, "").toLowerCase() || "/";
      const mark = req.originalUrl.indexOf("?");
      const query = mark < 0 ? "" : req.originalUrl.slice(mark);

      const moved = redirectFor(address);
      if (moved) return res.redirect(301, moved + query);

      const page = fileAt(`${address}/index.html`);
      if (page) {
        if (req.path !== address) return res.redirect(301, address + query);
        res.setHeader("Cache-Control", cacheControl(address));
        return await send(req, res, page);
      }
      const file = TEXT.has(path.extname(req.path).toLowerCase()) && fileAt(req.path);
      if (file) {
        res.setHeader("Cache-Control", cacheControl(req.path));
        return await send(req, res, file);
      }
      next();
    } catch (err) {
      next(err);
    }
  });

  // Pictures, videos and fonts: already compressed; videos need byte ranges.
  app.use(
    express.static(dist, {
      index: false,
      redirect: false,
      dotfiles: "ignore",
      setHeaders: (res, file) => res.setHeader("Cache-Control", cacheControl(`/${path.relative(dist, file).replace(/\\/g, "/")}`)),
    })
  );

  app.use(async (req, res, next) => {
    try {
      res.setHeader("Cache-Control", "no-cache");
      if (APP_PAGE.test(req.path)) {
        res.setHeader("X-Robots-Tag", "noindex, nofollow");
        return await send(req, res, path.join(dist, "index.html"));
      }
      // The app still starts on this page, so staff previews of unpublished products work.
      await send(req, res, fileAt("/404.html") ?? path.join(dist, "index.html"), 404);
    } catch (err) {
      next(err);
    }
  });
}
