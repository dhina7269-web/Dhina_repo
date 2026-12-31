import { desc, eq, inArray, sql } from "drizzle-orm";
import { orderPayments, orders, quotes, type Order } from "../../drizzle/schema";
import { requireDb } from "../db";
import { siteDay } from "../time";
import { quoteTotals } from "@shared/quote";
import { orderNumber, ORDER_STEPS, type OrderStatus, type PublicOrder } from "@shared/order";

type Db = Awaited<ReturnType<typeof requireDb>>;
export type Tx = Parameters<Parameters<Db["transaction"]>[0]>[0];

/** The order of an accepted quote. Asking twice makes one order. */
export async function createOrder(tx: Tx | Db, q: typeof quotes.$inferSelect, extra: { address?: string; createdBy?: number } = {}) {
  await tx
    .insert(orders)
    .values({
      quoteId: q.id,
      // An accepted quote never changes, so neither does this.
      total: String(quoteTotals(q.items, Number(q.gstPct)).total),
      poNumber: q.acceptedPo,
      address: extra.address || null,
      createdBy: extra.createdBy ?? null,
    })
    .onConflictDoNothing({ target: orders.quoteId });
}

const DATE_OF = { packed: "packedAt", dispatched: "dispatchedAt", delivered: "deliveredAt", cancelled: "cancelledAt" } as const;

/** The dates that belong to a move: the new step's own, and none for steps after it. */
export function stepDates(to: OrderStatus, now = new Date()) {
  const dates: Partial<Record<(typeof DATE_OF)[keyof typeof DATE_OF], Date | null>> = {};
  if (to === "cancelled") return { cancelledAt: now };
  dates.cancelledAt = null;
  if (to !== "confirmed") dates[DATE_OF[to]] = now;
  for (const later of ORDER_STEPS.slice(ORDER_STEPS.indexOf(to) + 1)) if (later !== "confirmed") dates[DATE_OF[later]] = null;
  return dates;
}

export function toPublicOrder(o: Order): PublicOrder {
  const dates: PublicOrder["dates"] = { confirmed: o.createdAt.toISOString() };
  for (const [step, column] of Object.entries(DATE_OF) as [keyof typeof DATE_OF, (typeof DATE_OF)[keyof typeof DATE_OF]][]) {
    const at = o[column];
    if (at) dates[step] = at.toISOString();
  }
  return {
    number: orderNumber(o.id, o.createdAt),
    status: o.status,
    dates,
    expectedOn: o.expectedOn,
    courier: o.courier ?? "",
    trackingNo: o.trackingNo ?? "",
    trackingUrl: o.trackingUrl ?? "",
  };
}

export const paidSql = sql<string>`coalesce((select sum(p."amount") from ${orderPayments} p where p."orderId" = "orders"."id"), 0)`;
/** As in balanceOf: less than a rupee is rounding. */
export const unpaidSql = sql`${orders.status} <> 'cancelled' and ${orders.total} - ${paidSql} >= 1`;
export const lateSql = () => sql`${orders.status} not in ('delivered', 'cancelled') and ${orders.expectedOn} < ${siteDay()}`;

/** The order made from any of these quotes, newest first. */
export async function orderOfQuotes(quoteIds: number[]): Promise<{ order: PublicOrder; paid: number } | null> {
  if (!quoteIds.length) return null;
  const db = await requireDb();
  const [row] = await db
    .select({ order: orders, paid: paidSql })
    .from(orders)
    .where(inArray(orders.quoteId, quoteIds))
    // A cancelled one only when there is no other.
    .orderBy(sql`${orders.status} = 'cancelled'`, desc(orders.id))
    .limit(1);
  return row ? { order: toPublicOrder(row.order), paid: Number(row.paid) } : null;
}

/** Numbers for the dashboard. */
export async function orderStats() {
  const db = await requireDb();
  const [r] = await db
    .select({
      toSend: sql<number>`count(*) filter (where ${inArray(orders.status, ["confirmed", "packed"])})::int`,
      onTheWay: sql<number>`count(*) filter (where ${eq(orders.status, "dispatched")})::int`,
      late: sql<number>`count(*) filter (where ${lateSql()})::int`,
      unpaid: sql<number>`count(*) filter (where ${unpaidSql})::int`,
      unpaidValue: sql<string>`coalesce(sum(${orders.total} - ${paidSql}) filter (where ${unpaidSql}), 0)`,
    })
    .from(orders);
  return { toSend: r.toSend, onTheWay: r.onTheWay, late: r.late, unpaid: r.unpaid, unpaidValue: Number(r.unpaidValue) };
}

export const cancelledOrder = sql<boolean>`exists (select 1 from ${orders} o where o."quoteId" = "quotes"."id" and o."status" = 'cancelled')`;
