import fs from "node:fs/promises";
import { and, desc, eq, ilike, inArray, isNotNull, isNull, lt, ne, or, sql, type SQL } from "drizzle-orm";
import { emailLog, enquiries, inboundEmails, users, type Enquiry, type InsertEnquiry } from "../../drizzle/schema";
import { requireDb } from "../db";
import { logActivities, logActivity } from "../activity/store";
import { filePath } from "./files";
import { newText } from "../inbox/text";

/** An email answer from the customer that nobody has opened yet. */
const hasNewReply = sql`exists (select 1 from ${inboundEmails} r where r."enquiryId" = "enquiries"."id" and r."seenAt" is null)`;

/** Cancelled by the customer, and nobody has opened it since. */
const newlyCancelled = and(isNotNull(enquiries.cancelledAt), isNull(enquiries.seenAt))!;

/** Remove stored CVs; a file that is already gone is not an error. */
async function removeFiles(keys: (string | null)[]) {
  await Promise.all(
    keys.map(async k => {
      const p = k ? filePath(k) : null;
      if (p) await fs.rm(p, { force: true }).catch(err => console.error("[Enquiries] Could not remove file:", err.message));
    })
  );
}

export type EnquiryFilter = {
  /** sales = everything except job applications, which have their own page. */
  area?: "sales" | "jobs";
  kind?: Enquiry["kind"];
  status?: Enquiry["status"];
  assignedTo?: number;
  followUp?: boolean;
  /** Only those with an unopened email reply. */
  replied?: boolean;
  /** Only those whose customer did not enter the emailed code. */
  unverified?: boolean;
  /** Only those the customer cancelled. */
  cancelled?: boolean;
  q?: string;
};

/** withStatus false leaves the status out, for counting each status. */
function where(f: EnquiryFilter, withStatus = true): SQL | undefined {
  const parts: SQL[] = [];
  if (f.area === "jobs") parts.push(eq(enquiries.kind, "job"));
  else if (f.area === "sales") parts.push(ne(enquiries.kind, "job"));
  if (f.kind) parts.push(eq(enquiries.kind, f.kind));
  if (withStatus) {
    if (f.status) parts.push(eq(enquiries.status, f.status));
    else parts.push(ne(enquiries.status, "spam"));
  }
  if (f.assignedTo !== undefined) {
    if (f.assignedTo === -1) parts.push(sql`${enquiries.assignedTo} is null`);
    else parts.push(eq(enquiries.assignedTo, f.assignedTo));
  }
  if (f.followUp) {
    // Closed and spam ones need no follow-up any more (same rule as the dashboard).
    parts.push(isNotNull(enquiries.followUpDate), lt(enquiries.followUpDate, new Date()), inArray(enquiries.status, ["new", "contacted"]));
  }
  if (f.replied) parts.push(hasNewReply);
  if (f.unverified) parts.push(eq(enquiries.emailVerified, false));
  if (f.cancelled) parts.push(isNotNull(enquiries.cancelledAt));
  const q = f.q?.trim();
  if (q) {
    const pat = `%${q.replace(/[\\%_]/g, m => `\\${m}`)}%`;
    parts.push(
      or(
        ilike(enquiries.name, pat),
        ilike(enquiries.email, pat),
        ilike(enquiries.phone, pat),
        ilike(enquiries.product, pat),
        ilike(enquiries.position, pat),
        ilike(enquiries.message, pat)
      )!
    );
  }
  return parts.length ? and(...parts) : undefined;
}

export async function insertEnquiry(values: InsertEnquiry, userId?: number): Promise<Enquiry & { assignedToName: string | null; assignedToEmail: string | null }> {
  const db = await requireDb();
  const [{ id }] = await db.insert(enquiries).values(values).returning({ id: enquiries.id });
  if (userId) {
    await logActivity({ action: "created", entityType: "enquiry", entityId: id, userId, changes: { kind: values.kind, name: values.name } });
  }
  return (await getEnquiry(id))!;
}

