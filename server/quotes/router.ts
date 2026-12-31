import { TRPCError } from "@trpc/server";
import { and, asc, desc, eq, ilike, isNull, lt, or, sql, type SQL } from "drizzle-orm";
import { z } from "zod";
import { orders, products, quotes, users } from "../../drizzle/schema";
import { requireDb } from "../db";
import { answersTo } from "../inbox/config";
import { adminProcedure, protectedProcedure, router } from "../_core/trpc";
import { logActivity } from "../activity/store";
import { clearCancelled, getEnquiry, updateEnquiry } from "../enquiries/store";
import { mailConfigured, sendMail } from "../enquiries/notify";
import { currentStep, mailStatusChanges } from "../enquiries/statusMail";
import { getSettings } from "../content/store";
import { greetingName, GSTIN_RE, HSN_RE, IFSC_RE, quoteNumber, quoteTotals } from "@shared/quote";
import { quoteUrl } from "../enquiries/status";
import { getQuoteDetails, saveQuoteDetails } from "./details";
import { needsFollowUp } from "./followUp";
import { quoteEmail } from "./email";
import { createOrder } from "../orders/store";
import { orderNumber } from "@shared/order";

const idInput = z.object({ id: z.number().int().positive() });
const status = z.enum(["draft", "sent", "accepted", "lost"]);

const item = z.object({
  productId: z.number().int().positive().optional(),
  name: z.string().trim().min(1).max(300),
  qty: z.number().positive().max(1_000_000),
  unit: z.string().trim().max(40),
  unitPrice: z.number().min(0).max(100_000_000),
  discountPct: z.number().min(0).max(100),
  hsn: z.string().trim().regex(HSN_RE, "An HSN code is 4 to 8 digits.").or(z.literal("")).optional(),
});

const gstin = z.string().trim().toUpperCase().regex(GSTIN_RE, "That GSTIN is not valid: it has 15 letters and digits, e.g. 33ABCDE1234F1Z5.").or(z.literal(""));

const quoteInput = z.object({
  enquiryId: z.number().int().positive().nullable().optional(),
  customerName: z.string().trim().min(1).max(160),
  customerEmail: z.string().trim().toLowerCase().email().max(320).or(z.literal("")).optional(),
  customerPhone: z.string().trim().max(40).optional(),
  customerCompany: z.string().trim().max(200).optional(),
  customerGstin: gstin.optional(),
  items: z.array(item).min(1, "Add at least one item.").max(100),
  gstPct: z.number().min(0).max(100),
  notes: z.string().trim().max(5000).optional(),
  validUntil: z.date().nullable().optional(),
});

const toRow = (input: z.infer<typeof quoteInput>) => ({
  enquiryId: input.enquiryId ?? null,
  customerName: input.customerName,
  customerEmail: input.customerEmail || null,
  customerPhone: input.customerPhone || null,
  customerCompany: input.customerCompany || null,
  customerGstin: input.customerGstin || null,
  items: input.items,
  gstPct: String(input.gstPct),
  notes: input.notes || null,
  validUntil: input.validUntil ?? null,
});

/** Everything on a quotation that comes from the settings, not the quote. */
async function companyInfo() {
  const [s, details] = await Promise.all([getSettings(), getQuoteDetails()]);
  return { phone: s.phone, email: s.email, address: s.address ?? [], details };
}

/** A quote with its number and totals worked out, as the panel shows it. */
function present<T extends typeof quotes.$inferSelect>(q: T) {
  return { ...q, number: quoteNumber(q.id, q.createdAt), gstPct: Number(q.gstPct), totals: quoteTotals(q.items, Number(q.gstPct)) };
}

type OrderRow = { id: number; status: typeof orders.$inferSelect.status; createdAt: Date } | null;
const orderColumns = { id: orders.id, status: orders.status, createdAt: orders.createdAt };
/** The order made from a quote, as the panel links to it. */
const orderLink = (o: OrderRow) => (o ? { id: o.id, status: o.status, number: orderNumber(o.id, o.createdAt) } : null);

async function load(id: number) {
  const db = await requireDb();
  const rows = await db
    .select({ quote: quotes, createdByName: users.name, order: orderColumns })
    .from(quotes)
    .leftJoin(users, eq(users.id, quotes.createdBy))
    .leftJoin(orders, eq(orders.quoteId, quotes.id))
    .where(eq(quotes.id, id))
    .limit(1);
  if (!rows[0]) throw new TRPCError({ code: "NOT_FOUND", message: "Quote not found." });
  const q = rows[0].quote;
  // The customer's own page; a draft has none yet.
  return { ...present(q), createdByName: rows[0].createdByName, order: orderLink(rows[0].order), link: q.status === "draft" ? "" : quoteUrl(q.id) };
}

