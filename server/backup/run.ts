import fs from "node:fs/promises";
import path from "node:path";
import { and, desc, eq, isNull, sql } from "drizzle-orm";
import { backups } from "../../drizzle/schema";
import { alertRecipient } from "../content/store";
import { requireDb } from "../db";
import { sendMail } from "../enquiries/notify";
import { uploadDir } from "../enquiries/files";
import { siteUrl } from "../_core/siteUrl";
import { publicImagesDir, UPLOADED_IMAGE } from "../products/paths";
import { siteDay, siteHour, SITE_TZ } from "../time";
import { backupDir, folderPlace, secondPlace, type Place } from "./places";
import { filePlan, isDue, outdated } from "./plan";
import { dumpDatabase } from "./tools";

/**
 * A backup is the whole database, plus every uploaded file: CVs, files from
 * customers' emails, and photos added in the admin panel. Kept in BACKUP_DIR
 * and, when set up, in a second place away from this server.
 */

/** Hour of the day (site time) from which the nightly backup runs. */
export const BACKUP_HOUR = /^([01]?\d|2[0-3])$/.test(process.env.BACKUP_HOUR || "") ? Number(process.env.BACKUP_HOUR) : 2;
/** By itself on the live server only, or where a folder was chosen for it. */
export const automatic = () => Boolean(process.env.DATABASE_URL) && (process.env.NODE_ENV === "production" || Boolean(process.env.BACKUP_DIR));

/** Uploaded files: name in the backup → path on disk. */
async function uploadedFiles(): Promise<Map<string, { file: string; size: number }>> {
  const found = new Map<string, { file: string; size: number }>();
  const add = async (folder: string, dir: string, wanted: (n: string) => boolean) => {
    for (const e of await fs.readdir(dir, { withFileTypes: true })) {
      if (!e.isFile() || !wanted(e.name)) continue;
      const file = path.join(dir, e.name);
      // One deleted while we look is simply not there.
      const stat = await fs.stat(file).catch(() => null);
      if (stat) found.set(`files/${folder}/${e.name}`, { file, size: stat.size });
    }
  };
  await add("uploads", uploadDir(), n => !n.startsWith("."));
  await add("images", publicImagesDir(), n => UPLOADED_IMAGE.test(n));
  return found;
}

/** Bring one place up to date: the new database file, new uploads, and what is too old removed. */
async function fill(place: Place, dump: { name: string; file: string }, uploads: Map<string, { file: string; size: number }>, gone: Record<string, string>) {
  await place.put(dump.name, dump.file);
  const { size } = await fs.stat(dump.file);
  const dumps = await place.list("database");
  if (dumps.get(dump.name) !== size) throw new Error("The copy does not have the size of the original.");
  const plan = filePlan(new Map([...uploads].map(([n, f]) => [n, f.size])), await place.list("files"), gone, siteDay());
  for (const n of plan.copy)
    await place.put(n, uploads.get(n)!.file).catch((e: NodeJS.ErrnoException) => {
      if (e.code !== "ENOENT") throw e;
    });
  // Old ones go only after everything new is safely there.
  for (const n of [...plan.remove, ...outdated(dumps.keys())]) await place.remove(n);
  return plan.gone;
}

type Gone = { here?: Record<string, string>; away?: Record<string, string> };

async function makeBackup(id: number) {
  const db = await requireDb();
  const root = backupDir();
  await fs.mkdir(root, { recursive: true, mode: 0o700 });
  const now = new Date();
  const time = new Intl.DateTimeFormat("en-GB", { timeZone: SITE_TZ, hour: "2-digit", minute: "2-digit", hourCycle: "h23" }).format(now).replace(":", "");
  const name = `database/oprl-${siteDay(now)}-${time}.dump`;
  const temp = path.join(root, `new-${id}.part`);
  const memory = path.join(root, "missing-files.json");
  try {
    await dumpDatabase(temp);
    await fs.chmod(temp, 0o600);
    const { size } = await fs.stat(temp);
    const uploads = await uploadedFiles();
    const gone: Gone = await fs.readFile(memory, "utf8").then(JSON.parse, () => ({}));
    gone.here = await fill(folderPlace(root), { name, file: temp }, uploads, gone.here ?? {});
    let away: { ok: boolean | null; error: string | null } = { ok: null, error: null };
    try {
      const second = secondPlace();
      if (second) {
        gone.away = await fill(second, { name, file: temp }, uploads, gone.away ?? {});
        away = { ok: true, error: null };
      }
    } catch (e) {
      away = { ok: false, error: (e as Error).message.slice(0, 1000) };
    }
    await fs.writeFile(memory, JSON.stringify(gone));
    await db
      .update(backups)
      .set({ ok: true, finishedAt: new Date(), file: name.slice("database/".length), bytes: size, files: uploads.size, awayOk: away.ok, error: away.error })
      .where(eq(backups.id, id));
    if (away.error) throw new Error(`Saved on this server, but the second copy failed: ${away.error}`);
  } finally {
    await fs.rm(temp, { force: true });
  }
}

