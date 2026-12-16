import fs from "node:fs";
import path from "node:path";
import { fileURLToPath } from "node:url";

/**
 * Project root, found by walking up from this module until the catalogue
 * marker file appears. Works both from source (server/products/*.ts under
 * tsx) and from the bundled server (dist/index.js).
 */
export function projectRoot(): string {
  let dir = path.dirname(fileURLToPath(import.meta.url));
  for (;;) {
    if (
      fs.existsSync(path.join(dir, "package.json")) &&
      fs.existsSync(path.join(dir, "client", "src", "data", "products.json"))
    ) {
      return dir;
    }
    const up = path.dirname(dir);
    if (up === dir) throw new Error("Could not locate the project root.");
    dir = up;
  }
}

export const dataDir = () => path.join(projectRoot(), "client", "src", "data");
export const publicImagesDir = () =>
  path.join(projectRoot(), "client", "public", "images");
/** Names given to admin uploads; imported catalogue images never match. */
export const UPLOADED_IMAGE = /^\d{13}-[a-f0-9]{24}\.webp$/;
