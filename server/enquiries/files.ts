import { randomBytes } from "node:crypto";
import fs from "node:fs";
import path from "node:path";

/** Where uploaded CVs are kept. Outside the public web folder; served only to signed-in staff. */
export function uploadDir(): string {
  const dir = path.resolve(process.env.UPLOAD_DIR || "uploads");
  fs.mkdirSync(dir, { recursive: true });
  return dir;
}

/** The same list the job form already shows to applicants. */
export const ALLOWED_EXTENSIONS = [".jpg", ".jpeg", ".bmp", ".gif", ".png", ".txt", ".doc", ".docx", ".pdf", ".xls", ".odt", ".xlsx"];
export const MAX_FILE_BYTES = 5 * 1024 * 1024;

export function allowedExtension(fileName: string): string | null {
  const ext = path.extname(fileName).toLowerCase();
  return ALLOWED_EXTENSIONS.includes(ext) ? ext : null;
}

/** Random stored name; never derived from what the visitor typed. */
export function newFileKey(ext: string): string {
  return `${Date.now()}-${randomBytes(12).toString("hex")}${ext}`;
}

/** Resolve a stored key to its path, refusing anything that could escape the folder. */
export function filePath(key: string): string | null {
  if (!/^[0-9]+-[a-f0-9]{24}\.[a-z0-9]{2,5}$/.test(key)) return null;
  return path.join(uploadDir(), key);
}

/** Keep a readable original name for downloads, without path parts or control characters. */
export function cleanFileName(name: string): string {
  const base = path.basename(name.replace(/\\/g, "/")).replace(/[\u0000-\u001f\u007f"]/g, "").trim();
  return (base || "file").slice(0, 200);
}