export async function getEnquiry(id: number): Promise<(Enquiry & { assignedToName: string | null; assignedToEmail: string | null }) | undefined> {
  const db = await requireDb();
  const rows = await db
    .select({
      id: enquiries.id,
      kind: enquiries.kind,
      source: enquiries.source,
      externalId: enquiries.externalId,
      name: enquiries.name,
      email: enquiries.email,
      phone: enquiries.phone,
      emailVerified: enquiries.emailVerified,
      company: enquiries.company,
      product: enquiries.product,
      position: enquiries.position,
      message: enquiries.message,
      fileKey: enquiries.fileKey,
      fileName: enquiries.fileName,
      fileType: enquiries.fileType,
      fileSize: enquiries.fileSize,
      status: enquiries.status,
      notes: enquiries.notes,
      assignedTo: enquiries.assignedTo,
      followUpDate: enquiries.followUpDate,
      seenAt: enquiries.seenAt,
      cancelledAt: enquiries.cancelledAt,
      cancelReason: enquiries.cancelReason,
      pageUrl: enquiries.pageUrl,
      ip: enquiries.ip,
      userAgent: enquiries.userAgent,
      createdAt: enquiries.createdAt,
      updatedAt: enquiries.updatedAt,
      assignedToName: users.name,
      assignedToEmail: users.email,
    })
    .from(enquiries)
    .leftJoin(users, eq(users.id, enquiries.assignedTo))
    .where(eq(enquiries.id, id))
    .limit(1);
  return rows[0];
}

export async function listEnquiries(f: EnquiryFilter, page: number, pageSize: number) {
  const db = await requireDb();
  const w = where(f);
  const [rows, [{ total }]] = await Promise.all([
    db
      .select({
        id: enquiries.id,
        kind: enquiries.kind,
        source: enquiries.source,
        name: enquiries.name,
        email: enquiries.email,
        phone: enquiries.phone,
        emailVerified: enquiries.emailVerified,
        company: enquiries.company,
        product: enquiries.product,
        position: enquiries.position,
        message: enquiries.message,
        fileName: enquiries.fileName,
        fileSize: enquiries.fileSize,
        status: enquiries.status,
        notes: enquiries.notes,
        assignedTo: enquiries.assignedTo,
        followUpDate: enquiries.followUpDate,
        seenAt: enquiries.seenAt,
        cancelledAt: enquiries.cancelledAt,
        cancelReason: enquiries.cancelReason,
        hasNewReply: sql<boolean>`${hasNewReply}`,
        pageUrl: enquiries.pageUrl,
        createdAt: enquiries.createdAt,
        updatedAt: enquiries.updatedAt,
        assignedToName: users.name,
        assignedToEmail: users.email,
      })
      .from(enquiries)
      .leftJoin(users, eq(users.id, enquiries.assignedTo))
      .where(w)
      .orderBy(desc(enquiries.createdAt), desc(enquiries.id))
      .limit(pageSize)
      .offset((page - 1) * pageSize),
    db.select({ total: sql<number>`count(*)` }).from(enquiries).where(w),
  ]);
  return { rows, total: Number(total) };
}

/** All matching enquiries, newest first, for the Excel/CSV export (capped). */
export async function exportEnquiries(f: EnquiryFilter, max = 20000) {
  const db = await requireDb();
  return db.select().from(enquiries).where(where(f)).orderBy(desc(enquiries.createdAt)).limit(max);
}

/** How many of each status match the other filters: the numbers on the tabs. */
export async function countByStatus(f: EnquiryFilter = {}) {
  const db = await requireDb();
  const rows = await db.select({ status: enquiries.status, n: sql<number>`count(*)` }).from(enquiries).where(where(f, false)).groupBy(enquiries.status);
  const out: Record<Enquiry["status"], number> = { new: 0, contacted: 0, closed: 0, spam: 0 };
  for (const r of rows) out[r.status] = Number(r.n);
  return out;
}

