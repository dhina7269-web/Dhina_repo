import { and, desc, eq, gte, inArray, isNotNull, isNull, lt, sql, type SQL } from "drizzle-orm";
import { activityLog, categories, emailLog, enquiries, galleryPhotos, products, publishes, quotes, users } from "../../drizzle/schema";
import {
  alertRecipient,
  exportGalleryPhotos,
  exportHeroSlides,
  exportHomeFeatured,
  exportHomeImages,
  exportJobs,
  exportReviews,
  exportHomeContent,
  getSettings,
  publicSettings,
} from "../content/store";
import { requireDb } from "../db";
import { countNew } from "../enquiries/store";
import { protectedProcedure, router } from "../_core/trpc";
import { countCatalogueDiff, loadCatalogueEntries, type CatalogueEntry } from "../products/catalogue";
import { missingImagesSql, missingPriceSql, weakSeoSql } from "../products/store";
import { quoteTotals } from "@shared/quote";
import { SITE_TZ } from "../time";
import { inboxHealth } from "../inbox/sync";
import { backupHealth } from "../backup/run";
import { cancelledOrder, orderStats } from "../orders/store";

const DAY = 24 * 60 * 60_000;

async function enquiryCounts() {
  const db = await requireDb();
  const dayAgo = new Date(Date.now() - DAY);
  const count = (w?: SQL) =>
    db.select({ n: sql<number>`count(*)` }).from(enquiries).where(w).then(r => Number(r[0].n));
  // Midnight today in the site's time zone, as a timestamptz.
  const startOfToday = sql`(date_trunc('day', now() at time zone ${SITE_TZ}) at time zone ${SITE_TZ})`;
  // Job applications have their own page and number.
  const sales = sql`${enquiries.kind} <> 'job'`;
  const notSpam = and(sales, sql`${enquiries.status} <> 'spam'`);
  const [todayN, weekN, unanswered, unread, overdue, fresh] = await Promise.all([
    count(and(notSpam, sql`${enquiries.createdAt} >= ${startOfToday}`)),
    count(and(notSpam, sql`${enquiries.createdAt} >= ${startOfToday} - interval '6 days'`)),
    count(and(sales, eq(enquiries.status, "new"), lt(enquiries.createdAt, dayAgo))),
    count(and(notSpam, isNull(enquiries.seenAt))),
    count(and(sales, isNotNull(enquiries.followUpDate), lt(enquiries.followUpDate, new Date()), inArray(enquiries.status, ["new", "contacted"]))),
    countNew(),
  ]);
  return { new: fresh.fresh, newJobs: fresh.freshJobs, replies: fresh.replies, cancelled: fresh.cancelled, today: todayN, week: weekN, unansweredOver24h: unanswered, unread, followUpsDue: overdue };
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
        and ${enquiries.kind} <> 'job'
        and ${enquiries.createdAt} >= now() - interval '14 days'
      group by 1
    ) c on c.day = d.day
    order by d.day
  `);
  return rows.map(r => ({ day: r.day, n: Number(r.n) }));
}

/**
 * "Unpublished changes" compares the whole catalogue with the last published
 * snapshot, which is too much work for every dashboard visit. The product
 * part is kept until something it depends on changes: a new publish, or any
 * product, category or gallery row being added, edited or removed. The site
 * content (settings, home page, jobs, reviews) is small and compared each time.
 */
type CatalogueDiff = ReturnType<typeof countCatalogueDiff>;
let pendingCache: { key: string; value: { products: CatalogueDiff; galleryChanged: boolean } | null } | null = null;

/** JSON with object keys sorted, so a jsonb round trip compares equal. */
function canonical(v: unknown): string {
  return JSON.stringify(v, (_k, val) =>
    val && typeof val === "object" && !Array.isArray(val)
      ? Object.fromEntries(Object.entries(val as Record<string, unknown>).sort(([a], [b]) => a.localeCompare(b)))
      : val
  );
}

const CONTENT_SECTIONS = {
  settings: { label: "Site settings", load: async () => publicSettings(await getSettings()) },
  heroSlides: { label: "Home page slides", load: exportHeroSlides },
  homeFeatured: { label: "Home page featured products", load: exportHomeFeatured },
  homeImages: { label: "Home page pictures", load: exportHomeImages },
  homeContent: { label: "Home page (desktop and mobile versions)", load: exportHomeContent },
  jobs: { label: "Jobs", load: exportJobs },
  reviews: { label: "Reviews", load: exportReviews },
} as const;

async function pendingChanges() {
  const db = await requireDb();
  const [latest] = await db
    .select({ id: publishes.id })
    .from(publishes)
    .where(and(isNotNull(publishes.snapshot), inArray(publishes.status, ["success", "rollback"])))
    .orderBy(desc(publishes.id))
    .limit(1);
  if (!latest) return null;
  const [row] = await db.select({ snapshot: publishes.snapshot }).from(publishes).where(eq(publishes.id, latest.id));
  const snapshot = row?.snapshot;
  if (!snapshot?.products) return null;

  const [p] = await db.select({ n: sql<number>`count(*)`, last: sql<string>`max(${products.updatedAt})::text` }).from(products);
  const [c] = await db.select({ n: sql<number>`count(*)`, last: sql<string>`max(${categories.updatedAt})::text` }).from(categories);
  const [g] = await db.select({ n: sql<number>`count(*)`, last: sql<string>`max(${galleryPhotos.updatedAt})::text` }).from(galleryPhotos);
  const key = [latest.id, p.n, p.last, c.n, c.last, g.n, g.last].join("|");
  if (pendingCache?.key !== key) {
    const entries = await loadCatalogueEntries();
    const gallery = await exportGalleryPhotos(entries);
    pendingCache = {
      key,
      value: {
        products: countCatalogueDiff(entries, snapshot.products as CatalogueEntry[]),
        galleryChanged: gallery !== null && canonical(gallery) !== canonical(snapshot.photos ?? []),
      },
    };
  }
  const cached = pendingCache.value!;

  const content: string[] = [];
  for (const [field, section] of Object.entries(CONTENT_SECTIONS)) {
    const published = (snapshot as Record<string, unknown>)[field];
    // Snapshots from before content was published carry no copy to compare.
    if (published === undefined && field !== "homeContent") continue;
    if (canonical(await section.load()) !== canonical(published ?? {})) content.push(section.label);
  }
  if (cached.galleryChanged) content.push("Photos page");
  return { ...cached.products, content };
}

/**
 * Email health for the dashboard: whether alerts can be sent at all and to
 * whom, and the last failure when nothing has been sent since, so a broken
 * SMTP shows up instead of failing silently.
 */
async function emailHealth() {
  const configured = Boolean(process.env.SMTP_HOST);
  const db = await requireDb();
  const dayAgo = new Date(Date.now() - DAY);
  // Same "last 7 days" window as the enquiry stats, in the site's time zone.
  const startOfToday = sql`(date_trunc('day', now() at time zone ${SITE_TZ}) at time zone ${SITE_TZ})`;
  const weekStart = sql`${startOfToday} - interval '6 days'`;
  const [failures, lastOk, sent7d, failed7d, alertTo] = await Promise.all([
    db
      .select({ id: emailLog.id, kind: emailLog.kind, error: emailLog.error, createdAt: emailLog.createdAt })
      .from(emailLog)
      .where(and(eq(emailLog.ok, false), gte(emailLog.createdAt, dayAgo)))
      .orderBy(desc(emailLog.id))
      .limit(1),
    db
      .select({ id: emailLog.id, createdAt: emailLog.createdAt })
      .from(emailLog)
      .where(eq(emailLog.ok, true))
      .orderBy(desc(emailLog.id))
      .limit(1),
    db.select({ n: sql<number>`count(*)` }).from(emailLog).where(and(eq(emailLog.ok, true), gte(emailLog.createdAt, weekStart))),
    db
      .select({ n: sql<number>`count(*)` })
      .from(emailLog)
      .where(and(eq(emailLog.ok, false), gte(emailLog.createdAt, weekStart))),
    alertRecipient(),
  ]);
  const failure = failures[0];
  return {
    configured,
    inbox: await inboxHealth(),
    hasAlertRecipient: Boolean(alertTo),
    lastFailure: failure && failure.id > (lastOk[0]?.id ?? 0) ? failure : null,
    lastSuccessAt: lastOk[0]?.createdAt ?? null,
    weekSent: Number(sent7d[0]?.n ?? 0),
    weekFailed: Number(failed7d[0]?.n ?? 0),
  };
}

/** Where the last 30 days' enquiries came from (spam and job applications left out). */
async function enquirySources() {
  const db = await requireDb();
  const rows = await db
    .select({ source: enquiries.source, kind: enquiries.kind, n: sql<number>`count(*)::int` })
    .from(enquiries)
    .where(and(sql`${enquiries.status} <> 'spam'`, sql`${enquiries.kind} <> 'job'`, sql`${enquiries.createdAt} >= now() - interval '30 days'`))
    .groupBy(enquiries.source, enquiries.kind);
  return rows.map(r => ({ source: r.source, kind: r.kind, count: Number(r.n) }));
}

/** Quotations in the last 30 days: how many went out and what was won. */
async function quoteStats() {
  const db = await requireDb();
  const rows = await db
    .select({ status: quotes.status, items: quotes.items, gstPct: quotes.gstPct, sentAt: quotes.sentAt, updatedAt: quotes.updatedAt, cancelled: cancelledOrder })
    .from(quotes)
    .where(sql`${quotes.createdAt} >= now() - interval '30 days' or ${quotes.status} in ('draft', 'sent')`);
  const recent = (d: Date | null) => d !== null && Date.now() - d.getTime() <= 30 * DAY;
  const won = rows.filter(r => r.status === "accepted" && !r.cancelled && recent(r.updatedAt));
  const value = (r: (typeof rows)[number]) => quoteTotals(r.items, Number(r.gstPct)).total;
  return {
    drafts: rows.filter(r => r.status === "draft").length,
    awaiting: rows.filter(r => r.status === "sent").length,
    awaitingValue: rows.filter(r => r.status === "sent").reduce((s, r) => s + value(r), 0),
    sent30d: rows.filter(r => recent(r.sentAt)).length,
    won30d: won.length,
    wonValue30d: won.reduce((s, r) => s + value(r), 0),
  };
}

export const dashboardRouter = router({
  overview: protectedProcedure.query(async ({ ctx }) => {
    const db = await requireDb();

    const [enquiryStats, trend, topProducts, health, recent, pending, email, sources, sales, backup, orders] = await Promise.all([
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
          weakSeo: sql<number>`count(*) filter (where ${products.hidden} = false and ${weakSeoSql})`,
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
          // Written when the publish finished; older ones have none.
          summary: sql<string | null>`(
            select a."changes"->>'summary' from ${activityLog} a
            where a."entityType" = 'publish' and a."entityId" = "publishes"."id" and a."action" in ('published', 'rollback')
            order by a."id" desc limit 1
          )`,
        })
        .from(publishes)
        .leftJoin(users, eq(users.id, publishes.userId))
        .orderBy(desc(publishes.id))
        .limit(8),
      pendingChanges(),
      emailHealth(),
      enquirySources(),
      quoteStats(),
      ctx.user.role === "admin" ? backupHealth() : null,
      orderStats(),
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
        weakSeo: Number(h?.weakSeo ?? 0),
      },
      sources,
      sales,
      orders,
      pending,
      publishes: recent,
      email,
      backup,
      timeZone: SITE_TZ,
    };
  }),
});
