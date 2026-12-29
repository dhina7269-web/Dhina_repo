import fs from "node:fs";
import os from "node:os";
import path from "node:path";
import { afterEach, beforeEach, describe, expect, it } from "vitest";
import { applyUpdate, prepareUpdate, saveBuildInfo, SITE_DATA_NAMES } from "./siteData";

let dir: string;
const at = (...p: string[]) => path.join(dir, ...p);
const put = (file: string, text: string) => {
  fs.mkdirSync(path.dirname(at(file)), { recursive: true });
  fs.writeFileSync(at(file), text);
};
const data = (name: string, value: unknown) => put(`client/src/data/${name}.json`, JSON.stringify(value));

beforeEach(() => {
  dir = fs.mkdtempSync(path.join(os.tmpdir(), "oprl-data-"));
  for (const name of SITE_DATA_NAMES) data(name, []);
  data("settings", { phone: "1" });
  put("client/src/main.tsx", "code");
  put("client/public/images/a.webp", "a");
  put("live/index.html", "<empty page>");
  put("live/assets/main.js", "bundle");
  put("live/images/a.webp", "a");
  put("live/images/gone.webp", "x");
  saveBuildInfo(dir, at("live"), undefined);
  put("live/index.html", "<rendered page>");
  put("live/products/old/index.html", "old");
});
afterEach(() => fs.rmSync(dir, { recursive: true, force: true }));

const prepare = (url?: string) => prepareUpdate(dir, at("live"), at("next"), url);

describe("publishing without a new build", () => {
  it("keeps the code and replaces data, pages and pictures", async () => {
    data("settings", { phone: "it's \\ \"2\"" });
    put("client/public/images/new.webp", "new");
    expect(prepare()).toBe(true);
    expect(fs.readFileSync(at("next/index.html"), "utf8")).toBe("<empty page>");
    put("next/index.html", "<rendered again>");
    put("next/products/new/index.html", "new");
    await applyUpdate(dir, at("next"), at("live"));
    expect(fs.readFileSync(at("live/assets/main.js"), "utf8")).toBe("bundle");
    expect(fs.readFileSync(at("live/index.html"), "utf8")).toBe("<rendered again>");
    expect(fs.existsSync(at("live/products/new/index.html"))).toBe(true);
    expect(fs.existsSync(at("live/products/old/index.html"))).toBe(false);
    expect(fs.existsSync(at("live/images/new.webp"))).toBe(true);
    expect(fs.existsSync(at("live/images/gone.webp"))).toBe(false);
    const code = fs.readFileSync(at("live/site-data/settings.js"), "utf8");
    expect(new Function(code.replace("export default", "return"))()).toEqual({ phone: "it's \\ \"2\"" });
    // And the next publish can do the same again.
    fs.rmSync(at("next"), { recursive: true });
    expect(prepare()).toBe(true);
    expect(fs.readFileSync(at("next/index.html"), "utf8")).toBe("<empty page>");
  });

  it("asks for a full build when the code changed", () => {
    put("client/src/main.tsx", "new code");
    expect(prepare()).toBe(false);
    expect(fs.existsSync(at("next"))).toBe(false);
  });

  it("asks for a full build when the site's address changed or there is no build", () => {
    expect(prepare("https://example.com")).toBe(false);
    expect(prepareUpdate(dir, at("missing"), at("next"), undefined)).toBe(false);
  });
});
