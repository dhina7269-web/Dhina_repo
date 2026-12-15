import { and, desc, eq, gte, inArray, isNotNull, isNull, lt, sql, type SQL } from "drizzle-orm";
import { categories, emailLog, enquiries, products, publishes, users } from "../../drizzle/schema";
import { requireDb } from "../db";
import { protectedProcedure, router } from "../_core/trpc";
import { countCatalogueDiff, loadCatalogueEntries, type CatalogueEntry } from "../products/catalogue";
import { missingImagesSql, missingPriceSql } from "../products/store";
import { SITE_TZ } from "../time";

const DAY = 24 * 60 * 60_000;

async function enquiryCounts() {
  const db = await requireDb();
  const dayAgo = new Date(Date.now() - DAY);
  const count = (w?: SQL) =>
    db.select({ n: sql<number>`count(*)` }).from(enquiries).where(w).then(r => Number(r[0].n));
  // Midnight today in the site's time zone, as a timestamptz.
  const startOfToday = sql`(date_trunc('day', now() at time zone ${SITE_TZ}) at time zone ${SITE_TZ})`;
  const notSpam = sql`${enquiries.status} <> 'spam'`;
  const [todayN, weekN, unanswered, unread, overdue] = await Promise.all([
    count(and(notSpam, sql`${enquiries.createdAt} >= ${startOfToday}`)),
    count(and(notSpam, sql`${enquiries.createdAt} >= ${startOfToday} - interval '6 days'`)),
    count(and(eq(enquiries.status, "new"), lt(enquiries.createdAt, dayAgo))),
    count(and(notSpam, isNull(enquiries.seenAt))),
    count(and(isNotNull(enquiries.followUpDate), lt(enquiries.followUpDate, new Date()), inArray(enquiries.status, ["new", "contacted"]))),
  ]);
  return { today: todayN, week: weekN, unansweredOver24h: unanswered, unread, followUpsDue: overdue };
}

/** Enquiries per day for the last 14 days, zero-filled, in the site's time zone. */
async function enquiryTrend() {
  const db = await requireDb();
  const rows = await db.execute<{ day: string; n: number }>(sql`
    select to_char(d.day, 'YYYY-MM-DD') as day, coalesce(c.n, 0)::int as n
    from (
      select generate_series(
        (date_trunc('day', now() at time zone ${SITE_TZ}) - interval '13 days')::date,
        date_trunc('day', now() at time zone ${SITE_TZ})::date,
        interval '1 day'
      )::date as day
    ) d
    left join (
      select (${enquiries.createdAt} at time zone ${SITE_TZ})::date as day, count(*)::int as n
      from ${enquiries}
      where ${enquiries.status} <> 'spam'
        and ${enquiries.createdAt} >= now() - interval '14 days'
      group by 1
    ) c on c.day = d.day
    order by d.day
  `);
  return rows.map(r => ({ day: r.day, n: Number(r.n) }));
}

/**
 * "Unpublished changes" compares the whole catalogue with the last published
 * snapshot, which is too much work for every dashboard visit. The result is
 * kept until something it depends on changes: a new publish, or any product
 * or category being added, edited or removed.
 */
let pendingCache: { key: string; value: ReturnType<typeof countCatalogueDiff> | null } | null = null;

async function pendingChanges() {
  const db = await requireDb();
  const [latest] = await db
    .select({ id: publishes.id })
    .from(publishes)
    .where(and(isNotNull(publishes.snapshot), inArray(publishes.status, ["success", "rollback"])))
    .orderBy(desc(publishes.id))
    .limit(1);
  if (!latest) return null;
  const [p] = await db.select({ n: sql<number>`count(*)`, last: sql<string>`max(${products.updatedAt})::text` }).from(products);
  const [c] = await db.select({ n: sql<number>`count(*)`, last: sql<string>`max(${categories.updatedAt})::text` }).from(categories);
  const key = [latest.id, p.n, p.last, c.n, c.last].join("|");
  if (pendingCache?.key === key) return pendingCache.value;
  const [row] = await db.select({ snapshot: publishes.snapshot }).from(publishes).where(eq(publishes.id, latest.id));
  const value = row?.snapshot?.products
    ? countCatalogueDiff(await loadCatalogueEntries(), row.snapshot.products as CatalogueEntry[])
    : null;
  pendingCache = { key, value };
  return value;
}

