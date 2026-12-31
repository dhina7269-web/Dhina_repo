import { lt, sql, type SQL } from "drizzle-orm";
import { products, siteEvents } from "../../drizzle/schema";
import { requireDb } from "../db";
import { SITE_TZ } from "../time";

export type NewEvent = typeof siteEvents.$inferInsert;

export async function insertEvents(rows: NewEvent[]) {
  const db = await requireDb();
  await db.insert(siteEvents).values(rows);
}

/** A year, and a month more to compare it with. */
const KEEP_DAYS = 400;
let timer: NodeJS.Timeout | null = null;
export function startVisitCleanup() {
  if (timer || !process.env.DATABASE_URL) return;
  const clean = async () => {
    try {
      const db = await requireDb();
      await db.delete(siteEvents).where(lt(siteEvents.createdAt, new Date(Date.now() - KEEP_DAYS * 86_400_000)));
    } catch (e) {
      console.error("[Visits] Clean-up failed:", (e as Error).message);
    }
  };
  timer = setInterval(() => void clean(), 86_400_000);
  timer.unref();
  setTimeout(() => void clean(), 5 * 60_000).unref();
}

export const RANGES = [1, 7, 30, 90, 365] as const;
export type Range = (typeof RANGES)[number];

const e = siteEvents;
const local = sql`(${e.createdAt} at time zone ${sql.raw(`'${SITE_TZ}'`)})`;
const today = sql`date_trunc('day', now() at time zone ${SITE_TZ})`;
/** Different visitors, optionally only those with an event like this. */
const people = (w?: SQL) => (w ? sql`count(distinct ${e.visitor}) filter (where ${w})::int` : sql`count(distinct ${e.visitor})::int`);
const isType = (t: string) => sql`${e.type} = ${t}`;
const isProduct = sql`(${e.type} = 'view' and ${e.path} like '/products/%')`;

