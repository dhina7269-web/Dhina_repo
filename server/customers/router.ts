import { TRPCError } from "@trpc/server";
import { desc, eq, sql } from "drizzle-orm";
import { z } from "zod";
import { enquiries, quotes } from "../../drizzle/schema";
import { requireDb } from "../db";
import { protectedProcedure, router } from "../_core/trpc";
import { quoteNumber, quoteTotals } from "@shared/quote";

/**
 * Customers are not a table of their own: they are built from enquiries,
 * grouped by email address, or by the last 10 digits of the phone number
 * when there is no email. Job applications and spam are left out.
 */
const phoneKey = (col: unknown) => sql`right(regexp_replace(coalesce(${col}, ''), '\\D', '', 'g'), 10)`;
const enquiryKey = sql`coalesce(nullif(lower(trim(${enquiries.email})), ''), nullif('tel:' || ${phoneKey(enquiries.phone)}, 'tel:'))`;
const quoteKey = sql`coalesce(nullif(lower(trim(${quotes.customerEmail})), ''), nullif('tel:' || ${phoneKey(quotes.customerPhone)}, 'tel:'))`;
const customerEnquiry = sql`${enquiries.kind} <> 'job' and ${enquiries.status} <> 'spam'`;

/** The key for one enquiry's email/phone, matching the SQL above. */
export function customerKeyOf(email: string | null, phone: string | null): string | null {
  const e = (email || "").trim().toLowerCase();
  if (e) return e;
  const digits = (phone || "").replace(/\D/g, "").slice(-10);
  return digits ? `tel:${digits}` : null;
}

const keyInput = z.object({ key: z.string().min(3).max(330) });