export const quotesRouter = router({
  /** GSTIN, bank account and usual terms. */
  details: protectedProcedure.query(() => getQuoteDetails()),
  saveDetails: adminProcedure
    .input(
      z.object({
        gstin,
        accountName: z.string().trim().max(160),
        accountNumber: z.string().trim().regex(/^\d{6,20}$/, "The account number has only digits.").or(z.literal("")),
        bankName: z.string().trim().max(120),
        branch: z.string().trim().max(120),
        ifsc: z.string().trim().toUpperCase().regex(IFSC_RE, "That IFSC is not valid: it has 11 characters, e.g. HDFC0001234.").or(z.literal("")),
        terms: z.string().trim().max(5000),
      })
    )
    .mutation(({ ctx, input }) => saveQuoteDetails(input, ctx.user.id)),

  /** Sent quotes with no answer yet, longest waiting first. */
  followUps: protectedProcedure.query(async () => {
    const db = await requireDb();
    const rows = await db
      .select()
      .from(quotes)
      .where(needsFollowUp)
      .orderBy(asc(sql`coalesce(${quotes.lastReminderAt}, ${quotes.sentAt})`))
      .limit(50);
    return rows.map(present);
  }),

  /** Email the quote again with a short reminder on top. */
  remind: protectedProcedure.input(idInput).mutation(async ({ ctx, input }) => {
    if (!mailConfigured()) throw new TRPCError({ code: "PRECONDITION_FAILED", message: "Email is not set up on the server (SMTP_HOST is empty)." });
    const q = await load(input.id);
    if (q.status !== "sent") throw new TRPCError({ code: "BAD_REQUEST", message: "Only a sent quote without an answer can be followed up." });
    if (!q.customerEmail) throw new TRPCError({ code: "BAD_REQUEST", message: "This quote has no email address. Call or WhatsApp the customer instead." });
    if (q.validUntil && q.validUntil < new Date()) throw new TRPCError({ code: "BAD_REQUEST", message: "This quote has expired. Copy it as a new version and send that." });
    const db = await requireDb();
    // Claimed before sending, so two clicks (or two people) send one reminder.
    const claimed = await db
      .update(quotes)
      .set({ lastReminderAt: new Date() })
      .where(and(eq(quotes.id, q.id), eq(quotes.status, "sent"), or(isNull(quotes.lastReminderAt), lt(quotes.lastReminderAt, sql`now() - interval '1 day'`))))
      .returning({ id: quotes.id });
    if (!claimed.length) throw new TRPCError({ code: "BAD_REQUEST", message: "This customer was already reminded in the last 24 hours." });
    const company = await companyInfo();
    const message = [
      `Dear ${greetingName(q.customerName) || "Sir/Madam"},`,
      "We are following up on the quotation below. Do let us know if you would like to go ahead, or if anything needs to change.",
      `Regards,\n${ctx.user.name}\nOPRL Biosciences`,
    ].join("\n\n");
    const mail = quoteEmail({ ...q, gstPct: String(q.gstPct) }, message, company, q.link);
    const ok = await sendMail({
      to: q.customerEmail,
      subject: `Reminder: ${mail.subject}`,
      text: mail.text,
      html: mail.html,
      replyTo: answersTo(company.email),
      kind: "quote_reminder",
      enquiryId: q.enquiryId ?? undefined,
      userId: ctx.user.id,
      keepBody: true,
    });
    if (!ok) {
      await db.update(quotes).set({ lastReminderAt: q.lastReminderAt }).where(eq(quotes.id, q.id));
      throw new TRPCError({ code: "INTERNAL_SERVER_ERROR", message: "The email could not be sent — check the server log for the SMTP error." });
    }
    await logActivity({ action: "updated", entityType: "quote", entityId: q.id, userId: ctx.user.id, changes: { reminderSentTo: q.customerEmail } });
    return { email: q.customerEmail };
  }),

  list: protectedProcedure
    .input(
      z.object({
        enquiryId: z.number().int().positive().optional(),
        status: status.optional(),
        q: z.string().max(200).optional(),
        page: z.number().int().min(1).default(1),
      })
    )
    .query(async ({ input }) => {
      const db = await requireDb();
      const conds: SQL[] = [];
      if (input.enquiryId) conds.push(eq(quotes.enquiryId, input.enquiryId));
      if (input.status) conds.push(eq(quotes.status, input.status));
      const q = input.q?.trim();
      if (q) {
        const pat = `%${q.replace(/[\\%_]/g, m => `\\${m}`)}%`;
        conds.push(or(ilike(quotes.customerName, pat), ilike(quotes.customerCompany, pat), ilike(quotes.customerEmail, pat), sql`${quotes.items}::text ilike ${pat}`)!);
      }
      const where = conds.length ? and(...conds) : undefined;
      const pageSize = 30;
      const [rows, [{ n }]] = await Promise.all([
        db
          .select({ quote: quotes, createdByName: users.name, order: orderColumns })
          .from(quotes)
          .leftJoin(users, eq(users.id, quotes.createdBy))
          .leftJoin(orders, eq(orders.quoteId, quotes.id))
          .where(where)
          .orderBy(desc(quotes.id))
          .limit(pageSize)
          .offset((input.page - 1) * pageSize),
        db.select({ n: sql<number>`count(*)` }).from(quotes).where(where),
      ]);
      return {
        rows: rows.map(r => ({ ...present(r.quote), createdByName: r.createdByName, order: orderLink(r.order) })),
        total: Number(n),
        pageSize,
      };
    }),

  get: protectedProcedure.input(idInput).query(({ input }) => load(input.id)),

  /** Products to add as quote lines, with their listed price parsed by the panel. */
  productSearch: protectedProcedure.input(z.object({ q: z.string().max(200) })).query(async ({ input }) => {
    const q = input.q.trim();
    if (!q) return [];
    const db = await requireDb();
    const pat = `%${q.replace(/[\\%_]/g, m => `\\${m}`)}%`;
    return db
      .select({ id: products.id, name: products.name, price: products.price, unit: products.unit, hsn: products.hsn, availability: products.availability, hidden: products.hidden })
      .from(products)
      .where(ilike(products.name, pat))
      // An exact name first, so a quote request's own product is never cut off by the limit.
      .orderBy(desc(sql`lower(trim(${products.name})) = lower(${q})`), asc(products.position), asc(products.id))
      .limit(12);
  }),

  /** Catalogue products whose names match exactly (ignoring case), for a quote request's list. */
  productsByName: protectedProcedure.input(z.object({ names: z.array(z.string().max(300)).max(25) })).query(async ({ input }) => {
    const names = [...new Set(input.names.map(n => n.trim().toLowerCase()).filter(Boolean))];
    if (!names.length) return [];
    const db = await requireDb();
    return db
      .select({ id: products.id, name: products.name, price: products.price, unit: products.unit, hsn: products.hsn })
      .from(products)
      .where(sql`lower(trim(${products.name})) in (${sql.join(names.map(n => sql`${n}`), sql`, `)})`)
      .orderBy(asc(products.position), asc(products.id));
  }),

  create: protectedProcedure.input(quoteInput).mutation(async ({ ctx, input }) => {
    const db = await requireDb();
    const [row] = await db.insert(quotes).values({ ...toRow(input), createdBy: ctx.user.id }).returning();
    await logActivity({ action: "created", entityType: "quote", entityId: row.id, userId: ctx.user.id, changes: { customer: input.customerName, items: input.items.length, enquiryId: input.enquiryId ?? null } });
    return present(row);
  }),

  /** Only drafts change; a sent quote is a record of what the customer got. */
  update: protectedProcedure.input(quoteInput.extend({ id: z.number().int().positive() })).mutation(async ({ ctx, input }) => {
    const db = await requireDb();
    const current = await load(input.id);
    if (current.status !== "draft") {
      throw new TRPCError({ code: "BAD_REQUEST", message: "This quote has been sent, so it is kept as it was. Copy it to make a new version." });
    }
    const [row] = await db.update(quotes).set(toRow(input)).where(eq(quotes.id, input.id)).returning();
    await logActivity({ action: "updated", entityType: "quote", entityId: input.id, userId: ctx.user.id, changes: { items: input.items.length, total: present(row).totals.total } });
    return present(row);
  }),

  setStatus: protectedProcedure
    .input(z.object({ id: z.number().int().positive(), status: z.enum(["accepted", "lost", "sent"]) }))
    .mutation(async ({ ctx, input }) => {
      const db = await requireDb();
      const current = await load(input.id);
      if (current.order && input.status !== "accepted") throw new TRPCError({ code: "BAD_REQUEST", message: `This quote is order ${current.order.number}. Cancel the order instead.` });
      const before = new Map(current.enquiryId ? [[current.enquiryId, await currentStep(current.enquiryId)]] : []);
      // "sent" here records a quote handed over another way (WhatsApp, print).
      const patch = input.status === "sent" && !current.sentAt ? { status: input.status, sentAt: new Date() } : { status: input.status };
      await db.transaction(async tx => {
        const [row] = await tx.update(quotes).set(patch).where(eq(quotes.id, input.id)).returning();
        if (row && input.status === "accepted") await createOrder(tx, row, { createdBy: ctx.user.id });
      });
      await logActivity({ action: "status_changed", entityType: "quote", entityId: input.id, userId: ctx.user.id, changes: { status: { from: current.status, to: input.status } } });
      // An open or won quote means the customer is back.
      if (input.status !== "lost" && current.enquiryId) await clearCancelled(current.enquiryId);
      if (input.status !== "sent" && current.enquiryId) {
        // Won or lost settles the enquiry too.
        const e = await getEnquiry(current.enquiryId);
        if (e && e.status !== "closed" && e.status !== "spam") await updateEnquiry(e.id, { status: "closed" }, ctx.user.id);
      }
      void mailStatusChanges(before);
      return load(input.id);
    }),

  /** A new draft with the same customer and lines, e.g. a revised offer. */
  duplicate: protectedProcedure.input(idInput).mutation(async ({ ctx, input }) => {
    const db = await requireDb();
    const q = await load(input.id);
    const [row] = await db
      .insert(quotes)
      .values({
        enquiryId: q.enquiryId,
        customerName: q.customerName,
        customerEmail: q.customerEmail,
        customerPhone: q.customerPhone,
        customerCompany: q.customerCompany,
        customerGstin: q.customerGstin,
        copiedFromId: q.id,
        items: q.items,
        gstPct: String(q.gstPct),
        notes: q.notes,
        validUntil: null,
        createdBy: ctx.user.id,
      })
      .returning();
    await logActivity({ action: "created", entityType: "quote", entityId: row.id, userId: ctx.user.id, changes: { copiedFrom: q.number } });
    return present(row);
  }),

  /** Drafts can be deleted by anyone; sent quotes stay as the record. */
  remove: protectedProcedure.input(idInput).mutation(async ({ ctx, input }) => {
    const q = await load(input.id);
    if (q.status !== "draft" && ctx.user.role !== "admin") {
      throw new TRPCError({ code: "FORBIDDEN", message: "Only drafts can be deleted. Mark it lost instead." });
    }
    if (q.order) throw new TRPCError({ code: "BAD_REQUEST", message: `This quote is order ${q.order.number}. Delete the order first.` });
    const db = await requireDb();
    await db.delete(quotes).where(eq(quotes.id, input.id));
    await logActivity({ action: "deleted", entityType: "quote", entityId: input.id, userId: ctx.user.id, changes: { number: q.number, customer: q.customerName } });
    return { success: true } as const;
  }),

  /** Email the quotation to the customer; the enquiry moves on to "contacted". */
  send: protectedProcedure
    .input(z.object({ id: z.number().int().positive(), message: z.string().trim().min(1).max(3000) }))
    .mutation(async ({ ctx, input }) => {
      if (!mailConfigured()) {
        throw new TRPCError({ code: "PRECONDITION_FAILED", message: "Email is not set up on the server (SMTP_HOST is empty). Print it or share it on WhatsApp instead." });
      }
      const q = await load(input.id);
      if (!q.customerEmail) throw new TRPCError({ code: "BAD_REQUEST", message: "Add the customer's email address first." });
      const company = await companyInfo();
      const sentAt = q.sentAt ?? new Date();
      const mail = quoteEmail({ ...q, gstPct: String(q.gstPct), sentAt }, input.message, company, quoteUrl(q.id));
      const ok = await sendMail({
        to: q.customerEmail,
        subject: mail.subject,
        text: mail.text,
        html: mail.html,
        replyTo: answersTo(company.email),
        kind: "quote",
        enquiryId: q.enquiryId ?? undefined,
        userId: ctx.user.id,
        keepBody: true,
      });
      if (!ok) throw new TRPCError({ code: "INTERNAL_SERVER_ERROR", message: "The email could not be sent — check the server log for the SMTP error." });
      const db = await requireDb();
      await db
        .update(quotes)
        // Sending it again also counts as a reminder.
        .set({ status: q.status === "draft" ? "sent" : q.status, sentAt, ...(q.sentAt ? { lastReminderAt: new Date() } : {}) })
        .where(eq(quotes.id, q.id));
      if (q.enquiryId) {
        const e = await getEnquiry(q.enquiryId);
        if (e?.status === "new") await updateEnquiry(e.id, { status: "contacted" }, ctx.user.id);
        else await clearCancelled(q.enquiryId);
      }
      await logActivity({ action: "updated", entityType: "quote", entityId: q.id, userId: ctx.user.id, changes: { sentTo: q.customerEmail, total: q.totals.total } });
      return load(q.id);
    }),
});
