import fs from "node:fs/promises";
import path from "node:path";
import { and, desc, eq, inArray, isNotNull, isNull, sql } from "drizzle-orm";
import { ImapFlow } from "imapflow";
import { simpleParser } from "mailparser";
import { emailLog, enquiries, inboundEmails, mailSync, quotes, type InboundFile } from "../../drizzle/schema";
import { requireDb } from "../db";
import { cleanFileName, filePath, newFileKey } from "../enquiries/files";
import { insertEnquiry } from "../enquiries/store";
import { quoteNumber } from "@shared/quote";
import { inboxConfig } from "./config";
import { bareSubject, threadHeaders, type ThreadHeaders } from "./text";

/**
 * Copies customers' answers from the mailbox to their enquiry.
 *
 * Only the headers of new messages are looked at; a message is downloaded
 * only when it answers an email this site sent. Everything else in the
 * mailbox is skipped and never stored. The mailbox is opened read-only, so
 * nothing in it is changed, not even "unread".
 */

const EVERY_MS = 2 * 60_000;
/** How far back the first check looks. */
const FIRST_DAYS = 30;
const MAX_TEXT = 100_000;
const MAX_FILES = 20;
/** Emails a customer can answer. Alerts and password resets go to staff. */
const TO_CUSTOMERS = ["enquiry_confirmation", "enquiry_status", "enquiry_reply", "quote", "quote_reminder", "order_update"];

type Head = ThreadHeaders & { from: string; subject: string };

/** The email of ours this message answers, or null when it has nothing to do with the site. */
export async function answeredEmail(h: Head) {
  // Our own emails, and any new message, answer nothing.
  if (!h.answers.length) return null;
  const db = await requireDb();
  const cols = { enquiryId: emailLog.enquiryId, subject: emailLog.subject, toAddress: emailLog.toAddress };
  const sent = and(inArray(emailLog.kind, TO_CUSTOMERS), eq(emailLog.ok, true));
  const [byId] = await db.select(cols).from(emailLog).where(and(sent, inArray(emailLog.messageId, h.answers))).orderBy(desc(emailLog.id)).limit(1);
  if (byId) return byId;
  // Emails from before ids were kept (or changed on the way): same person, same subject.
  if (!h.from) return null;
  const rows = await db.select(cols).from(emailLog).where(and(sent, sql`lower(${emailLog.toAddress}) = ${h.from}`)).orderBy(desc(emailLog.id)).limit(200);
  const want = bareSubject(h.subject);
  return rows.find(r => bareSubject(r.subject) === want) ?? null;
}

/** The enquiry an answer belongs to. A quote made without one gets one now. */
async function enquiryFor(mail: { enquiryId: number | null; subject: string; toAddress: string }): Promise<number | null> {
  const db = await requireDb();
  if (mail.enquiryId) {
    const [e] = await db.select({ id: enquiries.id }).from(enquiries).where(eq(enquiries.id, mail.enquiryId)).limit(1);
    return e?.id ?? null; // deleted meanwhile
  }
  const id = Number(/\bQ-\d{4}-(\d{4,9})\b/.exec(mail.subject)?.[1]);
  if (!id) return null;
  const [q] = await db.select().from(quotes).where(eq(quotes.id, id)).limit(1);
  if (!q || q.customerEmail?.toLowerCase() !== mail.toAddress.toLowerCase()) return null;
  if (q.enquiryId) return q.enquiryId;
  const e = await insertEnquiry({
    kind: "quote",
    name: q.customerName,
    email: q.customerEmail,
    phone: q.customerPhone,
    company: q.customerCompany,
    product: q.items[0]?.name.slice(0, 300) ?? null,
    message: `Answered quotation ${quoteNumber(q.id, q.createdAt)} by email.`,
    status: "contacted",
    seenAt: new Date(),
  });
  await db.update(quotes).set({ enquiryId: e.id }).where(eq(quotes.id, q.id));
  // The quote emails already sent belong to the same conversation.
  await db
    .update(emailLog)
    .set({ enquiryId: e.id })
    .where(and(isNull(emailLog.enquiryId), inArray(emailLog.kind, TO_CUSTOMERS), sql`strpos(${emailLog.subject}, ${quoteNumber(q.id, q.createdAt)}) > 0`));
  return e.id;
}

