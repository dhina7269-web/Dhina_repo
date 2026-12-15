import { Router, type NextFunction, type Request, type Response } from "express";
import multer from "multer";
import { requireStaff, userFromRequest } from "../auth/session";
import { getProduct } from "./store";
import { imageUpload, saveImageUpload } from "../images/upload";
import { importProductsCsv, parseCsv, productsCsv } from "./io";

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
    imageUpload.single("image")(req, res, err => {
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
    if (!req.file) {
      res.status(400).json({ ok: false, message: "Choose an image to upload." });
      return;
    }
    const name = await saveImageUpload(req.file);
    if (!name) {
      res.status(400).json({ ok: false, message: "This file could not be stored as an image." });
      return;
    }
    res.json({ ok: true, name });
  }
);

const csvUpload = multer({
  storage: multer.memoryStorage(),
  limits: { fileSize: 5 * 1024 * 1024, files: 1, fields: 5 },
});

/** GET /api/admin/products.csv — the whole catalogue as a spreadsheet. */
productImageRoutes.get("/api/admin/products.csv", requireStaff, async (_req: Request, res: Response) => {
  const day = new Date().toISOString().slice(0, 10);
  res.setHeader("Content-Type", "text/csv; charset=utf-8");
  res.setHeader("Content-Disposition", `attachment; filename="products-${day}.csv"`);
  res.send(await productsCsv());
});

/**
 * POST /api/admin/products/import — multipart field "file" (.csv).
 * Rows match by id, then slug, then exact name; empty cells are unchanged.
 */
productImageRoutes.post(
  "/api/admin/products/import",
  requireStaff,
  (req: Request, res: Response, next: NextFunction) => {
    csvUpload.single("file")(req, res, err => {
      if (err) {
        const tooBig = err instanceof multer.MulterError && err.code === "LIMIT_FILE_SIZE";
        res.status(400).json({ ok: false, message: tooBig ? "The file is too large (maximum 5 MB)." : "Upload failed." });
        return;
      }
      next();
    });
  },
  async (req: Request, res: Response) => {
    if (!req.file) {
      res.status(400).json({ ok: false, message: "Choose a CSV file to import." });
      return;
    }
    const user = await userFromRequest(req);
    if (!user) {
      res.status(401).json({ ok: false, message: "Please sign in." });
      return;
    }
    const rows = parseCsv(req.file.buffer.toString("utf8"));
    if (rows.length > 5000) {
      res.status(400).json({ ok: false, message: "Too many rows (maximum 5000)." });
      return;
    }
    const summary = await importProductsCsv(rows, user.id);
    res.json({ ok: true, ...summary });
  }
);
