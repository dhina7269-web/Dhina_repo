import { activityLog } from "../../drizzle/schema";
import { requireDb } from "../db";

export type ActivityAction = "created" | "updated" | "deleted" | "status_changed" | "published" | "rollback" | "login" | "password_reset" | "backup";
export type ActivityEntity = "product" | "enquiry" | "user" | "category" | "publish" | "content" | "system";

export type ActivityEntry = {
  action: ActivityAction;
  entityType: ActivityEntity;
  entityId: number;
  userId: number;
  changes?: Record<string, unknown>;
};

/**
 * Record entries in the audit trail. The change they describe has already
 * been saved, so a logging failure is reported in the server log instead of
 * turning a successful save into an error for the person who made it.
 */
export async function logActivities(entries: ActivityEntry[]): Promise<void> {
  if (!entries.length) return;
  try {
    const db = await requireDb();
    await db.insert(activityLog).values(
      entries.map(e => ({
        action: e.action,
        entityType: e.entityType,
        entityId: e.entityId,
        userId: e.userId,
        changes: e.changes ?? null,
      }))
    );
  } catch (error) {
    console.error("[Activity] Could not record:", (error as Error).message, JSON.stringify(entries).slice(0, 500));
  }
}

export function logActivity(entry: ActivityEntry): Promise<void> {
  return logActivities([entry]);
}

/** Field-by-field diff of two records, limited to the listed keys. */
export function diffFields<T extends Record<string, unknown>>(
  before: T,
  after: Partial<T>,
  keys: (keyof T)[]
): Record<string, { from: unknown; to: unknown }> {
  const out: Record<string, { from: unknown; to: unknown }> = {};
  for (const k of keys) {
    if (!(k in after)) continue;
    const a = before[k] ?? null;
    const b = after[k] ?? null;
    if (JSON.stringify(a) === JSON.stringify(b)) continue;
    // Long lists (specs, images, paragraphs) are summarised, not copied in full.
    const show = (v: unknown) => (Array.isArray(v) ? `${v.length} item${v.length === 1 ? "" : "s"}` : v);
    out[String(k)] = { from: show(a), to: show(b) };
  }
  return out;
}
