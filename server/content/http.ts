import { Router, type NextFunction, type Request, type Response } from "express";
import multer from "multer";
import { requireStaff } from "../auth/session";
import { imageUpload, saveImageUpload } from "../images/upload";

export const contentImageRoutes = Router();

/**
 * POST /api/admin/content/image — staff only.
 * Same pipeline as product images, for site content (hero slides, home
 * slots). Returns { ok, name } with the stored file name.
 */
contentImageRoutes.post(
  "/api/admin/content/image",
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

