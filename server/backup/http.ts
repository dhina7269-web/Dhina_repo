import path from "node:path";
import { Router, type Request, type Response } from "express";
import { requireStaff, userFromRequest } from "../auth/session";
import { logActivity } from "../activity/store";
import { backupDir } from "./places";
import { isDump } from "./plan";
import { sqlDump } from "./tools";

export const backupRoutes = Router();

/** The signed-in admin; anyone else has been answered already. */
async function admin(req: Request, res: Response) {
  const user = await userFromRequest(req);
  if (user?.role === "admin") return user;
  res.status(403).json({ ok: false, message: "Admins only." });
  return null;
}

/** GET /api/admin/backup: the database as it is now, as SQL text. */
backupRoutes.get("/api/admin/backup", requireStaff, async (req: Request, res: Response) => {
  const user = await admin(req, res);
  if (!user) return;
  try {
    const sql = await sqlDump();
    await logActivity({ action: "backup", entityType: "system", entityId: user.id, userId: user.id, changes: { format: "sql", bytes: sql.length } });
    res.setHeader("Content-Type", "application/sql; charset=utf-8");
    res.setHeader("Content-Disposition", `attachment; filename="oprl-backup-${new Date().toISOString().slice(0, 10)}.sql"`);
    res.send(sql);
  } catch (e) {
    res.status(500).json({ ok: false, message: `Backup failed: ${(e as Error).message}` });
  }
});

/** GET /api/admin/backups/<file>: one of the saved backups. */
backupRoutes.get("/api/admin/backups/:file", requireStaff, async (req: Request, res: Response) => {
  const user = await admin(req, res);
  if (!user) return;
  const file = String(req.params.file);
  // Only names this program makes, so no other file can be asked for.
  if (!isDump(`database/${file}`)) {
    res.status(404).json({ ok: false, message: "No such backup." });
    return;
  }
  await logActivity({ action: "backup", entityType: "system", entityId: user.id, userId: user.id, changes: { file } });
  res.setHeader("Cache-Control", "no-store");
  res.download(path.join(backupDir(), "database", file), file, err => {
    if (err && !res.headersSent) res.status(404).json({ ok: false, message: "This backup is no longer on the server." });
  });
});