/** Still marked "new", or with an unopened reply or cancellation: the badges beside Enquiries and Job applications. */
export async function countNew() {
  const db = await requireDb();
  const [r] = await db
    .select({
      enquiries: sql<number>`count(*) filter (where ${enquiries.kind} <> 'job')`,
      jobs: sql<number>`count(*) filter (where ${enquiries.kind} = 'job')`,
      replies: sql<number>`count(*) filter (where ${enquiries.kind} <> 'job' and ${hasNewReply})`,
      cancelled: sql<number>`count(*) filter (where ${newlyCancelled})`,
      fresh: sql<number>`count(*) filter (where ${enquiries.kind} <> 'job' and ${enquiries.status} = 'new')`,
      freshJobs: sql<number>`count(*) filter (where ${enquiries.kind} = 'job' and ${enquiries.status} = 'new')`,
    })
    .from(enquiries)
    .where(and(ne(enquiries.status, "spam"), or(eq(enquiries.status, "new"), hasNewReply, newlyCancelled)));
  const n = (v: unknown) => Number(v ?? 0);
  return { enquiries: n(r?.enquiries), jobs: n(r?.jobs), replies: n(r?.replies), cancelled: n(r?.cancelled), fresh: n(r?.fresh), freshJobs: n(r?.freshJobs) };
}

/** Staff working on it again undoes the customer's cancellation; its reason stays in the activity log. */
const REOPENED = { cancelledAt: null, cancelReason: null };
const withReopen = <T extends { status?: Enquiry["status"] }>(patch: T) =>
  patch.status === "new" || patch.status === "contacted" ? { ...patch, ...REOPENED } : patch;

export async function clearCancelled(id: number) {
  const db = await requireDb();
  await db.update(enquiries).set(REOPENED).where(and(eq(enquiries.id, id), isNotNull(enquiries.cancelledAt)));
}

export async function updateEnquiry(
  id: number,
  patch: Partial<Pick<Enquiry, "status" | "notes" | "assignedTo" | "followUpDate">>,
  userId: number
) {
  const db = await requireDb();
  const before = await db
    .select({ status: enquiries.status, assignedTo: enquiries.assignedTo, followUpDate: enquiries.followUpDate })
    .from(enquiries)
    .where(eq(enquiries.id, id))
    .limit(1);
  await db.update(enquiries).set(withReopen(patch)).where(eq(enquiries.id, id));
  const changes: Record<string, { from: unknown; to: unknown }> = {};
  const b = before[0];
  if (b) {
    if (patch.status && b.status !== patch.status) changes.status = { from: b.status, to: patch.status };
    if (patch.assignedTo !== undefined && b.assignedTo !== patch.assignedTo) changes.assignedTo = { from: b.assignedTo, to: patch.assignedTo };
    if (patch.followUpDate !== undefined && b.followUpDate?.getTime() !== patch.followUpDate?.getTime())
      changes.followUpDate = { from: b.followUpDate?.toISOString(), to: patch.followUpDate?.toISOString() };
  }
  if (patch.status && b && b.status !== patch.status) {
    await logActivity({ action: "status_changed", entityType: "enquiry", entityId: id, userId, changes: { from: b.status, to: patch.status } });
  } else if (Object.keys(changes).length) {
    await logActivity({ action: "updated", entityType: "enquiry", entityId: id, userId, changes });
  }
  return getEnquiry(id);
}

export async function bulkUpdateEnquiries(
  ids: number[],
  patch: Partial<Pick<Enquiry, "status" | "notes" | "assignedTo" | "followUpDate">>,
  userId: number
) {
  const db = await requireDb();
  const updated = await db.update(enquiries).set(withReopen(patch)).where(inArray(enquiries.id, ids)).returning({ id: enquiries.id });
  const changes: Record<string, unknown> = { bulk: true };
  if (patch.status) changes.status = patch.status;
  if (patch.assignedTo !== undefined) changes.assignedTo = patch.assignedTo;
  if (patch.followUpDate !== undefined) changes.followUpDate = patch.followUpDate?.toISOString() ?? null;
  await logActivities(updated.map(r => ({ action: "updated" as const, entityType: "enquiry" as const, entityId: r.id, userId, changes })));
  return { count: updated.length };
}