export const customersRouter = router({
  list: protectedProcedure
    .input(
      z.object({
        q: z.string().max(200).optional(),
        sort: z.enum(["recent", "oldest", "name", "enquiries", "won"]).default("recent"),
        // open = has an unanswered or unfinished enquiry
        show: z.enum(["all", "open", "quoted", "unquoted", "won"]).default("all"),
        page: z.number().int().min(1).default(1),
      })
    )
    .query(async ({ input }) => {
      const db = await requireDb();
      const pageSize = 40;
      const q = input.q?.trim();
      const pat = q ? `%${q.replace(/[\\%_]/g, m => `\\${m}`)}%` : null;
      const search = pat
        ? sql`and (c.name ilike ${pat} or c.company ilike ${pat} or c.key ilike ${pat} or c.phone ilike ${pat})`
        : sql``;
      const order = {
        recent: sql`c.last_at desc`,
        oldest: sql`c.last_at asc`,
        name: sql`lower(c.name) asc, c.last_at desc`,
        enquiries: sql`c.enquiries desc, c.last_at desc`,
        won: sql`coalesce(qs.won, 0) desc, c.last_at desc`,
      }[input.sort];
      const show = {
        all: sql``,
        open: sql`and c.open > 0`,
        quoted: sql`and coalesce(qs.quotes, 0) > 0`,
        unquoted: sql`and coalesce(qs.quotes, 0) = 0`,
        won: sql`and coalesce(qs.won, 0) > 0`,
      }[input.show];
      const rows = await db.execute<{
        key: string;
        name: string;
        company: string | null;
        email: string | null;
        phone: string | null;
        enquiries: number;
        open: number;
        first_at: string;
        last_at: string;
        quotes: number | null;
        won: number | null;
        total: number;
      }>(sql`
        with c as (
          select ${enquiryKey} as key,
            (array_agg(${enquiries.name} order by ${enquiries.createdAt} desc))[1] as name,
            (array_agg(${enquiries.company} order by ${enquiries.createdAt} desc) filter (where ${enquiries.company} is not null and ${enquiries.company} <> ''))[1] as company,
            (array_agg(${enquiries.email} order by ${enquiries.createdAt} desc) filter (where ${enquiries.email} is not null and ${enquiries.email} <> ''))[1] as email,
            (array_agg(${enquiries.phone} order by ${enquiries.createdAt} desc) filter (where ${enquiries.phone} is not null and ${enquiries.phone} <> ''))[1] as phone,
            count(*)::int as enquiries,
            count(*) filter (where ${enquiries.status} in ('new', 'contacted'))::int as open,
            min(${enquiries.createdAt}) as first_at,
            max(${enquiries.createdAt}) as last_at
          from ${enquiries}
          where ${customerEnquiry} and ${enquiryKey} is not null
          group by 1
        ),
        qs as (
          select ${quoteKey} as key, count(*)::int as quotes, count(*) filter (where ${quotes.status} = 'accepted')::int as won
          from ${quotes} group by 1
        )
        select c.*, qs.quotes, qs.won, count(*) over ()::int as total
        from c left join qs on qs.key = c.key
        where true ${search} ${show}
        order by ${order}
        limit ${pageSize} offset ${(input.page - 1) * pageSize}
      `);
      return {
        rows: rows.map(r => ({
          key: r.key,
          name: r.name,
          company: r.company,
          email: r.email,
          phone: r.phone,
          enquiries: Number(r.enquiries),
          open: Number(r.open),
          firstAt: r.first_at,
          lastAt: r.last_at,
          quotes: Number(r.quotes ?? 0),
          won: Number(r.won ?? 0),
        })),
        total: Number(rows[0]?.total ?? 0),
        pageSize,
      };
    }),

  /** One customer: every enquiry and quote under their email/phone. */
  get: protectedProcedure.input(keyInput).query(async ({ input }) => {
    const db = await requireDb();
    const [list, quoteRows] = await Promise.all([
      db
        .select({
          id: enquiries.id,
          kind: enquiries.kind,
          status: enquiries.status,
          name: enquiries.name,
          company: enquiries.company,
          email: enquiries.email,
          phone: enquiries.phone,
          product: enquiries.product,
          message: enquiries.message,
          source: enquiries.source,
          createdAt: enquiries.createdAt,
        })
        .from(enquiries)
        .where(sql`${customerEnquiry} and ${enquiryKey} = ${input.key}`)
        .orderBy(desc(enquiries.createdAt))
        .limit(500),
      db.select().from(quotes).where(sql`${quoteKey} = ${input.key}`).orderBy(desc(quotes.id)).limit(200),
    ]);
    if (!list.length && !quoteRows.length) throw new TRPCError({ code: "NOT_FOUND", message: "No enquiries or quotes for this customer." });
    const latest = list[0];
    const pick = <K extends "company" | "email" | "phone">(k: K) => list.find(e => e[k])?.[k] ?? null;
    const quoteList = quoteRows.map(q => ({
      id: q.id,
      number: quoteNumber(q.id, q.createdAt),
      status: q.status,
      createdAt: q.createdAt,
      sentAt: q.sentAt,
      total: quoteTotals(q.items, Number(q.gstPct)).total,
      items: q.items.map(i => i.name),
      enquiryId: q.enquiryId,
    }));
    return {
      key: input.key,
      name: latest?.name ?? quoteRows[0].customerName,
      company: pick("company") ?? quoteRows[0]?.customerCompany ?? null,
      email: pick("email") ?? quoteRows[0]?.customerEmail ?? null,
      phone: pick("phone") ?? quoteRows[0]?.customerPhone ?? null,
      enquiries: list,
      quotes: quoteList,
      wonTotal: quoteList.filter(q => q.status === "accepted").reduce((s, q) => s + q.total, 0),
    };
  }),

  /** "3rd enquiry from this customer" on an enquiry page. */
  forEnquiry: protectedProcedure.input(z.object({ id: z.number().int().positive() })).query(async ({ input }) => {
    const db = await requireDb();
    const [e] = await db.select({ email: enquiries.email, phone: enquiries.phone }).from(enquiries).where(eq(enquiries.id, input.id)).limit(1);
    const key = e && customerKeyOf(e.email, e.phone);
    if (!e || !key) return null;
    const [r] = await db
      .select({
        total: sql<number>`count(*)::int`,
        before: sql<number>`count(*) filter (where ${enquiries.id} <= ${input.id})::int`,
      })
      .from(enquiries)
      .where(sql`${customerEnquiry} and ${enquiryKey} = ${key}`);
    const [qs] = await db.select({ n: sql<number>`count(*)::int` }).from(quotes).where(sql`${quoteKey} = ${key}`);
    return { key, total: Number(r?.total ?? 0), nth: Number(r?.before ?? 0), quotes: Number(qs?.n ?? 0) };
  }),
});
