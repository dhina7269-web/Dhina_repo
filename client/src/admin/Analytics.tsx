import { useMemo, useRef, useState, type KeyboardEvent, type PointerEvent, type ReactNode } from "react";
import { Link, useLocation, useSearch } from "wouter";
import { Download, Eye, FileText, Lightbulb, PackageSearch, Users } from "lucide-react";
import { trpc, type RouterOutputs } from "@/lib/trpc";
import "./analytics.css";

type Report = RouterOutputs["analytics"]["report"];
type Days = Report["days"];
const RANGES: [Days, string][] = [[1, "Today"], [7, "7 days"], [30, "30 days"], [90, "90 days"], [365, "1 year"]];
const WEEKDAYS = ["Mon", "Tue", "Wed", "Thu", "Fri", "Sat", "Sun"];
const DEVICE: Record<string, string> = { phone: "Phone", tablet: "Tablet", computer: "Computer" };

const num = (n: number) => n.toLocaleString("en-IN");
const count = (n: number, one: string, many = `${one}s`) => `${num(n)} ${n === 1 ? one : many}`;
const pct = (part: number, whole: number) => (whole ? `${((part / whole) * 100).toFixed(part && part / whole < 0.1 ? 1 : 0)}%` : "0%");
const hourName = (h: number) => `${h % 12 || 12} ${h < 12 ? "am" : "pm"}`;

/** "2026-12-31T00:00", in the site's own time, for people. */
function pointName(at: string, days: Days) {
  if (days === 1) return hourName(Number(at.slice(11, 13)));
  const day = new Date(`${at.slice(0, 10)}T00:00:00Z`).toLocaleDateString("en-IN", { day: "numeric", month: "short", timeZone: "UTC" });
  return days === 365 ? `Week of ${day}` : day;
}

/** The change from the stretch before, in words as well as colour. */
function Change({ now, past }: { now: number; past?: number }) {
  if (past === undefined || !past) return null;
  const by = Math.round(((now - past) / past) * 100);
  return <span className={`an-change${by > 0 ? " is-up" : by < 0 ? " is-down" : ""}`}>{by === 0 ? "No change" : `${by > 0 ? "▲" : "▼"} ${Math.abs(by)}%`}</span>;
}

/** A round top for the scale, in four even whole steps. */
function scaleTop(max: number) {
  const rough = Math.max(4, max) / 4;
  const p = 10 ** Math.floor(Math.log10(rough));
  return ([1, 2, 2.5, 5, 10].map(m => m * p).find(s => s >= rough && Number.isInteger(s)) ?? Math.ceil(rough)) * 4;
}

