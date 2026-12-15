import { randomBytes } from "node:crypto";
import fs from "node:fs/promises";
import path from "node:path";
import { Router, type NextFunction, type Request, type Response } from "express";
import multer from "multer";
import sharp from "sharp";
import { userFromRequest } from "../auth/session";
import { getProduct } from "./store";
import { publicImagesDir } from "./paths";

/** Same image types the old catalogue used; sharp reads all of these. */
const IMAGE_EXTENSIONS = [".jpg", ".jpeg", ".png", ".webp", ".gif", ".bmp", ".tif", ".tiff"];
const MAX_IMAGE_BYTES = 15 * 1024 * 1024;

const upload = multer({
  storage: multer.memoryStorage(),
  limits: { fileSize: MAX_IMAGE_BYTES, files: 1, fields: 10, fieldSize: 10_000 },
});

async function requireStaff(req: Request, res: Response, next: NextFunction) {
  const user = await userFromRequest(req).catch(() => null);
  if (!user) {
    res.status(401).send("Please sign in.");
    return;
  }
  res.setHeader("Cache-Control", "no-store");
  next();
}

export const productImageRoutes = Router();

/**
 * POST /api/admin/products/:id/images — staff only.
 * Accepts one image, normalises it to a ≤1000px WebP and stores it in
 * client/public/images under a random name, ready for the catalogue.
 */
productImageRoutes.post(
  "/api/admin/products/:id/images",
  requireStaff,
  (req: Request, res: Response, next: NextFunction) => {
    upload.single("image")(req, res, err => {
      if (err) {
        const tooBig = err instanceof multer.MulterError && err.code === "LIMIT_FILE_SIZE";
        res
          .status(400)
          .json({ ok: false, message: tooBig ? "The image is too large (maximum 15 MB)." : "Upload failed." });
        return;
      }
      next();
    });
  },
  async (req: Request, res: Response) => {
    const id = Number(req.params.id);
    if (!Number.isInteger(id) || id <= 0) {
      res.status(400).json({ ok: false, message: "Bad product id." });
      return;
    }
    const product = await getProduct(id).catch(() => undefined);
    if (!product) {
      res.status(404).json({ ok: false, message: "Product not found." });
      return;
    }
    const file = req.file;
    if (!file) {
      res.status(400).json({ ok: false, message: "Choose an image to upload." });
      return;
    }
    const ext = path.extname(file.originalname || "").toLowerCase();
    if (!IMAGE_EXTENSIONS.includes(ext) || file.size === 0) {
      res.status(400).json({ ok: false, message: "This file type is not an allowed image." });
      return;
    }
    let webp: Buffer;
    try {
      webp = await sharp(file.buffer, { limitInputPixels: 60_000_000 })
        .rotate()
        .resize({ width: 1000, height: 1000, fit: "inside", withoutEnlargement: true })
        .webp({ quality: 85 })
        .toBuffer();
    } catch {
      res.status(400).json({ ok: false, message: "This file could not be read as an image." });
      return;
    }
    const name = `${Date.now()}-${randomBytes(12).toString("hex")}.webp`;
    try {
      await fs.mkdir(publicImagesDir(), { recursive: true });
      await fs.writeFile(path.join(publicImagesDir(), name), webp, { flag: "wx" });
    } catch {
      res.status(500).json({ ok: false, message: "The image could not be stored." });
      return;
    }
    res.json({ ok: true, name });
  }
);
