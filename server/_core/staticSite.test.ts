import express from "express";
import fs from "node:fs";
import type { AddressInfo, Server } from "node:net";
import http from "node:http";
import os from "node:os";
import path from "node:path";
import { afterAll, beforeAll, describe, expect, it } from "vitest";
import { categorySeo, oldPageRedirects, productSeo, sharedNames } from "../../shared/seo.mjs";
import { serveSite } from "./staticSite";

let dir: string;
let server: Server;
const big = "x".repeat(5000);

/** Raw request: no redirects followed, nothing decompressed, path sent as written. */
const get = (url: string, headers: Record<string, string> = {}) =>
  new Promise<{ status: number; headers: http.IncomingHttpHeaders; body: string }>((resolve, reject) => {
    const { port } = server.address() as AddressInfo;
    http
      .get({ port, path: url, headers }, res => {
        const parts: Buffer[] = [];
        res.on("data", d => parts.push(d));
        res.on("end", () => resolve({ status: res.statusCode!, headers: res.headers, body: Buffer.concat(parts).toString("latin1") }));
      })
      .on("error", reject);
  });

beforeAll(async () => {
  dir = fs.mkdtempSync(path.join(os.tmpdir(), "oprl-static-"));
  const put = (file: string, text: string) => {
    fs.mkdirSync(path.dirname(path.join(dir, file)), { recursive: true });
    fs.writeFileSync(path.join(dir, file), text);
  };
  put("index.html", "home");
  put("404.html", "missing");
  put("about/index.html", "about");
  put("products/a/index.html", big);
  put("products/a-1/index.html", "stub");
  put("assets/main-abc.js", big);
  put("images/a.webp", "picture");
  put(".build-info/page.html", "secret");
  put("_redirects", "/products/a-1 /products/a 301!\n/biotech-kit.html /category/biotech-kit 301!\n");
  const app = express();
  serveSite(app, dir);
  await new Promise<void>(done => (server = app.listen(0, done)));
});
afterAll(async () => {
  await new Promise(done => server.close(done));
  fs.rmSync(dir, { recursive: true, force: true });
});

describe("serving the built site", () => {
  it("gives every page one address", async () => {
    expect((await get("/about")).status).toBe(200);
    for (const other of ["/about/", "/About", "/about/index.html", "//about"]) {
      const res = await get(other + "?x=1");
      expect([res.status, res.headers.location]).toEqual([301, "/about?x=1"]);
    }
    expect((await get("/")).body).toBe("home");
  });

  it("redirects old addresses, keeping the query", async () => {
    expect((await get("/biotech-kit.html?utm=1")).headers.location).toBe("/category/biotech-kit?utm=1");
    expect((await get("/products/a-1/")).headers.location).toBe("/products/a");
  });

  it("answers 404 for what does not exist, and never leaves the folder", async () => {
    for (const url of ["/nope", "/nope/", "//evil.com/", "/%5Cevil.com/", "/products/nope", "/assets/gone.js", "/%", "/..%2f..%2fpackage.json", "/.build-info/page.html"]) {
      const res = await get(url);
      expect([url, res.status]).toEqual([url, 404]);
      expect(res.headers.location).toBeUndefined();
      expect(res.body).toBe("missing");
    }
  });

  it("still opens the admin panel and private quote links, unindexed", async () => {
    for (const url of ["/admin", "/admin/products/4", "/request/12-abc", "/quote/12-abc"]) {
      const res = await get(url);
      expect([res.status, res.headers["x-robots-tag"]]).toEqual([200, "noindex, nofollow"]);
    }
  });

  it("compresses text when the browser can read it, and answers 304", async () => {
    for (const encoding of ["br", "gzip"]) {
      const res = await get("/products/a", { "accept-encoding": encoding });
      expect(res.headers["content-encoding"]).toBe(encoding);
      expect(res.headers.vary).toMatch(/Accept-Encoding/);
      expect(res.body.length).toBeLessThan(500);
      const again = await get("/products/a", { "accept-encoding": encoding, "if-none-match": res.headers.etag! });
      expect(again.status).toBe(304);
    }
    expect((await get("/products/a")).body).toBe(big);
  });

  it("caches only what cannot go stale", async () => {
    expect((await get("/assets/main-abc.js")).headers["cache-control"]).toContain("immutable");
    expect((await get("/images/a.webp")).headers["cache-control"]).toBe("public, max-age=86400");
    expect((await get("/about")).headers["cache-control"]).toBe("no-cache");
    expect((await get("/nope")).headers["cache-control"]).toBe("no-cache");
  });
});

describe("titles and old addresses", () => {
  const items = [
    { name: "ELISA Kit", category: "Kits", price: "100", unit: "Kit", categoryPage: "kits.html" },
    { name: "ELISA Kit", category: "Tests" },
    { name: "Gel Box", category: "Boxes", seoTitle: "Mine", seoDescription: "Mine too" },
  ];
  it("tells products with the same name apart, and lets staff decide", () => {
    const shared = sharedNames(items);
    expect(productSeo(items[0], "OP-1", shared).title).toBe("ELISA Kit (OP-1) | Oprl Biosciences");
    expect(productSeo(items[1], "", shared).title).toBe("ELISA Kit (Tests) | Oprl Biosciences");
    expect(productSeo(items[2], "X", shared)).toEqual({ title: "Mine", description: "Mine too" });
  });
  it("keeps descriptions short", () => {
    expect(categorySeo("Kits", "word ".repeat(200)).description.length).toBeLessThanOrEqual(161);
  });
  it("maps old pages", () => {
    const map = oldPageRedirects([{ slug: "kits", items }]);
    expect(map["/kits.html"]).toBe("/category/kits");
    expect(map["/about-us.html"]).toBe("/about");
    expect(map["/bio-tech-teaching-kit-proteomics.html"]).toBe("/products");
  });
});