let running = false;
export const isRunning = () => running;

/** Starts a backup; null when one is running. `done` never rejects: the outcome is in the table. */
export async function startBackup(userId: number | null): Promise<{ id: number; done: Promise<boolean> } | null> {
  if (running) return null;
  running = true;
  try {
    const db = await requireDb();
    const [row] = await db.insert(backups).values({ userId }).returning({ id: backups.id });
    const done = makeBackup(row.id)
      .then(() => true)
      .catch(async (e: Error) => {
        console.error("[Backup] Failed:", e.message);
        await db
          .update(backups)
          .set({ ok: false, finishedAt: new Date(), error: e.message.slice(0, 1000) })
          .where(and(eq(backups.id, row.id), isNull(backups.ok)))
          .catch(() => {});
        return false;
      })
      .finally(() => {
        running = false;
      });
    return { id: row.id, done };
  } catch (e) {
    running = false;
    throw e;
  }
}

async function warn() {
  const db = await requireDb();
  const [last] = await db.select({ error: backups.error }).from(backups).orderBy(desc(backups.id)).limit(1);
  const to = await alertRecipient();
  if (!to) return;
  const site = siteUrl();
  await sendMail({
    to,
    kind: "backup_failed",
    subject: "Backup problem on the OPRL website",
    text: ["Last night's backup did not finish properly.", "", last?.error ?? "Unknown error", "", "Older backups are still there. Please have this looked at soon.", ...(site ? ["", `${site}/admin/backups`] : [])].join("\n"),
  });
}

let timer: NodeJS.Timeout | null = null;
export function startBackupScheduler() {
  if (timer || !process.env.DATABASE_URL) return;
  const start = (async () => {
    // Cut short by a restart.
    const db = await requireDb();
    await db.update(backups).set({ ok: false, finishedAt: new Date(), error: "The server restarted during this backup." }).where(isNull(backups.ok));
  })().catch(e => console.error("[Backup] Start-up check failed:", (e as Error).message));
  if (!automatic()) return;
  const tick = async () => {
    try {
      await start;
      if (running) return;
      const db = await requireDb();
      const todays = await db
        .select({ ok: backups.ok, startedAt: backups.startedAt })
        .from(backups)
        .where(and(isNull(backups.userId), sql`(${backups.startedAt} at time zone ${SITE_TZ})::date = (now() at time zone ${SITE_TZ})::date`));
      if (!isDue(todays, siteHour(), BACKUP_HOUR)) return;
      const run = await startBackup(null);
      // The first failure is only a hiccup when the next try works; a missing second copy is not tried again.
      if (run && !(await run.done)) {
        const [saved] = await db.select({ ok: backups.ok }).from(backups).where(eq(backups.id, run.id));
        if (saved?.ok || todays.length === 2) await warn();
      }
    } catch (e) {
      console.error("[Backup] Check failed:", (e as Error).message);
    }
  };
  timer = setInterval(() => void tick(), 10 * 60_000);
  timer.unref();
  setTimeout(() => void tick(), 90_000).unref();
}

/** For the dashboard: whether the nightly backup is on, and has worked lately. */
export async function backupHealth() {
  const db = await requireDb();
  const [last] = await db
    .select({ at: backups.finishedAt })
    .from(backups)
    .where(eq(backups.ok, true))
    .orderBy(desc(backups.id))
    .limit(1);
  const [first] = await db.select({ at: backups.startedAt }).from(backups).orderBy(backups.id).limit(1);
  const since = last?.at ?? first?.at ?? null;
  return { automatic: automatic(), lastOkAt: last?.at ?? null, late: automatic() && since !== null && Date.now() - since.getTime() > 36 * 3_600_000 };
}
