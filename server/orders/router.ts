import { TRPCError } from "@trpc/server";
import { and, asc, desc, eq, ilike, inArray, or, sql, type SQL } from "drizzle-orm";
import { z } from "zod";
import { orderPayments, orders, quotes, users } from "../../drizzle/schema";
import { logActivity } from "../activity/store";
import { adminProcedure, protectedProcedure, router } from "../_core/trpc";
import { requireDb } from "../db";
import { mailConfigured } from "../enquiries/notify";
import { quoteUrl } from "../enquiries/status";
import { siteDay } from "../time";
import { formatInr, quoteNumber } from "@shared/quote";
import { balanceOf, ORDER_LABEL, ORDER_STATUSES, orderNumber, PAYMENT_METHODS } from "@shared/order";
import { sendOrderEmail } from "./mail";
import { lateSql, paidSql, stepDates, toPublicOrder, unpaidSql } from "./store";

const idInput = z.object({ id: z.number().int().positive() });
const status = z.enum(ORDER_STATUSES);
const day = z.string().date();
const text = (max: number) => z.string().trim().max(max);
/** Shown to customers as a link, so nothing but a web address. */
export const webAddress = text(500).refine(v => v === "" || (/^https?:\/\//i.test(v) && URL.canParse(v)), "The tracking link must start with https://");

type Row = { order: typeof orders.$inferSelect; quote: typeof quotes.$inferSelect; paid: string };
function present({ order: o, quote: q, paid }: Row) {
  const total = Number(o.total);
  return {
    ...o,
    number: orderNumber(o.id, o.createdAt),
    total,
    paid: Number(paid),
    balance: balanceOf(total, Number(paid)),
    late: Boolean(o.expectedOn && o.expectedOn < siteDay() && o.status !== "delivered" && o.status !== "cancelled"),
    quoteNumber: quoteNumber(q.id, q.createdAt),
    enquiryId: q.enquiryId,
    customerName: q.customerName,
    customerCompany: q.customerCompany,
    customerEmail: q.customerEmail,
    customerPhone: q.customerPhone,
    items: q.items,
    acceptedNote: q.acceptedNote,
  };
}

const columns = { order: orders, quote: quotes, paid: paidSql };

async function load(id: number) {
  const db = await requireDb();
  const [row] = await db.select(columns).from(orders).innerJoin(quotes, eq(quotes.id, orders.quoteId)).where(eq(orders.id, id));
  if (!row) throw new TRPCError({ code: "NOT_FOUND", message: "Order not found." });
  const payments = await db
    .select({ id: orderPayments.id, amount: orderPayments.amount, receivedOn: orderPayments.receivedOn, method: orderPayments.method, reference: orderPayments.reference, by: users.name })
    .from(orderPayments)
    .leftJoin(users, eq(users.id, orderPayments.createdBy))
    .where(eq(orderPayments.orderId, id))
    .orderBy(asc(orderPayments.receivedOn), asc(orderPayments.id));
  return { ...present(row), link: quoteUrl(row.quote.id), canEmail: mailConfigured() && Boolean(row.quote.customerEmail), payments: payments.map(p => ({ ...p, amount: Number(p.amount) })) };
}
type Loaded = Awaited<ReturnType<typeof load>>;

/** Email the customer; the order itself is saved already, so a failure is only reported. */
async function tell(o: Loaded, userId: number): Promise<boolean> {
  return sendOrderEmail(toPublicOrder({ ...o, total: String(o.total) }), { ...o, id: o.quoteId }, userId);
}

const VIEWS = {
  open: () => inArray(orders.status, ["confirmed", "packed", "dispatched"]),
  tosend: () => inArray(orders.status, ["confirmed", "packed"]),
  dispatched: () => eq(orders.status, "dispatched"),
  late: () => lateSql(),
  unpaid: () => unpaidSql,
  delivered: () => eq(orders.status, "delivered"),
  cancelled: () => eq(orders.status, "cancelled"),
  all: () => undefined,
} satisfies Record<string, () => SQL | undefined>;

export const ordersRouter = router({
  list: protectedProcedure
    .input(z.object({ view: z.enum(Object.keys(VIEWS) as [keyof typeof VIEWS]).default("open"), q: z.string().max(200).optional(), page: z.number().int().min(1).default(1) }))
    .query(async ({ input }) => {
      const db = await requireDb();
      const conds: (SQL | undefined)[] = [VIEWS[input.view]()];
      const q = input.q?.trim();
      if (q) {
        const pat = `%${q.replace(/[\\%_]/g, m => `\\${m}`)}%`;
        const no = /^O-\d{4}-0*(\d{1,9})$/i.exec(q);
        conds.push(
          or(
            ilike(quotes.customerName, pat), ilike(quotes.customerCompany, pat), ilike(quotes.customerEmail, pat), ilike(orders.poNumber, pat),
            ilike(orders.trackingNo, pat), sql`${quotes.items}::text ilike ${pat}`, no ? eq(orders.id, Number(no[1])) : undefined
          )
        );
      }
      const where = and(...conds);
      const pageSize = 30;
      const [rows, [{ n }]] = await Promise.all([
        db.select(columns).from(orders).innerJoin(quotes, eq(quotes.id, orders.quoteId)).where(where).orderBy(desc(orders.id)).limit(pageSize).offset((input.page - 1) * pageSize),
        db.select({ n: sql<number>`count(*)::int` }).from(orders).innerJoin(quotes, eq(quotes.id, orders.quoteId)).where(where),
      ]);
      return { rows: rows.map(present), total: n, pageSize };
    }),

  get: protectedProcedure.input(idInput).query(({ input }) => load(input.id)),

  /** `from` is what the person saw: two people cannot move the same order twice. */
  move: protectedProcedure.input(z.object({ id: idInput.shape.id, from: status, to: status, email: z.boolean() })).mutation(async ({ ctx, input }) => {
    const db = await requireDb();
    if (input.from === input.to) throw new TRPCError({ code: "BAD_REQUEST", message: "The order is at this step already." });
    const moved = await db
      .update(orders)
      .set({ status: input.to, ...stepDates(input.to) })
      .where(and(eq(orders.id, input.id), eq(orders.status, input.from)))
      .returning({ id: orders.id });
    const o = await load(input.id);
    if (!moved.length) throw new TRPCError({ code: "CONFLICT", message: `Someone else has changed this order: it is now “${ORDER_LABEL[o.status]}”.` });
    await logActivity({ action: "status_changed", entityType: "order", entityId: o.id, userId: ctx.user.id, changes: { status: { from: input.from, to: input.to } } });
    return { order: o, emailed: input.email ? await tell(o, ctx.user.id) : null };
  }),

  /** The email for the step it is at, e.g. once the tracking number is known. */
  email: protectedProcedure.input(idInput).mutation(async ({ ctx, input }) => {
    const o = await load(input.id);
    if (!o.canEmail) throw new TRPCError({ code: "PRECONDITION_FAILED", message: o.customerEmail ? "Email is not set up on the server." : "This customer has no email address." });
    if (!(await tell(o, ctx.user.id))) throw new TRPCError({ code: "INTERNAL_SERVER_ERROR", message: "The email could not be sent. The reason is in the server log." });
    return { email: o.customerEmail! };
  }),

  save: protectedProcedure
    .input(
      z.object({
        id: idInput.shape.id, expectedOn: day.nullable(), courier: text(120), trackingNo: text(120), trackingUrl: webAddress, poNumber: text(80), address: text(1000), notes: text(5000),
      })
    )
    .mutation(async ({ ctx, input }) => {
      const before = await load(input.id);
      const { id, expectedOn, ...texts } = input;
      const patch = { expectedOn, ...(Object.fromEntries(Object.entries(texts).map(([k, v]) => [k, v || null])) as Record<keyof typeof texts, string | null>) };
      const changes: Record<string, unknown> = {};
      for (const k of Object.keys(patch) as (keyof typeof patch)[])
        if ((before[k] ?? null) !== patch[k]) changes[k] = k === "notes" || k === "address" ? "changed" : { from: before[k], to: patch[k] };
      if (Object.keys(changes).length) {
        const db = await requireDb();
        await db.update(orders).set(patch).where(eq(orders.id, id));
        await logActivity({ action: "updated", entityType: "order", entityId: id, userId: ctx.user.id, changes });
      }
      return load(id);
    }),

  addPayment: protectedProcedure
    .input(z.object({ id: idInput.shape.id, amount: z.number().positive().max(1_000_000_000).multipleOf(0.01), receivedOn: day, method: z.enum(PAYMENT_METHODS), reference: text(120) }))
    .mutation(async ({ ctx, input }) => {
      if (input.receivedOn > siteDay()) throw new TRPCError({ code: "BAD_REQUEST", message: "The payment date is in the future." });
      const db = await requireDb();
      await db.transaction(async tx => {
        // Locked, so a double click cannot enter the same payment past the balance.
        const [o] = await tx.select({ total: orders.total }).from(orders).where(eq(orders.id, input.id)).for("update");
        if (!o) throw new TRPCError({ code: "NOT_FOUND", message: "Order not found." });
        const [{ paid }] = await tx.select({ paid: sql<string>`coalesce(sum(${orderPayments.amount}), 0)` }).from(orderPayments).where(eq(orderPayments.orderId, input.id));
        const left = Math.round((Number(o.total) - Number(paid)) * 100) / 100;
        // Customers round up to the next rupee.
        if (input.amount >= left + 1) throw new TRPCError({ code: "BAD_REQUEST", message: `That is more than the balance of ${formatInr(Math.max(0, left))}.` });
        await tx.insert(orderPayments).values({ orderId: input.id, amount: String(input.amount), receivedOn: input.receivedOn, method: input.method, reference: input.reference || null, createdBy: ctx.user.id });
      });
      await logActivity({ action: "updated", entityType: "order", entityId: input.id, userId: ctx.user.id, changes: { paymentAdded: formatInr(input.amount), method: input.method } });
      return load(input.id);
    }),

  removePayment: protectedProcedure.input(z.object({ id: idInput.shape.id, paymentId: z.number().int().positive() })).mutation(async ({ ctx, input }) => {
    const db = await requireDb();
    const [p] = await db.delete(orderPayments).where(and(eq(orderPayments.id, input.paymentId), eq(orderPayments.orderId, input.id))).returning();
    if (p) await logActivity({ action: "updated", entityType: "order", entityId: input.id, userId: ctx.user.id, changes: { paymentRemoved: formatInr(Number(p.amount)), method: p.method, receivedOn: p.receivedOn, reference: p.reference } });
    return load(input.id);
  }),

  /** For tests and mistakes; a real order that falls through is cancelled instead. */
  remove: adminProcedure.input(idInput).mutation(async ({ ctx, input }) => {
    const o = await load(input.id);
    const db = await requireDb();
    // Its payments go with it.
    await db.delete(orders).where(eq(orders.id, o.id));
    await logActivity({ action: "deleted", entityType: "order", entityId: o.id, userId: ctx.user.id, changes: { number: o.number, customer: o.customerName, paid: o.paid } });
    return { quoteId: o.quoteId };
  }),
});
