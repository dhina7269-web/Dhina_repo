import { randomBytes } from "node:crypto";
import fs from "node:fs/promises";
import path from "node:path";
import multer from "multer";
import sharp from "sharp";
import { publicImagesDir } from "../products/paths";

/** Same image types the old catalogue used; sharp reads all of these. */
export const IMAGE_EXTENSIONS = [".jpg", ".jpeg", ".png", ".webp", ".gif", ".bmp", ".tif", ".tiff"];
export const MAX_IMAGE_BYTES = 15 * 1024 * 1024;

export const imageUpload = multer({
  storage: multer.memoryStorage(),
  limits: { fileSize: MAX_IMAGE_BYTES, files: 1, fields: 10, fieldSize: 10_000 },
});

/**
 * Normalise an uploaded image to a ≤1000px WebP and store it in
 * client/public/images under a random name. Returns the file name, or null
 * when the file is not a usable image.
 */
export async function saveImageUpload(file: Express.Multer.File | undefined): Promise<string | null> {
  if (!file || file.size === 0) return null;
  const ext = path.extname(file.originalname || "").toLowerCase();
  if (!IMAGE_EXTENSIONS.includes(ext)) return null;
  let webp: Buffer;
  try {
    webp = await sharp(file.buffer, { limitInputPixels: 60_000_000 })
      .rotate()
      .resize({ width: 1000, height: 1000, fit: "inside", withoutEnlargement: true })
      .webp({ quality: 85 })
      .toBuffer();
  } catch {
    return null;
  }
  const name = `${Date.now()}-${randomBytes(12).toString("hex")}.webp`;
  try {
    await fs.mkdir(publicImagesDir(), { recursive: true });
    await fs.writeFile(path.join(publicImagesDir(), name), webp, { flag: "wx" });
  } catch {
    return null;
  }
  return name;
}
