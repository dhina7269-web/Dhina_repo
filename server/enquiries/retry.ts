import { and, asc, gte, inArray, isNotNull } from "drizzle-orm";
import { emailLog } from "../../drizzle/schema";
import { requireDb } from "../db";
import { mailConfigured, sendEnquiryAlert, sendEnquiryConfirmation } from "./notify";
import { sendStatusEmail } from "./statusMail";
import { getEnquiry } from "./store";

/**
 * Emails about an enquiry that failed (mail server not reachable, for
 * example) are sent again by themselves. What failed is read from email_log,
 * so a restart of the server forgets nothing.
 */
const MINUTE = 60_000;
/** The wait after the 1st, 2nd... failure; after the last one we give up. */
const WAITS = [5, 15, 60, 180, 360].map(m => m * MINUTE);
const WINDOW = 24 * 60 * MINUTE;
const KINDS = ["enquiry_alert", "enquiry_confirmation", "enquiry_status"] as const;
type Kind = (typeof KINDS)[number];

export type Attempt = { kind: string; enquiryId: number | null; ok: boolean; error: string | null; createdAt: Date };

/** The address itself was refused, so trying again is pointless. */
const refused = (error: string | null) => /\b55[0-4]\b|no recipients defined/i.test(error || "");

/** Which emails to send again now. `attempts` is oldest first. */
export function dueRetries(attempts: Attempt[], now = Date.now()): { kind: Kind; enquiryId: number }[] {
  const failed = new Map<string, { kind: Kind; enquiryId: number; count: number; last: Attempt }>();
  for (const a of attempts) {
    if (!a.enquiryId || !KINDS.includes(a.kind as Kind)) continue;
    const key = `${a.kind}:${a.enquiryId}`;
    if (a.ok) failed.delete(key);
    else failed.set(key, { kind: a.kind as Kind, enquiryId: a.enquiryId, count: (failed.get(key)?.count ?? 0) + 1, last: a });
  }
  return [...failed.values()]
    .filter(f => f.count <= WAITS.length && !refused(f.last.error) && now - f.last.createdAt.getTime() >= WAITS[f.count - 1])
    .map(({ kind, enquiryId }) => ({ kind, enquiryId }));
}

export async function retryFailedEmails(): Promise<number> {
  if (!mailConfigured()) return 0;
  const db = await requireDb();
  const attempts = await db
    .select({ kind: emailLog.kind, enquiryId: emailLog.enquiryId, ok: emailLog.ok, error: emailLog.error, createdAt: emailLog.createdAt })
    .from(emailLog)
    .where(and(inArray(emailLog.kind, [...KINDS]), isNotNull(emailLog.enquiryId), gte(emailLog.createdAt, new Date(Date.now() - WINDOW))))
    .orderBy(asc(emailLog.id));
  const due = dueRetries(attempts);
  for (const { kind, enquiryId } of due) {
    const e = await getEnquiry(enquiryId);
    if (!e || e.status === "spam") continue;
    if (kind === "enquiry_alert") await sendEnquiryAlert(e);
    else if (kind === "enquiry_confirmation") await sendEnquiryConfirmation(e);
    else await sendStatusEmail(enquiryId);
  }
  return due.length;
}

let timer: NodeJS.Timeout | null = null;

/**
 * Every 5 minutes, on the live server only: a developer's computer can use
 * the same database, and both would then send the same email.
 */
export function startEmailRetries() {
  if (timer || !process.env.DATABASE_URL || process.env.NODE_ENV !== "production") return;
  let busy = false;
  timer = setInterval(async () => {
    if (busy) return;
    busy = true;
    try {
      const n = await retryFailedEmails();
      if (n) console.log(`[Mail] Tried ${n} failed email(s) again.`);
    } catch (error) {
      console.error("[Mail] Retry check failed:", (error as Error).message);
    } finally {
      busy = false;
    }
  }, 5 * MINUTE);
  timer.unref();
}
