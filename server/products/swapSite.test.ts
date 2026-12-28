import fs from "node:fs";
import os from "node:os";
import path from "node:path";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import { swapSite } from "./publish";

let dir: string;
const at = (...p: string[]) => path.join(dir, ...p);
const put = (file: string, text: string) => {
  fs.mkdirSync(path.dirname(at(file)), { recursive: true });
  fs.writeFileSync(at(file), text);
};

beforeEach(() => {
  dir = fs.mkdtempSync(path.join(os.tmpdir(), "oprl-swap-"));
  put("next/index.html", "new");
  put("next/assets/b.js", "b");
});
afterEach(() => {
  vi.restoreAllMocks();
  fs.rmSync(dir, { recursive: true, force: true });
});

const expectNewSite = () => {
  expect(fs.readFileSync(at("public/index.html"), "utf8")).toBe("new");
  expect(fs.existsSync(at("public/assets/b.js"))).toBe(true);
  expect(fs.existsSync(at("public/assets/a.js"))).toBe(false);
  expect(fs.existsSync(at("old"))).toBe(false);
};

describe("putting a finished build live", () => {
  it("swaps the folders", async () => {
    put("public/index.html", "old");
    put("public/assets/a.js", "a");
    await swapSite(at("next"), at("public"), at("old"));
    expectNewSite();
  });

  it("copies the files when Windows refuses every folder rename", async () => {
    put("public/index.html", "old");
    put("public/assets/a.js", "a");
    vi.spyOn(console, "warn").mockImplementation(() => {});
    vi.spyOn(fs, "renameSync").mockImplementation(() => {
      throw Object.assign(new Error("EPERM"), { code: "EPERM" });
    });
    await swapSite(at("next"), at("public"), at("old"));
    expectNewSite();
  });

  it("works when there is no live site yet", async () => {
    await swapSite(at("next"), at("public"), at("old"));
    expectNewSite();
  });
});