/**
 * Other enquiries from the same person: same email (case-insensitive) or the
 * same phone number ignoring formatting — compared on the last 10 digits,
 * which covers +91/0 prefixes and spaced/dashed numbers. Newest first.
 */
export async function findDuplicateEnquiries(
  e: { id: number; email: string | null; phone: string | null },
  limit = 10
) {
  const db = await requireDb();
  const cols = {
    id: enquiries.id,
    kind: enquiries.kind,
    name: enquiries.name,
    email: enquiries.email,
    phone: enquiries.phone,
    product: enquiries.product,
    status: enquiries.status,
    createdAt: enquiries.createdAt,
  };
  const byEmail = e.email?.trim()
    ? await db
        .select(cols)
        .from(enquiries)
        .where(and(ne(enquiries.id, e.id), sql`lower(${enquiries.email}) = lower(${e.email.trim()})`))
        .orderBy(desc(enquiries.createdAt))
        .limit(limit)
    : [];

  const last10 = e.phone?.replace(/\D/g, "").slice(-10);
  const byPhone = last10 && last10.length >= 6
    ? (await db.select(cols).from(enquiries).where(and(ne(enquiries.id, e.id), isNotNull(enquiries.phone))).orderBy(desc(enquiries.createdAt)).limit(2000))
        .filter(r => (r.phone || "").replace(/\D/g, "").slice(-10) === last10)
        .slice(0, limit)
    : [];

  const seen = new Set<number>();
  return [...byEmail, ...byPhone]
    .filter(r => !seen.has(r.id) && seen.add(r.id))
    .sort((a, b) => b.createdAt.getTime() - a.createdAt.getTime())
    .slice(0, limit);
}

/** Replies and quotations staff sent to this enquiry's visitor (email_log keeps the body). */
export async function listEnquiryReplies(enquiryId: number) {
  const db = await requireDb();
  return db
    .select({
      id: emailLog.id,
      kind: emailLog.kind,
      toAddress: emailLog.toAddress,
      subject: emailLog.subject,
      body: emailLog.body,
      ok: emailLog.ok,
      error: emailLog.error,
      createdAt: emailLog.createdAt,
      userId: emailLog.userId,
      userName: users.name,
    })
    .from(emailLog)
    .leftJoin(users, eq(users.id, emailLog.userId))
    .where(and(eq(emailLog.enquiryId, enquiryId), inArray(emailLog.kind, ["enquiry_reply", "quote", "quote_reminder"])))
    .orderBy(desc(emailLog.createdAt))
    .limit(100);
}

/** The emails both ways, oldest first. */
export async function emailThread(enquiryId: number) {
  const db = await requireDb();
  const [sent, received] = await Promise.all([
    listEnquiryReplies(enquiryId),
    db.select().from(inboundEmails).where(eq(inboundEmails.enquiryId, enquiryId)).orderBy(desc(inboundEmails.receivedAt)).limit(100),
  ]);
  return [
    ...sent.map(s => ({ ...s, direction: "out" as const, at: s.createdAt })),
    ...received.map(({ messageId: _messageId, files, body, ...r }) => {
      const text = newText(body);
      return { ...r, direction: "in" as const, at: r.receivedAt, text, full: text === body.trim() ? null : body, files: files.map(f => ({ name: f.name, size: f.size })) };
    }),
  ].sort((a, b) => a.at.getTime() - b.at.getTime());
}

/** The customer's newest email, to answer within the same conversation. */
export async function lastReceived(enquiryId: number) {
  const db = await requireDb();
  const [r] = await db
    .select({ messageId: inboundEmails.messageId, subject: inboundEmails.subject })
    .from(inboundEmails)
    .where(and(eq(inboundEmails.enquiryId, enquiryId), eq(inboundEmails.automatic, false)))
    .orderBy(desc(inboundEmails.receivedAt))
    .limit(1);
  return r;
}

export async function receivedFile(emailId: number, index: number) {
  const db = await requireDb();
  const [r] = await db.select({ files: inboundEmails.files }).from(inboundEmails).where(eq(inboundEmails.id, emailId)).limit(1);
  return r?.files[index];
}