function Trend({ report }: { report: Report }) {
  const [metric, setMetric] = useState<"visitors" | "views">("visitors");
  const [at, setAt] = useState<number | null>(null);
  const plot = useRef<HTMLDivElement>(null);
  const { days } = report;
  // Before the counting began there is nothing to show, which is not the same as nobody.
  const began = report.trend.findIndex(t => t.views || t.visitors);
  const trend = days === 1 || began < 0 || !report.since || report.past ? report.trend : report.trend.slice(Math.max(0, Math.min(began, report.trend.length - 7)));
  const word = metric === "visitors" ? "visitor" : "page view";
  const top = scaleTop(Math.max(...trend.map(t => t[metric])));
  const x = (i: number) => (trend.length > 1 ? (i / (trend.length - 1)) * 100 : 50);
  const y = (n: number) => 100 - (n / top) * 100;
  // Hours still to come today are not zero; the line stops at the current one.
  const lastHour = trend.reduce((last, t, i) => (t.views || t.visitors ? i : last), 0);
  const shown = days === 1 ? trend.slice(0, lastHour + 1) : trend;
  const line = shown.map((t, i) => `${i ? "L" : "M"}${x(i)} ${y(t[metric])}`).join("");
  const point = at === null ? null : shown[at];
  const move = (e: PointerEvent) => {
    const r = plot.current!.getBoundingClientRect();
    setAt(Math.max(0, Math.min(shown.length - 1, Math.round(((e.clientX - r.left) / r.width) * (trend.length - 1)))));
  };
  const key = (e: KeyboardEvent) => {
    const step = e.key === "ArrowRight" ? 1 : e.key === "ArrowLeft" ? -1 : 0;
    if (!step) return;
    e.preventDefault();
    setAt(a => Math.max(0, Math.min(shown.length - 1, (a ?? shown.length - 1) + step)));
  };
  const every = Math.ceil(trend.length / 6);
  return (
    <section className="adm-card">
      <div className="adm-card-head">
        <h2>{metric === "visitors" ? "Visitors" : "Page views"} {days === 1 ? "by hour" : days === 365 ? "by week" : "by day"}</h2>
        <div className="an-switch" role="group" aria-label="What the chart shows">
          {(["visitors", "views"] as const).map(m => (
            <button key={m} type="button" aria-pressed={metric === m} onClick={() => setMetric(m)}>{m === "visitors" ? "Visitors" : "Page views"}</button>
          ))}
        </div>
      </div>
      <div className="an-chart">
        <div className="an-y" aria-hidden="true">{[4, 3, 2, 1, 0].map(i => <span key={i}>{num((top / 4) * i)}</span>)}</div>
        <div
          className="an-plot"
          ref={plot}
          tabIndex={0}
          role="img"
          aria-label={`${count(shown.reduce((a, t) => a + t[metric], 0), word)} in all. Use the left and right arrow keys to read each point.`}
          onPointerMove={move}
          onPointerDown={move}
          onPointerLeave={() => setAt(null)}
          onKeyDown={key}
          onBlur={() => setAt(null)}
        >
          <svg viewBox="0 0 100 100" preserveAspectRatio="none" aria-hidden="true">
            {[0, 25, 50, 75, 100].map(g => <line key={g} x1="0" x2="100" y1={g} y2={g} className="an-grid" />)}
            <path d={`${line}L${x(shown.length - 1)} 100L${x(0)} 100Z`} className="an-area" />
            <path d={line} className="an-line" />
          </svg>
          {point && at !== null && (
            <>
              <span className="an-cross" style={{ left: `${x(at)}%` }} />
              <span className="an-dot" style={{ left: `${x(at)}%`, top: `${y(point[metric])}%` }} />
              <div className="an-tip" role="status" style={x(at) > 50 ? { right: `${100 - x(at)}%` } : { left: `${x(at)}%` }}>
                <b>{count(point[metric], word)}</b>
                <span>{pointName(point.at, days)}</span>
              </div>
            </>
          )}
        </div>
        <div className="an-x" aria-hidden="true">
          {trend.map((t, i) => i % every === 0 && <span key={t.at} style={{ left: `${x(i)}%` }}>{pointName(t.at, days).replace("Week of ", "")}</span>)}
        </div>
      </div>
      <details className="an-table">
        <summary>Show as a table</summary>
        <div className="an-scroll">
          <table className="adm-table">
            <thead><tr><th>{days === 1 ? "Hour" : days === 365 ? "Week" : "Day"}</th><th className="adm-num">Visitors</th><th className="adm-num">Page views</th></tr></thead>
            <tbody>{[...shown].reverse().map(t => <tr key={t.at}><td>{pointName(t.at, days)}</td><td className="adm-num">{num(t.visitors)}</td><td className="adm-num">{num(t.views)}</td></tr>)}</tbody>
          </table>
        </div>
      </details>
    </section>
  );
}

/** Rows with a thin bar under each name; the number is always written out. */
function Bars({ rows, whole, empty }: { rows: { key: string; name: ReactNode; n: number; note?: string }[]; whole?: number; empty: string }) {
  if (!rows.length) return <p className="adm-muted">{empty}</p>;
  const max = Math.max(...rows.map(r => r.n), 1);
  return (
    <ul className="an-bars">
      {rows.map(r => (
        <li key={r.key}>
          <span className="an-bar-name">{r.name}{r.note && <small>{r.note}</small>}</span>
          <span className="an-bar-n">{num(r.n)}{whole ? <small>{pct(r.n, whole)}</small> : null}</span>
          <span className="an-bar"><i style={{ width: `${(r.n / (whole || max)) * 100}%` }} /></span>
        </li>
      ))}
    </ul>
  );
}