// Postgres text cannot hold a null character.
const clean = (s: string | undefined, max: number) => (s ?? "").replace(/\u0000/g, "").slice(0, max);

/** Store one message under its enquiry. False when it was stored before or has no enquiry. */
export async function storeAnswer(mail: Parameters<typeof enquiryFor>[0], source: Buffer, meta: { messageId: string; receivedAt: Date; automatic: boolean }): Promise<boolean> {
  const db = await requireDb();
  const messageId = clean(meta.messageId, 500);
  const [known] = await db.select({ id: inboundEmails.id }).from(inboundEmails).where(eq(inboundEmails.messageId, messageId)).limit(1);
  if (known) return false;
  const enquiryId = await enquiryFor(mail);
  if (!enquiryId) return false;

  const m = await simpleParser(source).catch(err => {
    console.error("[Inbox] Could not read a message:", (err as Error).message);
    return null;
  });
  const from = m?.from?.value[0];
  const files: InboundFile[] = [];
  try {
    // Pictures inside the text (signature logos) are not attachments.
    for (const a of (m?.attachments ?? []).filter(a => !(a.related && a.contentDisposition !== "attachment")).slice(0, MAX_FILES)) {
      const name = cleanFileName(a.filename || "attachment");
      const ext = path.extname(name).toLowerCase();
      const key = newFileKey(/^\.[a-z0-9]{2,5}$/.test(ext) ? ext : ".bin");
      files.push({ key, name, size: a.content.length });
      await fs.writeFile(filePath(key)!, a.content, { flag: "wx" });
    }
    const added = await db
      .insert(inboundEmails)
      .values({
        enquiryId,
        messageId,
        fromAddress: clean(from?.address || mail.toAddress, 320),
        fromName: clean(from?.name, 200) || null,
        subject: clean(m?.subject || mail.subject, 300),
        body: m ? clean(m.text, MAX_TEXT).trim() : "This message could not be read here. Please open it in the mailbox.",
        files,
        automatic: meta.automatic || /^(mailer-daemon|postmaster)@/i.test(from?.address ?? ""),
        receivedAt: meta.receivedAt,
      })
      .onConflictDoNothing()
      .returning({ id: inboundEmails.id });
    if (added.length) return true;
  } catch (err) {
    await dropFiles(files);
    throw err;
  }
  await dropFiles(files);
  return false;
}

const dropFiles = (files: InboundFile[]) => Promise.all(files.map(f => fs.rm(filePath(f.key)!, { force: true })));