/** Everything the Analytics page shows for the last `days` days, today included. */
export async function analyticsReport(days: Range) {
  const db = await requireDb();
  const start = sql`((${today} - make_interval(days => ${days - 1})) at time zone ${SITE_TZ})`;
  const inRange = sql`${e.createdAt} >= ${start}`;
  // The same stretch before it, up to the same time of day, so a day half over is compared fairly.
  const before = sql`(${e.createdAt} >= ${start} - make_interval(days => ${days}) and ${e.createdAt} < now() - make_interval(days => ${days}))`;
  const totals = (w: SQL) =>
    db
      .execute<{ visitors: number; views: number; product: number; quote: number; request: number; searched: number; contact: number }>(sql`
        select ${people()} as visitors, count(*) filter (where ${isType("view")})::int as views,
          ${people(isProduct)} as product, ${people(isType("quote"))} as quote, ${people(isType("request"))} as request,
          ${people(isType("search"))} as searched, ${people(sql`${e.type} in ('whatsapp', 'call')`)} as contact
        from ${e} where ${w}`)
      .then(r => r[0]);
  // One point an hour for today, a day for up to 90 days, a week for a year.
  const unit = sql.raw(days === 1 ? "'hour'" : days > 90 ? "'week'" : "'day'");
  const step = sql.raw(days === 1 ? "interval '1 hour'" : days > 90 ? "interval '1 week'" : "interval '1 day'");
  const until = days === 1 ? sql`${today} + interval '23 hours'` : today;

  const [now, past, trend, sources, productRows, searches, pages, devices, places, hours, missing, live, first] = await Promise.all([
    totals(inRange),
    totals(before),
    db.execute<{ at: string; visitors: number; views: number }>(sql`
      select to_char(s.at, 'YYYY-MM-DD"T"HH24:MI') as at, coalesce(c.visitors, 0)::int as visitors, coalesce(c.views, 0)::int as views
      from generate_series(date_trunc(${unit}, ${today} - make_interval(days => ${days - 1})), ${until}, ${step}) as s(at)
      left join (
        select date_trunc(${unit}, ${local}) as at, ${people()} as visitors, count(*) filter (where ${isType("view")})::int as views
        from ${e} where ${inRange} group by 1
      ) c on c.at = s.at order by s.at`),
    db.execute<{ source: string; visitors: number; product: number; request: number }>(sql`
      select coalesce(f.source, 'Direct') as source, count(*)::int as visitors, count(*) filter (where f.product)::int as product, count(*) filter (where f.request)::int as request
      from (
        select (array_agg(${e.source} order by ${e.id}) filter (where ${e.source} is not null))[1] as source,
          bool_or(${isProduct}) as product, bool_or(${isType("request")}) as request
        from ${e} where ${inRange} group by ${e.visitor}
      ) f group by 1 order by 2 desc, 1 limit 30`),
    db.execute<{ path: string; id: number | null; name: string | null; priced: boolean; pictured: boolean; viewers: number; added: number; requested: number }>(sql`
      select v.path, p.id, p.name, coalesce(btrim(p.price), '') <> '' as priced,
        (coalesce(p."mainImage", '') <> '' or coalesce(jsonb_array_length(p.images), 0) > 0) as pictured, v.viewers, v.added, v.requested
      from (
        select ${e.path} as path, ${people(isType("view"))} as viewers, ${people(isType("quote"))} as added, ${people(isType("request"))} as requested
        from ${e} where ${inRange} and ${e.path} like '/products/%'
          and ${e.type} in ('view', 'quote', 'request') group by 1
      ) v join ${products} p on '/products/' || p.slug = v.path
      order by v.viewers desc, v.requested desc, p.name limit 200`),
    db.execute<{ term: string; visitors: number; results: number }>(sql`
      select ${e.term} as term, ${people()} as visitors, (array_agg(${e.results} order by ${e.id} desc))[1]::int as results
      from ${e} where ${inRange} and ${isType("search")} group by 1 order by 2 desc, 1 limit 200`),
    db.execute<{ path: string; visitors: number; views: number; landed: number }>(sql`
      select x.path, count(distinct x.visitor)::int as visitors, count(*)::int as views, count(*) filter (where x.n = 1)::int as landed
      from (
        select ${e.path} as path, ${e.visitor} as visitor, row_number() over (partition by ${e.visitor} order by ${e.id}) as n
        from ${e} where ${inRange} and ${isType("view")}
      ) x group by 1 order by 2 desc, 1 limit 15`),
    db.execute<{ name: string; visitors: number }>(sql`
      select ${e.device} as name, ${people()} as visitors from ${e} where ${inRange} group by 1 order by 2 desc`),
    db.execute<{ name: string; visitors: number }>(sql`
      select ${e.place} as name, ${people()} as visitors from ${e} where ${inRange} and ${e.place} is not null group by 1 order by 2 desc, 1 limit 10`),
    db.execute<{ day: number; hour: number; visitors: number }>(sql`
      select extract(isodow from ${local})::int as day, extract(hour from ${local})::int as hour, ${people()} as visitors
      from ${e} where ${inRange} group by 1, 2`),
    db.execute<{ path: string; visitors: number }>(sql`
      select ${e.path} as path, ${people()} as visitors from ${e} where ${inRange} and ${isType("missing")} group by 1 order by 2 desc, 1 limit 15`),
    db.execute<{ n: number }>(sql`select ${people()} as n from ${e} where ${e.createdAt} >= now() - interval '5 minutes'`),
    db.execute<{ at: Date | null }>(sql`select min(${e.createdAt}) as at from ${e}`),
  ]);
  const since = first[0]?.at ? new Date(first[0].at) : null;
  return {
    days,
    live: live[0].n,
    since,
    now,
    // Nothing to compare with while the counting is younger than that.
    past: since && since.getTime() <= Date.now() - (2 * days - 1) * 86_400_000 ? past : null,
    trend: [...trend],
    sources: [...sources],
    products: [...productRows],
    searches: [...searches],
    pages: [...pages],
    devices: [...devices],
    places: [...places],
    hours: [...hours],
    missing: [...missing],
  };
}
