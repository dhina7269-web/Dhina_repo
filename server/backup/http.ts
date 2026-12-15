import { spawn } from "node:child_process";
import { sql } from "drizzle-orm";
import { Router, type Request, type Response } from "express";
import { requireStaff, userFromRequest } from "../auth/session";
import { requireDb } from "../db";
import { logActivity } from "../activity/store";

export const backupRoutes = Router();

const run = (cmd: string, args: string[]): Promise<string> =>
  new Promise((resolve, reject) => {
    const child = spawn(cmd, args, { windowsHide: true });
    let out = "";
    let err = "";
    child.stdout.on("data", d => (out += d));
    child.stderr.on("data", d => (err += d));
    child.on("error", reject);
    child.on("close", code => (code === 0 ? resolve(out) : reject(new Error(err.slice(0, 500) || `exit ${code}`))));
  });

/** Every public table as JSON — the fallback when pg_dump is not installed. */
async function jsonDump(): Promise<string> {
  const db = await requireDb();
  const tables = await db.execute<{ table_name: string }>(
    sql`select table_name from information_schema.tables where table_schema='public' and table_type='BASE TABLE' order by table_name`
  );
  const out: Record<string, unknown[]> = {};
  for (const t of tables) {
    const name = t.table_name;
    // Table names come from information_schema, never from user input.
    const rows = await db.execute(sql.raw(`select * from "${name}"`));
    out[name] = rows as unknown[];
  }
  return JSON.stringify({ exportedAt: new Date().toISOString(), tables: out }, null, 1);
}

/**
 * GET /api/admin/backup — admin only. A real pg_dump .sql when the Postgres
 * client tools are installed (they are on any normal server), otherwise a
 * JSON snapshot of every table.
 */
backupRoutes.get("/api/admin/backup", requireStaff, async (req: Request, res: Response) => {
  const user = await userFromRequest(req);
  if (!user || user.role !== "admin") {
    res.status(403).json({ ok: false, message: "Admins only." });
    return;
  }
  const day = new Date().toISOString().slice(0, 10);
  const url = process.env.DATABASE_URL;
  try {
    if (!url) throw new Error("DATABASE_URL is not set");
    const sql = await run("pg_dump", ["--no-owner", "--no-privileges", "--dbname", url]);
    await logActivity({ action: "backup", entityType: "system", entityId: user.id, userId: user.id, changes: { format: "sql", bytes: sql.length } });
    res.setHeader("Content-Type", "application/sql; charset=utf-8");
    res.setHeader("Content-Disposition", `attachment; filename="oprl-backup-${day}.sql"`);
    res.send(sql);
    return;
  } catch (e) {
    console.warn("[Backup] pg_dump unavailable, using JSON snapshot:", e instanceof Error ? e.message : e);
  }
  try {
    const json = await jsonDump();
    await logActivity({ action: "backup", entityType: "system", entityId: user.id, userId: user.id, changes: { format: "json", bytes: json.length } });
    res.setHeader("Content-Type", "application/json; charset=utf-8");
    res.setHeader("Content-Disposition", `attachment; filename="oprl-backup-${day}.json"`);
    res.send(json);
  } catch (e) {
    res.status(500).json({ ok: false, message: `Backup failed: ${e instanceof Error ? e.message : "unknown error"}` });
  }
});
