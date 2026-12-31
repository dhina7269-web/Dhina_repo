import { and, asc, eq, inArray, isNotNull, sql } from "drizzle-orm";
import { emailLog, enquiries, users } from "../../drizzle/schema";
import { requireDb } from "../db";
import { siteUrl } from "../_core/siteUrl";
import { mailConfigured, sendMail } from "../enquiries/notify";
import { SITE_TZ } from "../time";

/**
 * Daily follow-up digest: each login with digest emails on gets a list of
 * its enquiries whose follow-up date is today or past. Admins also get the
 * unassigned ones, so nothing falls between chairs.
 */

/** Hour of the day (site time) the digest goes out. */
const DIGEST_HOUR = Math.min(23, Math.max(0, Number(process.env.DIGEST_HOUR ?? 9) || 9));

const siteHour = (d = new Date()) =>
  Number(new Intl.DateTimeFormat("en-GB", { timeZone: SITE_TZ, hour: "2-digit", hourCycle: "h23" }).format(d));

const fmt = (d: Date) =>
  d.toLocaleString("en-IN", { timeZone: SITE_TZ, day: "numeric", month: "short", hour: "numeric", minute: "2-digit" });

/** Midnight tonight in the site's time zone: "due today" means before this. */
const endOfToday = sql`(date_trunc('day', now() at time zone ${SITE_TZ}) at time zone ${SITE_TZ}) + interval '1 day'`;
const startOfToday = sql`(date_trunc('day', now() at time zone ${SITE_TZ}) at time zone ${SITE_TZ})`;

type Due = { id: number; name: string; company: string | null; product: string | null; status: string; followUpDate: Date; assignedTo: number | null };

async function dueFollowUps(): Promise<Due[]> {
  const db = await requireDb();
  return db
    .select({
      id: enquiries.id,
      name: enquiries.name,
      company: enquiries.company,
      product: enquiries.product,
      status: enquiries.status,
      followUpDate: enquiries.followUpDate,
      assignedTo: enquiries.assignedTo,
    })
    .from(enquiries)
    .where(and(isNotNull(enquiries.followUpDate), sql`${enquiries.followUpDate} < ${endOfToday}`, inArray(enquiries.status, ["new", "contacted"])))
    .orderBy(asc(enquiries.followUpDate))
    .limit(500) as Promise<Due[]>;
}

function digestText(name: string, items: Due[], site: string) {
  const now = Date.now();
  const lines = items.map(e => {
    const late = e.followUpDate.getTime() < now ? "OVERDUE" : "today";
    const what = [e.company, e.product].filter(Boolean).join(" · ");
    return `• [${late}] ${e.name}${what ? ` — ${what}` : ""} (due ${fmt(e.followUpDate)})${site ? `\n  ${site}/admin/enquiries/${e.id}` : ""}`;
  });
  return [`Hi ${name},`, "", `${items.length} follow-up${items.length === 1 ? " is" : "s are"} due:`, "", ...lines, "", "Change the date or close the enquiry once it's done.", "", "You can turn these emails off under Admin → Account."].join("\n");
}

/**
 * Send today's digests. onlyUserId sends just that login's (the "send me
 * one now" button) and ignores their opt-out. Returns how many were sent.
 */
export async function sendFollowUpDigests(onlyUserId?: number): Promise<number> {
  if (!mailConfigured()) return 0;
  const db = await requireDb();
  const due = await dueFollowUps();
  const logins = await db
    .select({ id: users.id, name: users.name, email: users.email, role: users.role, digestEmails: users.digestEmails })
    .from(users)
    .where(onlyUserId ? eq(users.id, onlyUserId) : and(eq(users.active, true), eq(users.digestEmails, true)));
  const site = siteUrl();
  let sent = 0;
  for (const u of logins) {
    const mine = due.filter(e => e.assignedTo === u.id || (e.assignedTo === null && u.role === "admin"));
    if (!mine.length) continue;
    const ok = await sendMail({
      to: u.email,
      subject: `${mine.length} follow-up${mine.length === 1 ? "" : "s"} due today – OPRL admin`,
      text: digestText(u.name, mine, site),
      // A "send me one now" copy must not count as today's scheduled digest.
      kind: onlyUserId ? "followup_digest_test" : "followup_digest",
      userId: u.id,
    });
    if (ok) sent++;
  }
  return sent;
}

let timer: NodeJS.Timeout | null = null;
/** The site-time day already handled by this process. */
let checkedDay = "";
const siteDay = (d = new Date()) => new Intl.DateTimeFormat("en-CA", { timeZone: SITE_TZ }).format(d);

/**
 * Check every 10 minutes; send once a day after DIGEST_HOUR (site time).
 * "Already sent today" is read from email_log, so a restart doesn't resend.
 */
export function startDigestScheduler() {
  if (timer || !process.env.DATABASE_URL) return;
  const tick = async () => {
    try {
      const today = siteDay();
      if (!mailConfigured() || siteHour() < DIGEST_HOUR || checkedDay === today) return;
      const db = await requireDb();
      const [done] = await db
        .select({ id: emailLog.id })
        .from(emailLog)
        .where(and(eq(emailLog.kind, "followup_digest"), sql`${emailLog.createdAt} >= ${startOfToday}`, sql`${emailLog.createdAt} < ${endOfToday}`))
        .limit(1);
      if (done) {
        checkedDay = today;
        return;
      }
      const n = await sendFollowUpDigests();
      if (n) console.log(`[Digest] Sent ${n} follow-up digest(s).`);
      // Nothing due (or nothing sent): don't ask again until tomorrow.
      checkedDay = today;
    } catch (err) {
      console.error("[Digest] Failed:", (err as Error).message);
    }
  };
  timer = setInterval(() => void tick(), 10 * 60_000);
  timer.unref();
  setTimeout(() => void tick(), 60_000).unref();
}
