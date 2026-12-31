import { TRPCError } from "@trpc/server";
import { desc, eq } from "drizzle-orm";
import { backups, users } from "../../drizzle/schema";
import { logActivity } from "../activity/store";
import { adminProcedure, router } from "../_core/trpc";
import { requireDb } from "../db";
import { backupDir, folderPlace, secondPlace } from "./places";
import { isDump } from "./plan";
import { automatic, BACKUP_HOUR, isRunning, startBackup } from "./run";

/** What is set up as the second place, or what is wrong with it. */
function second(): { label: string | null; error: string | null } {
  try {
    return { label: secondPlace()?.label ?? null, error: null };
  } catch (e) {
    return { label: null, error: (e as Error).message };
  }
}

export const backupsRouter = router({
  overview: adminProcedure.query(async () => {
    const db = await requireDb();
    const [recent, kept] = await Promise.all([
      db
        .select({
          id: backups.id, ok: backups.ok, startedAt: backups.startedAt, finishedAt: backups.finishedAt, file: backups.file,
          bytes: backups.bytes, files: backups.files, awayOk: backups.awayOk, error: backups.error, userId: backups.userId, userName: users.name,
        })
        .from(backups)
        .leftJoin(users, eq(users.id, backups.userId))
        .orderBy(desc(backups.id))
        .limit(60),
      folderPlace(backupDir()).list("database"),
    ]);
    const onDisk = new Set([...kept.keys()].filter(isDump).map(n => n.slice("database/".length)));
    return {
      automatic: automatic(),
      hour: BACKUP_HOUR,
      running: isRunning(),
      folder: backupDir(),
      second: second(),
      lastOk: recent.find(b => b.ok) ?? null,
      recent: recent.map(b => ({ ...b, onDisk: Boolean(b.file && onDisk.has(b.file)) })),
    };
  }),

  runNow: adminProcedure.mutation(async ({ ctx }) => {
    const run = await startBackup(ctx.user.id);
    if (!run) throw new TRPCError({ code: "CONFLICT", message: "A backup is running already." });
    await logActivity({ action: "backup", entityType: "system", entityId: ctx.user.id, userId: ctx.user.id, changes: { started: true } });
    return { id: run.id };
  }),
});