async function readMailbox(): Promise<number> {
  const cfg = inboxConfig();
  if (!cfg) return 0;
  const db = await requireDb();
  const mailbox = `${cfg.user}@${cfg.host}`;
  const [state] = await db.select().from(mailSync).where(eq(mailSync.id, 1)).limit(1);
  const save = (values: Partial<typeof mailSync.$inferInsert>) =>
    db.insert(mailSync).values({ id: 1, mailbox, ...values }).onConflictDoUpdate({ target: mailSync.id, set: { mailbox, ...values } });

  const client = new ImapFlow({
    host: cfg.host,
    port: cfg.port,
    secure: cfg.port === 993,
    // On other ports the password is only sent once the connection is encrypted.
    doSTARTTLS: cfg.port === 993 ? undefined : true,
    auth: { user: cfg.user, pass: cfg.pass },
    logger: false,
    greetingTimeout: 20_000,
    socketTimeout: 90_000,
  });
  // A dropped connection also rejects the running command; without a listener it would stop the server.
  client.on("error", () => {});
  let added = 0;
  try {
    await client.connect();
    const lock = await client.getMailboxLock("INBOX", { readOnly: true });
    try {
      const box = client.mailbox;
      if (!box) throw new Error("The inbox could not be opened.");
      const uidValidity = String(box.uidValidity);
      const newest = box.uidNext - 1;
      const same = state?.mailbox === mailbox && state.uidValidity === uidValidity;
      let last = same ? state.lastUid : 0;

      let uids: number[] = [];
      if (same) {
        if (newest > last) uids = (await client.search({ uid: `${last + 1}:*` }, { uid: true })) || [];
      } else {
        const [first] = await db.select({ at: sql<Date | null>`min(${emailLog.createdAt})` }).from(emailLog).where(inArray(emailLog.kind, TO_CUSTOMERS));
        const since = Math.max(Date.now() - FIRST_DAYS * 86_400_000, first?.at ? new Date(first.at).getTime() : Date.now());
        uids = (await client.search({ since: new Date(since) }, { uid: true })) || [];
      }
      // "5:*" always includes the newest message, even when that is number 4.
      uids = uids.filter(u => u > last).sort((a, b) => a - b);

      for (let i = 0; i < uids.length; i += 200) {
        const part = uids.slice(i, i + 200);
        const heads = await client.fetchAll(
          part.join(","),
          { uid: true, envelope: true, internalDate: true, headers: ["in-reply-to", "references", "auto-submitted"] },
          { uid: true }
        );
        heads.sort((a, b) => a.uid - b.uid);
        for (const h of heads) {
          const thread = threadHeaders(h.headers?.toString("utf8") ?? "");
          const mail = await answeredEmail({ ...thread, from: (h.envelope?.from?.[0]?.address ?? "").toLowerCase(), subject: h.envelope?.subject ?? "" });
          if (mail) {
            const full = await client.fetchOne(String(h.uid), { source: true }, { uid: true });
            if (full && full.source) {
              const stored = await storeAnswer(mail, full.source, {
                messageId: h.envelope?.messageId || `${mailbox}/${uidValidity}/${h.uid}`,
                receivedAt: new Date(h.internalDate ?? h.envelope?.date ?? Date.now()),
                automatic: thread.automatic,
              });
              if (stored) added++;
            }
          }
        }
        last = Math.max(last, part[part.length - 1]);
        await save({ uidValidity, lastUid: last });
      }
      await save({ uidValidity, lastUid: Math.max(last, newest), lastOkAt: new Date(), error: null });
    } finally {
      lock.release();
    }
    await client.logout().catch(() => {});
  } catch (err) {
    const e = err as Error & { authenticationFailed?: boolean; responseText?: string };
    const message = e.authenticationFailed ? "The mailbox refused the sign-in. Check the email password in .env." : e.responseText || e.message;
    await save({ error: message.slice(0, 500) }).catch(() => {});
    throw new Error(message);
  } finally {
    client.close();
  }
  return added;
}

let running: Promise<number> | null = null;

/** Look for new answers now; a check already under way is shared. Returns how many were added. */
export function checkInbox(): Promise<number> {
  running ??= readMailbox().finally(() => (running = null));
  return running;
}

/** For the dashboard: is the mailbox being read, and did the last check work? */
export async function inboxHealth() {
  if (!inboxConfig()) return { on: false as const };
  const db = await requireDb();
  const [s] = await db.select({ lastOkAt: mailSync.lastOkAt, error: mailSync.error }).from(mailSync).where(and(eq(mailSync.id, 1), isNotNull(mailSync.mailbox))).limit(1);
  return { on: true as const, lastOkAt: s?.lastOkAt ?? null, error: s?.error ?? null };
}

let timer: NodeJS.Timeout | null = null;
let lastError = "";

export function startInboxReader() {
  if (timer || !process.env.DATABASE_URL || !inboxConfig()) return;
  const tick = async () => {
    try {
      const n = await checkInbox();
      if (n) console.log(`[Inbox] ${n} new customer repl${n === 1 ? "y" : "ies"}.`);
      lastError = "";
    } catch (err) {
      // Logged once, not every two minutes.
      const message = (err as Error).message;
      if (message !== lastError) console.error("[Inbox] Could not check for replies:", message);
      lastError = message;
    }
  };
  timer = setInterval(() => void tick(), EVERY_MS);
  timer.unref();
  setTimeout(() => void tick(), 10_000).unref();
}