/** When people visit: darker is busier. */
function Hours({ hours }: { hours: Report["hours"] }) {
  const [on, setOn] = useState<{ day: number; hour: number; visitors: number } | null>(null);
  const at = useMemo(() => new Map(hours.map(h => [`${h.day}-${h.hour}`, h.visitors])), [hours]);
  const max = Math.max(1, ...hours.map(h => h.visitors));
  const best = hours.reduce<Report["hours"][number] | null>((b, h) => (!b || h.visitors > b.visitors ? h : b), null);
  const say = (h: { day: number; hour: number; visitors: number }) => `${WEEKDAYS[h.day - 1]}, ${hourName(h.hour)} to ${hourName((h.hour + 1) % 24)}: ${count(h.visitors, "visitor")}`;
  return (
    <section className="adm-card">
      <h2>When people visit</h2>
      <p>{best ? "A good guide for when to be ready to answer." : "Nothing counted yet."}</p>
      <div className="an-heat" onPointerLeave={() => setOn(null)}>
        {WEEKDAYS.map((name, d) => (
          <div className="an-heat-row" key={name}>
            <span aria-hidden="true">{name}</span>
            {Array.from({ length: 24 }, (_, hour) => {
              const h = { day: d + 1, hour, visitors: at.get(`${d + 1}-${hour}`) ?? 0 };
              return <i key={hour} role="img" aria-label={say(h)} data-level={h.visitors ? Math.ceil((h.visitors / max) * 5) : 0} onPointerEnter={() => setOn(h)} onPointerDown={() => setOn(h)} />;
            })}
          </div>
        ))}
        <div className="an-heat-axis" aria-hidden="true">{[0, 6, 12, 18].map(h => <span key={h}>{hourName(h)}</span>)}</div>
      </div>
      <div className="an-heat-foot">
        <span role="status">{on ? say(on) : best ? `Busiest: ${say(best)}` : ""}</span>
        <span className="an-legend" aria-hidden="true">Fewer {[0, 1, 2, 3, 4, 5].map(l => <i key={l} data-level={l} />)} More</span>
      </div>
    </section>
  );
}

/** A table with a few rows first and the rest on request. */
function More<T>({ rows, first = 10, children }: { rows: T[]; first?: number; children: (rows: T[]) => ReactNode }) {
  const [all, setAll] = useState(false);
  return (
    <>
      {children(all ? rows : rows.slice(0, first))}
      {rows.length > first && <button type="button" className="adm-linklike an-more" onClick={() => setAll(!all)}>{all ? "Show fewer" : `Show all ${rows.length}`}</button>}
    </>
  );
}

function Tabs<K extends string>({ value, set, options, label }: { value: K; set: (k: K) => void; options: [K, string, number][]; label: string }) {
  return (
    <div className="adm-tabs" role="group" aria-label={label}>
      {options.map(([k, name, n]) => <button key={k} type="button" className={value === k ? "on" : ""} aria-pressed={value === k} onClick={() => set(k)}>{name} <span>{n}</span></button>)}
    </div>
  );
}