export async function markRepliesSeen(enquiryId: number) {
  const db = await requireDb();
  await db.update(inboundEmails).set({ seenAt: new Date() }).where(and(eq(inboundEmails.enquiryId, enquiryId), isNull(inboundEmails.seenAt)));
}

const hasEmail = (email: string) => sql`lower(trim(${enquiries.email})) = ${email.trim().toLowerCase()}`;
/** Requests a visitor may see themselves: from this website, not job applications. */
const ownRequest = (email: string) => and(hasEmail(email), eq(enquiries.source, "website"), ne(enquiries.kind, "job"));

/** The newest requests sent with an address. */
export async function requestIdsByEmail(email: string, limit = 20): Promise<number[]> {
  const db = await requireDb();
  const rows = await db.select({ id: enquiries.id }).from(enquiries).where(ownRequest(email)).orderBy(desc(enquiries.id)).limit(limit);
  return rows.map(r => r.id);
}

/** An earlier request proved that this address works, so no code is needed again. */
export async function emailKnown(email: string): Promise<boolean> {
  const db = await requireDb();
  const rows = await db.select({ id: enquiries.id }).from(enquiries).where(and(ownRequest(email), eq(enquiries.emailVerified, true))).limit(1);
  return rows.length > 0;
}

/** The visitor typed the code sent to this address: for one request, or all of theirs. Returns how many. */
export async function markEmailVerified(email: string, id?: number): Promise<number> {
  const db = await requireDb();
  const rows = await db
    .update(enquiries)
    .set({ emailVerified: true })
    .where(and(ownRequest(email), id ? eq(enquiries.id, id) : undefined))
    .returning({ id: enquiries.id });
  return rows.length;
}

/** The visitor corrects their address, only while it is unproven. */
export async function correctEmail(id: number, from: string, to: string): Promise<boolean> {
  const db = await requireDb();
  const rows = await db
    .update(enquiries)
    .set({ email: to })
    .where(and(eq(enquiries.id, id), ownRequest(from), eq(enquiries.emailVerified, false)))
    .returning({ id: enquiries.id });
  return rows.length > 0;
}

/** Staff correct a customer's address or confirm it themselves, e.g. after a call. */
export async function setCustomerEmail(id: number, patch: { email?: string; emailVerified: boolean | null }, userId: number) {
  const db = await requireDb();
  const [row] = await db.update(enquiries).set(patch).where(and(eq(enquiries.id, id), ne(enquiries.kind, "job"))).returning({ id: enquiries.id });
  if (!row) return undefined;
  await logActivity({ action: "updated", entityType: "enquiry", entityId: id, userId, changes: patch.email ? { email: patch.email } : { emailVerified: patch.emailVerified } });
  return getEnquiry(id);
}

export async function markEnquirySeen(id: number) {
  const db = await requireDb();
  await db.update(enquiries).set({ seenAt: new Date() }).where(and(eq(enquiries.id, id), isNull(enquiries.seenAt)));
}

/** Delete one enquiry and its CV file. Returns how many rows were removed (0 or 1). */
export async function deleteEnquiry(id: number, userId: number): Promise<number> {
  return (await bulkDeleteEnquiries([id], userId)).count;
}

export async function bulkDeleteEnquiries(ids: number[], userId: number) {
  const db = await requireDb();
  const gone = await db
    .delete(enquiries)
    .where(inArray(enquiries.id, ids))
    .returning({ id: enquiries.id, name: enquiries.name, fileKey: enquiries.fileKey });
  // The CV is personal data: it goes with the enquiry.
  await removeFiles(gone.map(r => r.fileKey));
  // So do the customer's emails and what was attached to them.
  if (gone.length) {
    const mails = await db.delete(inboundEmails).where(inArray(inboundEmails.enquiryId, gone.map(r => r.id))).returning({ files: inboundEmails.files });
    await removeFiles(mails.flatMap(m => m.files.map(f => f.key)));
  }
  await logActivities(gone.map(r => ({ action: "deleted" as const, entityType: "enquiry" as const, entityId: r.id, userId, changes: { name: r.name } })));
  return { count: gone.length };
}
