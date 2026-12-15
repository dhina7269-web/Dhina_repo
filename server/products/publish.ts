import { spawn } from "node:child_process";
import fs from "node:fs";
import path from "node:path";
import { createRequire } from "node:module";
import { TRPCError } from "@trpc/server";
import { dataDir, projectRoot } from "./paths";
import { loadCatalogueEntries, mergeCardImages, remapPhotos, type CatalogueEntry } from "./catalogue";

let publishing: Promise<unknown> | null = null;

function run(cmd: string, args: string[], cwd: string): Promise<string> {
  return new Promise((resolve, reject) => {
    const child = spawn(cmd, args, { cwd, env: process.env, windowsHide: true });
    let out = "";
    child.stdout.on("data", d => (out += d));
    child.stderr.on("data", d => (out += d));
    const timer = setTimeout(() => {
      child.kill();
      reject(new Error(`\`${cmd} ${args.join(" ")}\` timed out.`));
    }, 10 * 60_000);
    child.on("error", err => {
      clearTimeout(timer);
      reject(err);
    });
    child.on("close", code => {
      clearTimeout(timer);
      if (code === 0) resolve(out);
      else reject(new Error(`\`${cmd} ${args.join(" ")}\` failed (exit ${code}):\n${out.slice(-3000)}`));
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

async function publishOnce() {
  const root = projectRoot();
  const dir = dataDir();
  const productsFile = path.join(dir, "products.json");
  const cardFile = path.join(dir, "card-images.json");
  const photosFile = path.join(dir, "photos.json");

  const entries = await loadCatalogueEntries();
  if (!entries.length) {
    throw new TRPCError({ code: "PRECONDITION_FAILED", message: "The catalogue is empty; nothing to publish." });
  }

  // Read the previous files before overwriting: card picks and photo rows are
  // carried over by matching, not recomputed from scratch.
  const previousEntries = readJson<CatalogueEntry[]>(productsFile, []);
  const previousPicks = readJson<Record<string, string>>(cardFile, {});
  const photoRows = readJson<[number, string, string][]>(photosFile, []);

  fs.writeFileSync(productsFile, JSON.stringify(entries));
  fs.writeFileSync(cardFile, JSON.stringify(mergeCardImages({ entries: previousEntries, picks: previousPicks }, entries)));
  fs.writeFileSync(photosFile, JSON.stringify(remapPhotos(photoRows, entries)));

  // Rebuild the browser bundle (it embeds products.json) then re-render the
  // content-bearing static pages, sitemap and robots file.
  await run(process.execPath, [viteBin(), "build"], root);
  await run(process.execPath, [path.join("scripts", "prerender.mjs")], root);

  return { products: entries.length };
}

/** Single-flight: two publishes at once would interleave file writes and builds. */
export function publishCatalogue() {
  if (!publishing) {
    publishing = publishOnce()
      .catch(err => {
        if (err instanceof TRPCError) throw err;
        throw new TRPCError({
          code: "INTERNAL_SERVER_ERROR",
          message: `Publishing failed: ${err instanceof Error ? err.message : String(err)}`,
        });
      })
      .finally(() => {
        publishing = null;
      });
  }
  return publishing as Promise<{ products: number }>;
}
