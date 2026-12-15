import { and, desc, eq, like, or, sql, type SQL } from "drizzle-orm";
import { enquiries, type Enquiry, type InsertEnquiry } from "../../drizzle/schema";
import { requireDb } from "../db";

export type EnquiryFilter = {
  kind?: Enquiry["kind"];
  status?: Enquiry["status"];
  q?: string;
};

function where(f: EnquiryFilter): SQL | undefined {
  const parts: SQL[] = [];
  if (f.kind) parts.push(eq(enquiries.kind, f.kind));
  if (f.status) parts.push(eq(enquiries.status, f.status));
  else parts.push(sql`${enquiries.status} <> 'spam'`);
  const q = f.q?.trim();
  if (q) {
    const pat = `%${q.replace(/[\\%_]/g, m => `\\${m}`)}%`;
    parts.push(
      or(
        like(enquiries.name, pat),
        like(enquiries.email, pat),
        like(enquiries.phone, pat),
        like(enquiries.product, pat),
        like(enquiries.message, pat)
      )!
    );
  }
  return parts.length ? and(...parts) : undefined;
}

export async function insertEnquiry(values: InsertEnquiry): Promise<Enquiry> {
  const db = await requireDb();
  const [{ id }] = await db.insert(enquiries).values(values).returning({ id: enquiries.id });
  return (await getEnquiry(id))!;
}

export async function getEnquiry(id: number): Promise<Enquiry | undefined> {
  const db = await requireDb();
  const rows = await db.select().from(enquiries).where(eq(enquiries.id, id)).limit(1);
  return rows[0];
}

export async function listEnquiries(f: EnquiryFilter, page: number, pageSize: number) {
  const db = await requireDb();
  const w = where(f);
  const [rows, [{ total }]] = await Promise.all([
    db.select().from(enquiries).where(w).orderBy(desc(enquiries.createdAt), desc(enquiries.id)).limit(pageSize).offset((page - 1) * pageSize),
    db.select({ total: sql<number>`count(*)` }).from(enquiries).where(w),
  ]);
  return { rows, total: Number(total) };
}

/** All matching enquiries, newest first, for the Excel/CSV export (capped). */
export async function exportEnquiries(f: EnquiryFilter, max = 20000) {
  const db = await requireDb();
  return db.select().from(enquiries).where(where(f)).orderBy(desc(enquiries.createdAt)).limit(max);
}

export async function countByStatus() {
  const db = await requireDb();
  const rows = await db.select({ status: enquiries.status, n: sql<number>`count(*)` }).from(enquiries).groupBy(enquiries.status);
  const out: Record<Enquiry["status"], number> = { new: 0, contacted: 0, closed: 0, spam: 0 };
  for (const r of rows) out[r.status] = Number(r.n);
  return out;
}

export async function updateEnquiry(id: number, patch: Partial<Pick<Enquiry, "status" | "notes">>) {
  const db = await requireDb();
  await db.update(enquiries).set(patch).where(eq(enquiries.id, id));
  return getEnquiry(id);
}