function ProductInterest({ products }: { products: Report["products"] }) {
  const [tab, setTab] = useState<"viewed" | "asked" | "ignored">("viewed");
  const sets = {
    viewed: products.filter(p => p.viewers),
    asked: products.filter(p => p.requested).sort((a, b) => b.requested - a.requested),
    ignored: products.filter(p => p.viewers && !p.requested && !p.added),
  };
  const rows = sets[tab];
  return (
    <section className="adm-card">
      <h2>Products</h2>
      <p>How many visitors viewed each one, added it to their quote list and requested it.</p>
      <Tabs label="Products shown" value={tab} set={setTab} options={[["viewed", "Most viewed", sets.viewed.length], ["asked", "Most requested", sets.asked.length], ["ignored", "Viewed, never requested", sets.ignored.length]]} />
      {rows.length ? (
        <More key={tab} rows={rows}>
          {shown => (
            <div className="an-scroll">
              <table className="adm-table">
                <thead><tr><th>Product</th><th className="adm-num">Viewed</th><th className="adm-num">Added</th><th className="adm-num">Requested</th></tr></thead>
                <tbody>
                  {shown.map(p => (
                    <tr key={p.path}>
                      <td>
                        <Link href={`/admin/products/${p.id}`}>{p.name}</Link>
                        {(!p.priced || !p.pictured) && <div className="an-lacks">{[!p.priced && "No price", !p.pictured && "No picture"].filter(Boolean).join(" · ")}</div>}
                      </td>
                      <td className="adm-num">{num(p.viewers)}</td>
                      <td className="adm-num">{num(p.added)}</td>
                      <td className="adm-num">{num(p.requested)}</td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
          )}
        </More>
      ) : (
        <p className="adm-muted an-none">No products here for these dates.</p>
      )}
    </section>
  );
}

function Searches({ searches }: { searches: Report["searches"] }) {
  const none = searches.filter(s => !s.results);
  const [tab, setTab] = useState<"none" | "all">(none.length ? "none" : "all");
  const rows = tab === "none" ? none : searches;
  return (
    <section className="adm-card">
      <h2>What people search for</h2>
      <Tabs label="Searches shown" value={tab} set={setTab} options={[["none", "Found nothing", none.length], ["all", "All searches", searches.length]]} />
      {rows.length ? (
        <More key={tab} rows={rows}>
          {shown => (
            <table className="adm-table">
              <thead><tr><th>Search</th><th className="adm-num">Visitors</th><th className="adm-num">Products found</th></tr></thead>
              <tbody>
                {shown.map(s => (
                  <tr key={s.term}>
                    <td><a href={`/products?q=${encodeURIComponent(s.term)}`} target="_blank" rel="noreferrer">{s.term}</a></td>
                    <td className="adm-num">{num(s.visitors)}</td>
                    <td className="adm-num">{num(s.results)}</td>
                  </tr>
                ))}
              </tbody>
            </table>
          )}
        </More>
      ) : (
        <p className="adm-muted an-none">{tab === "none" ? "Every search found something." : "Nobody searched on these dates."}</p>
      )}
    </section>
  );
}

/** The few things in the numbers that someone can act on. */
function advice(r: Report): { key: string; text: ReactNode }[] {
  const out: { key: string; text: ReactNode }[] = [];
  const lost = r.searches.filter(s => !s.results && s.visitors >= 2)[0];
  if (lost) out.push({ key: "search", text: <><b>{lost.visitors} visitors</b> searched for “{lost.term}” and found nothing. Add the product, or put this word in the name of the one you have.</> });
  const cold = r.products.filter(p => p.viewers >= 5 && !p.requested && (!p.priced || !p.pictured))[0];
  if (cold) out.push({ key: "product", text: <><b>{cold.viewers} visitors</b> looked at <Link href={`/admin/products/${cold.id}`}>{cold.name}</Link> and nobody requested it. It has no {[!cold.priced && "price", !cold.pictured && "picture"].filter(Boolean).join(" and no ")}.</> });
  const gone = r.missing.filter(m => m.visitors >= 2)[0];
  if (gone) out.push({ key: "missing", text: <><b>{gone.visitors} visitors</b> opened {gone.path}, which does not exist. An old link points there.</> });
  const good = r.sources.filter(s => s.visitors >= 10 && s.request >= 2).sort((a, b) => b.request / b.visitors - a.request / a.visitors)[0];
  if (good) out.push({ key: "source", text: <>Visitors from <b>{good.source}</b> request the most: {pct(good.request, good.visitors)} of them sent a request.</> });
  return out;
}

/** Cells that a spreadsheet would run as a formula are made plain: visitors choose their own search words. */
const cell = (v: string | number) => {
  const s = typeof v === "string" && /^[=+\-@\t\r]/.test(v) ? `'${v}` : String(v);
  return /[",\r\n]/.test(s) ? `"${s.replace(/"/g, '""')}"` : s;
};
function download(r: Report) {
  const parts: (string | number)[][] = [
    ["Date", "Visitors", "Page views"], ...r.trend.map(t => [t.at.replace("T", " "), t.visitors, t.views]), [],
    ["Product", "Viewed by", "Added to list", "Requested by"], ...r.products.map(p => [p.name ?? p.path, p.viewers, p.added, p.requested]), [],
    ["Search", "Visitors", "Products found"], ...r.searches.map(s => [s.term, s.visitors, s.results]), [],
    ["Came from", "Visitors", "Sent a request"], ...r.sources.map(s => [s.source, s.visitors, s.request]), [],
    ["Page", "Visitors", "Views", "First page"], ...r.pages.map(p => [p.path, p.visitors, p.views, p.landed]),
  ];
  const url = URL.createObjectURL(new Blob(["\uFEFF" + parts.map(row => row.map(cell).join(",")).join("\r\n")], { type: "text/csv" }));
  const a = document.createElement("a");
  a.href = url;
  a.download = `website-visits-${r.days}-days.csv`;
  a.click();
  setTimeout(() => URL.revokeObjectURL(url), 1000);
}

export function Analytics() {
  const [, navigate] = useLocation();
  const asked = Number(new URLSearchParams(useSearch()).get("days"));
  const days = RANGES.find(([d]) => d === asked)?.[0] ?? 30;
  const q = trpc.analytics.report.useQuery({ days }, { placeholderData: prev => prev, refetchInterval: 60_000 });
  const r = q.data;
  const tips = r ? advice(r) : [];
  const stats = r && [
    { icon: Users, n: num(r.now.visitors), label: "Visitors", now: r.now.visitors, past: r.past?.visitors },
    { icon: Eye, n: num(r.now.views), label: "Pages viewed", now: r.now.views, past: r.past?.views },
    { icon: PackageSearch, n: num(r.now.product), label: "Looked at a product", now: r.now.product, past: r.past?.product },
    { icon: FileText, n: num(r.now.request), label: `Sent a request · ${pct(r.now.request, r.now.visitors)} of visitors`, now: r.now.request, past: r.past?.request },
  ];
  return (
    <>
      <div className="adm-head">
        <div>
          <h1>Analytics</h1>
          <p className="adm-muted">
            Who visits the website and what they look for.
            {r && <span className="an-live"><i aria-hidden="true" />{r.live ? `${count(r.live, "visitor")} on the website now` : "Nobody on the website right now"}</span>}
          </p>
        </div>
        <div className="adm-head-actions">
          <button type="button" className="adm-btn adm-btn-ghost" disabled={!r?.now.visitors} onClick={() => r && download(r)}><Download size={16} aria-hidden="true" /> Download for Excel</button>
        </div>
      </div>

      <div className="an-switch an-range" role="group" aria-label="Dates">
        {RANGES.map(([d, name]) => <button key={d} type="button" aria-pressed={days === d} onClick={() => navigate(`/admin/analytics?days=${d}`, { replace: true })}>{name}</button>)}
      </div>

      {q.isError && <p className="adm-card" role="alert">The numbers could not be loaded. Please try again in a moment.</p>}
      {!r && !q.isError && <p className="adm-muted">Loading…</p>}
      {r && stats && (
        <div className={`an-body${q.isPlaceholderData ? " is-old" : ""}`} aria-busy={q.isPlaceholderData}>
          {!r.now.visitors && (
            <section className="adm-card">
              <h2>No visits counted {days === 1 ? "today" : "on these dates"} yet</h2>
              <p>Visits are counted from now on. To try it, open the website in a private window: your own visits are left out while you are signed in here.</p>
            </section>
          )}
          <div className="adm-stats">
            {stats.map(s => (
              <div className="adm-stat" key={s.label}>
                <span className="adm-stat-icon" aria-hidden="true"><s.icon size={20} /></span>
                <span className="adm-stat-n">{s.n}</span>
                <span className="adm-stat-l">{s.label}<Change now={s.now} past={s.past} /></span>
              </div>
            ))}
          </div>
          {r.past && <p className="adm-muted adm-small">Arrows compare with {days === 1 ? "yesterday up to this time" : `the ${days} days before`}.</p>}

          {tips.length > 0 && (
            <section className="adm-card">
              <h2>Worth doing</h2>
              <ul className="an-tips">{tips.map(t => <li key={t.key}><Lightbulb size={18} aria-hidden="true" /><span>{t.text}</span></li>)}</ul>
            </section>
          )}

          <Trend key={days} report={r} />

          <div className="adm-grid-2">
            <section className="adm-card">
              <h2>From visit to request</h2>
              <p>How many visitors get to each step.</p>
              <Bars
                empty="Nothing counted yet."
                whole={r.now.visitors}
                rows={r.now.visitors ? [
                  { key: "v", name: "Visited the website", n: r.now.visitors },
                  { key: "p", name: "Looked at a product", n: r.now.product },
                  { key: "q", name: "Added one to the quote list", n: r.now.quote },
                  { key: "r", name: "Sent a request", n: r.now.request },
                ] : []}
              />
              {r.now.contact > 0 && <p className="adm-muted adm-small an-after">{count(r.now.contact, "visitor")} also pressed the WhatsApp or phone link.</p>}
            </section>
            <section className="adm-card">
              <h2>Where they come from</h2>
              <p>The site or app that led here.</p>
              <More rows={r.sources} first={6}>
                {rows => <Bars empty="Nothing counted yet." rows={rows.map(s => ({ key: s.source, name: s.source, n: s.visitors, note: s.request ? `${count(s.request, "request")} (${pct(s.request, s.visitors)})` : undefined }))} />}
              </More>
            </section>
          </div>

          <ProductInterest products={r.products} />
          <Searches key={`s${r.searches.length ? 1 : 0}`} searches={r.searches} />

          <div className="adm-grid-2">
            <Hours hours={r.hours} />
            <section className="adm-card">
              <h2>Devices and places</h2>
              <Bars empty="Nothing counted yet." whole={r.now.visitors} rows={r.devices.map(d => ({ key: d.name, name: DEVICE[d.name] ?? d.name, n: d.visitors }))} />
              {r.places.length > 0 && (
                <>
                  <h3 className="an-sub">Place <small>from the clock setting of the visitor's device</small></h3>
                  <More rows={r.places} first={5}>{rows => <Bars empty="" whole={r.now.visitors} rows={rows.map(p => ({ key: p.name, name: p.name, n: p.visitors }))} />}</More>
                </>
              )}
            </section>
          </div>

          <div className="adm-grid-2">
            <section className="adm-card">
              <h2>Most visited pages</h2>
              <p>“First page” is how many arrived there.</p>
              <More rows={r.pages} first={8}>
                {rows => rows.length ? (
                  <table className="adm-table">
                    <thead><tr><th>Page</th><th className="adm-num">Visitors</th><th className="adm-num">First page</th></tr></thead>
                    <tbody>{rows.map(p => <tr key={p.path}><td className="an-path">{p.path === "/" ? "Home page" : p.path}</td><td className="adm-num">{num(p.visitors)}</td><td className="adm-num">{num(p.landed)}</td></tr>)}</tbody>
                  </table>
                ) : <p className="adm-muted">Nothing counted yet.</p>}
              </More>
            </section>
            <section className="adm-card">
              <h2>Links that lead nowhere</h2>
              <p>Addresses people opened that do not exist.</p>
              <Bars empty="None on these dates." rows={r.missing.map(m => ({ key: m.path, name: <span className="an-path">{m.path}</span>, n: m.visitors }))} />
            </section>
          </div>

          <p className="adm-muted adm-small an-note">
            {r.since && `Counting since ${new Date(r.since).toLocaleDateString("en-IN", { day: "numeric", month: "long", year: "numeric" })}. `}
            Counted without cookies, so someone who comes back on another day is a new visitor. Search engines, signed-in staff and visitors who ask not to be tracked are left out, so the Enquiries page can show more requests than here. Kept for about a year.
          </p>
        </div>
      )}
    </>
  );
}