/**
 * Email health for the dashboard: whether alerts can be sent at all, and the
 * most recent failure so a broken SMTP shows up instead of failing silently.
 */
async function emailHealth() {
  const configured = Boolean(process.env.SMTP_HOST);
  const db = await requireDb();
  const dayAgo = new Date(Date.now() - DAY);
  // Same "last 7 days" window as the enquiry stats, in the site's time zone.
  const startOfToday = sql`(date_trunc('day', now() at time zone ${SITE_TZ}) at time zone ${SITE_TZ})`;
  const weekStart = sql`${startOfToday} - interval '6 days'`;
  const [failures, lastOk, sent7d, failed7d] = await Promise.all([
    db
      .select({ id: emailLog.id, kind: emailLog.kind, error: emailLog.error, createdAt: emailLog.createdAt })
      .from(emailLog)
      .where(and(eq(emailLog.ok, false), gte(emailLog.createdAt, dayAgo)))
      .orderBy(desc(emailLog.id))
      .limit(1),
    db
      .select({ createdAt: emailLog.createdAt })
      .from(emailLog)
      .where(eq(emailLog.ok, true))
      .orderBy(desc(emailLog.id))
      .limit(1),
    db.select({ n: sql<number>`count(*)` }).from(emailLog).where(gte(emailLog.createdAt, weekStart)),
    db
      .select({ n: sql<number>`count(*)` })
      .from(emailLog)
      .where(and(eq(emailLog.ok, false), gte(emailLog.createdAt, weekStart))),
  ]);
  return {
    configured,
    lastFailure: failures[0] ?? null,
    lastSuccessAt: lastOk[0]?.createdAt ?? null,
    weekSent: Number(sent7d[0]?.n ?? 0),
    weekFailed: Number(failed7d[0]?.n ?? 0),
  };
}

export const dashboardRouter = router({
  overview: protectedProcedure.query(async () => {
    const db = await requireDb();

    const [enquiryStats, trend, topProducts, health, recent, pending, email] = await Promise.all([
      enquiryCounts(),
      enquiryTrend(),
      db
        .select({ product: enquiries.product, n: sql<number>`count(*)` })
        .from(enquiries)
        .where(and(eq(enquiries.kind, "quote"), sql`${enquiries.product} is not null and ${enquiries.product} <> ''`))
        .groupBy(enquiries.product)
        .orderBy(desc(sql`count(*)`))
        .limit(5),
      db
        .select({
          total: sql<number>`count(*) filter (where ${products.hidden} = false)`,
          hidden: sql<number>`count(*) filter (where ${products.hidden} = true)`,
          missingImages: sql<number>`count(*) filter (where ${products.hidden} = false and ${missingImagesSql})`,
          missingPrice: sql<number>`count(*) filter (where ${products.hidden} = false and ${missingPriceSql})`,
        })
        .from(products),
      db
        .select({
          id: publishes.id,
          status: publishes.status,
          productCount: publishes.productCount,
          error: publishes.error,
          createdAt: publishes.createdAt,
          finishedAt: publishes.finishedAt,
          hasSnapshot: sql<boolean>`${publishes.snapshot} is not null`,
          userName: users.name,
          userEmail: users.email,
        })
        .from(publishes)
        .leftJoin(users, eq(users.id, publishes.userId))
        .orderBy(desc(publishes.id))
        .limit(8),
      pendingChanges(),
      emailHealth(),
    ]);

    const h = health[0];
    return {
      enquiries: { ...enquiryStats, trend },
      topProducts: topProducts.map(r => ({ product: r.product ?? "", count: Number(r.n) })),
      catalogue: {
        live: Number(h?.total ?? 0),
        hidden: Number(h?.hidden ?? 0),
        missingImages: Number(h?.missingImages ?? 0),
        missingPrice: Number(h?.missingPrice ?? 0),
      },
      pending,
      publishes: recent,
      email,
      timeZone: SITE_TZ,
    };
  }),
});
