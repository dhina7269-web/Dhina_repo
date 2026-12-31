import { Fragment, useState, type ReactNode } from "react";
import { Link } from "wouter";
import { trpc, type RouterOutputs } from "@/lib/trpc";
import {
  AlarmClock, ArrowUpRight, Briefcase, CalendarDays, CalendarRange, CircleX, FilePen, Hourglass, Inbox, MailOpen, Package, Send, Trophy, TimerReset, Truck, Wallet, type LucideIcon,
} from "lucide-react";
import { PublishProgress, usePublishJob } from "./publishing";
import { QuoteFollowUps } from "./Quotes";
import { useUi } from "./ui";

function when(d: Date | string | null) {
  return d ? new Date(d).toLocaleString("en-IN", { dateStyle: "medium", timeStyle: "short" }) : "—";
}

const PUBLISH_LABEL: Record<string, string> = {
  running: "Running…",
  success: "Published",
  failed: "Failed",
  rollback: "Rolled back",
};

const PUBLISH_CLASS: Record<string, string> = { running: "s-contacted", success: "s-closed", failed: "s-bad", rollback: "s-new" };

/** Tiny CSS bar chart: one bar per day, height scaled to the busiest day. */
function EnquiryTrend({ trend }: { trend: { day: string; n: number }[] }) {
  const max = Math.max(1, ...trend.map(t => t.n));
  const total = trend.reduce((a, t) => a + t.n, 0);
  return (
    <>
      <div className="adm-trend" role="img" aria-label={`${total} enquiries in the last 14 days`}>
        {trend.map(t => (
          <div key={t.day} className="adm-trend-col" title={`${t.day}: ${t.n} ${t.n === 1 ? "enquiry" : "enquiries"}`}>
            {t.n > 0 && <span className="adm-trend-n" aria-hidden="true">{t.n}</span>}
            <div className={`adm-trend-bar${t.n ? "" : " is-zero"}`} style={{ height: `${Math.max(t.n ? 6 : 2, (t.n / max) * 82)}%` }} />
          </div>
        ))}
      </div>
      <div className="adm-trend-axis">
        <span>{trend[0]?.day.slice(5).split("-").reverse().join("/")}</span>
        <span>{trend[trend.length - 1]?.day.slice(5).split("-").reverse().join("/")}</span>
      </div>
      <p className="adm-muted adm-small">{total} {total === 1 ? "enquiry" : "enquiries"} in the last 14 days (spam excluded)</p>
    </>
  );
}

function Stat({ n, label, href, warn, ok, icon: Icon }: {
  n: number; label: string; href?: string; warn?: boolean; ok?: boolean; icon?: LucideIcon;
}) {
  const tone = warn && n > 0 ? " is-warn" : ok && n > 0 ? " is-ok" : "";
  const body: ReactNode = (
    <>
      {Icon && <span className="adm-stat-icon" aria-hidden="true"><Icon size={18} strokeWidth={2} /></span>}
      <span className={`adm-stat-n${warn && n > 0 ? " adm-stat-warn" : ""}`}>{n}</span>
      <span className="adm-stat-l">{label}</span>
      {href && <ArrowUpRight className="adm-stat-go" size={16} aria-hidden="true" />}
    </>
  );
  return <div className={`adm-stat${tone}`}>{href ? <Link href={href} className="adm-stat-link">{body}</Link> : body}</div>;
}

function greeting() {
  const h = new Date().getHours();
  return h < 12 ? "Good morning" : h < 17 ? "Good afternoon" : "Good evening";
}

const inr = (n: number) => "Rs " + Math.round(n).toLocaleString("en-IN");
const SOURCE_NAME: Record<string, string> = { website: "Website", indiamart: "IndiaMART" };
const KIND_NAME: Record<string, string> = { quote: "quote requests", contact: "contact messages" };

/** Enquiries by channel and type, as bars, so it's clear what brings work in. */
function SourceBreakdown({ rows }: { rows: { source: string; kind: string; count: number }[] }) {
  if (!rows.length) return <p className="adm-muted">No enquiries in the last 30 days.</p>;
  const bySource = new Map<string, { total: number; kinds: string[] }>();
  for (const r of rows) {
    const e = bySource.get(r.source) ?? { total: 0, kinds: [] };
    e.total += r.count;
    e.kinds.push(`${r.count} ${KIND_NAME[r.kind] ?? r.kind}`);
    bySource.set(r.source, e);
  }
  const all = [...bySource.values()].reduce((s, e) => s + e.total, 0);
  return (
    <table className="adm-table">
      <tbody>
        {[...bySource.entries()]
          .sort((a, b) => b[1].total - a[1].total)
          .map(([source, e]) => (
            <tr key={source}>
              <td style={{ width: "40%" }}>
                {SOURCE_NAME[source] ?? source}
                <div className="adm-muted adm-small">{e.kinds.join(", ")}</div>
              </td>
              <td>
                <div className="adm-meter" aria-hidden="true"><span style={{ width: `${Math.round((e.total / all) * 100)}%` }} /></div>
              </td>
              <td className="adm-num">{e.total} · {Math.round((e.total / all) * 100)}%</td>
            </tr>
          ))}
      </tbody>
    </table>
  );
}

const KIND_TEXT = { changed: "Edited", added: "New on the site", removed: "Removed or disabled" } as const;

type Changes = NonNullable<RouterOutputs["products"]["pendingChanges"]>;

/** Every change of a publish: products in a table, then the website sections. */
function ChangeList({ changes }: { changes: Changes }) {
  const { products, content } = changes;
  if (!products.length && !content.length) return <p className="adm-muted adm-small">Nothing on the website changed in this publish.</p>;
  return (
    <div className="adm-changes">
      {products.length > 0 && (
        <div className="adm-changes-scroll">
          <table className="adm-table">
            <thead>
              <tr><th>Product</th><th>Change</th><th>What</th></tr>
            </thead>
            <tbody>
              {products.map((c, i) => (
                <tr key={`${c.id}-${i}`}>
                  <td>{c.id && c.kind !== "removed" ? <Link href={`/admin/products/${c.id}`}>{c.name}</Link> : c.name}</td>
                  <td className="adm-small">{KIND_TEXT[c.kind]}</td>
                  <td className="adm-small">
                    {c.price ? <b>Price {c.price.from || "—"} → {c.price.to || "—"}</b> : null}
                    {c.price && c.fields.length > 1 ? " · " : ""}
                    {c.fields.filter(f => f !== "price").join(", ")}
                  </td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      )}
      {content.map(s => (
        <div key={s.section}>
          <b>{s.section}</b>
          <ul>
            {s.changes.slice(0, 40).map((line, i) => <li key={i}>{line}</li>)}
            {s.changes.length > 40 && <li>and {s.changes.length - 40} more</li>}
          </ul>
        </div>
      ))}
    </div>
  );
}

/** One past publish, opened from the history. */
function PublishDetails({ id }: { id: number }) {
  const q = trpc.products.publishChanges.useQuery({ id }, { staleTime: Infinity, retry: false });
  if (q.isLoading) return <p className="adm-muted adm-small">Comparing with the version before it…</p>;
  if (q.error) return <p className="adm-error">{q.error.message}</p>;
  if (!q.data) return <p className="adm-muted adm-small">The copies needed to compare this version are no longer kept (only the newest 15 are).</p>;
  if (q.data.first) return <p className="adm-muted adm-small">This was the first publish from the admin panel, so there is no earlier version to compare it with.</p>;
  return <ChangeList changes={q.data} />;
}

/** The products and sections the next publish will change, opened on demand. */
function PendingList() {
  const [open, setOpen] = useState(false);
  const q = trpc.products.pendingChanges.useQuery(undefined, { enabled: open });
  return (
    <div style={{ margin: "8px 0 12px" }}>
      <button type="button" className="adm-linklike" onClick={() => setOpen(o => !o)} aria-expanded={open}>
        {open ? "Hide the list" : "See what will change"}
      </button>
      {open && q.isLoading && <p className="adm-muted adm-small">Comparing with the live site…</p>}
      {open && q.data && (
        <div style={{ marginTop: 8 }}><ChangeList changes={q.data} /></div>
      )}
    </div>
  );
}

export default function Dashboard() {
  const overview = trpc.dashboard.overview.useQuery(undefined, { retry: false, refetchInterval: 60_000 });
  const me = trpc.auth.me.useQuery(undefined, { retry: false });
  const isAdmin = me.data?.role === "admin";
  const { confirm } = useUi();
  const job = usePublishJob();
  const [openPublish, setOpenPublish] = useState<number | null>(null);

  async function onPublish(productCount: number | null, content: string[]) {
    const parts = [
      productCount ? `${productCount} product change${productCount === 1 ? "" : "s"}` : "",
      content.length ? `changes to ${content.join(", ")}` : "",
    ].filter(Boolean);
    const ok = await confirm({
      title: "Publish changes?",
      body:
        productCount === null
          ? "The site is rebuilt from the products and content in the admin panel. It takes about a minute; the live site keeps working meanwhile."
          : `${parts.join(" and ")} will go live. It takes about a minute; the live site keeps working meanwhile.`,
      confirmLabel: "Publish",
    });
    if (ok) job.publish();
  }

  async function onRollback(id: number, status: string) {
    const ok = await confirm({
      title: `Roll back to version #${id}?`,
      body: (
        <>
          <p style={{ marginTop: 0 }}>
            The site goes back to the products as they were in that {PUBLISH_LABEL[status]?.toLowerCase() ?? status}.
          </p>
          <p style={{ marginBottom: 0 }}>
            The products in the admin panel are <b>not</b> changed: anything edited since then shows as unpublished
            changes, and the next “Publish changes” puts it live again. Undo those edits first if they should stay off
            the site.
          </p>
        </>
      ),
      confirmLabel: "Roll back",
      danger: true,
    });
    if (ok) job.rollback(id);
  }

  if (overview.isLoading) return <p className="adm-muted">Loading…</p>;
  if (overview.error || !overview.data) return <p className="adm-error">Could not load the dashboard.</p>;

  const d = overview.data;
  const lastPublish = d.publishes.find(p => p.status === "success" || p.status === "rollback");
  const productCount = d.pending ? d.pending.changed + d.pending.added + d.pending.removed : null;
  const contentChanged = d.pending?.content ?? [];
  const pendingCount = productCount === null ? null : productCount + contentChanged.length;
  const email = d.email;
  const emailProblem = !email.configured
    ? "Email alerts are switched off — new enquiries and password resets are not emailed (SMTP_HOST is not set)."
    : email.lastFailure
      ? `The last email failed to send (${when(email.lastFailure.createdAt)}): ${email.lastFailure.error ?? "unknown error"}`
      : null;

  return (
    <div className="adm-dash">
      <div className="adm-dash-hello">
        <div>
          <h1>{greeting()}{me.data?.name ? `, ${me.data.name.split(/\s+/)[0]}` : ""}</h1>
          <p>{new Date().toLocaleDateString("en-IN", { weekday: "long", day: "numeric", month: "long", year: "numeric" })} · here's what needs attention.</p>
        </div>
        <Link href="/admin/quotes/new" className="adm-btn">New quotation</Link>
      </div>

      {emailProblem && <p className="adm-banner" role="alert">{emailProblem}</p>}
      {d.backup?.late && (
        <p className="adm-banner" role="alert">
          {d.backup.lastOkAt ? `The last good backup is from ${when(d.backup.lastOkAt)}.` : "No backup has worked yet."} <Link href="/admin/backups">See what is wrong</Link>
        </p>
      )}
      {email.configured && !email.hasAlertRecipient && (
        <p className="adm-banner" role="alert">
          Nobody is emailed about new enquiries: no alert address is set. <Link href="/admin/content/settings">Add one in Site settings</Link>
        </p>
      )}
      {email.configured && !email.lastFailure && email.lastSuccessAt === null && (
        <p className="adm-muted adm-small">No email has been sent yet — the first enquiry alert will confirm SMTP works.</p>
      )}

      <div className="adm-stats">
        <Stat icon={Inbox} n={d.enquiries.new} label={`New enquiries${d.enquiries.unread ? ` · ${d.enquiries.unread} not opened yet` : ""}`} href="/admin/enquiries?status=new" warn />
        {email.inbox.on && <Stat icon={MailOpen} n={d.enquiries.replies} label="New customer replies" href="/admin/enquiries?replied=true" warn />}
        {d.enquiries.cancelled > 0 && <Stat icon={CircleX} n={d.enquiries.cancelled} label="Cancelled by customers, not opened yet" href="/admin/enquiries?cancelled=true" warn />}
        <Stat icon={TimerReset} n={d.enquiries.unansweredOver24h} label="Waiting over 24 hours" href="/admin/enquiries?status=new" warn />
        <Stat icon={AlarmClock} n={d.enquiries.followUpsDue} label="Follow-ups due" href="/admin/enquiries?followUp=true" warn />
        <Stat icon={CalendarDays} n={d.enquiries.today} label="Enquiries today" />
        <Stat icon={CalendarRange} n={d.enquiries.week} label="Enquiries, last 7 days" />
        <Stat icon={Briefcase} n={d.enquiries.newJobs} label="New job applications" href="/admin/applications?status=new" warn />
      </div>

      <h2 className="adm-stats-title">Quotations</h2>
      <div className="adm-stats">
        <Stat icon={FilePen} n={d.sales.drafts} label="Draft quotes" href="/admin/quotes?status=draft" />
        <Stat icon={Hourglass} n={d.sales.awaiting} label={`Quotes awaiting reply${d.sales.awaitingValue ? ` · ${inr(d.sales.awaitingValue)}` : ""}`} href="/admin/quotes?status=sent" />
        <Stat icon={Send} n={d.sales.sent30d} label="Quotes sent, 30 days" href="/admin/quotes" />
        <Stat icon={Trophy} ok n={d.sales.won30d} label={`Won, 30 days${d.sales.wonValue30d ? ` · ${inr(d.sales.wonValue30d)}` : ""}`} href="/admin/quotes?status=accepted" />
      </div>

      <h2 className="adm-stats-title">Orders</h2>
      <div className="adm-stats">
        <Stat icon={Package} n={d.orders.toSend} label="Orders to send" href="/admin/orders?view=tosend" warn />
        <Stat icon={Truck} n={d.orders.onTheWay} label="On the way" href="/admin/orders?view=dispatched" />
        <Stat icon={AlarmClock} n={d.orders.late} label="Late deliveries" href="/admin/orders?view=late" warn />
        <Stat icon={Wallet} n={d.orders.unpaid} label={`Not fully paid${d.orders.unpaidValue ? ` · ${inr(d.orders.unpaidValue)}` : ""}`} href="/admin/orders?view=unpaid" />
      </div>

      <QuoteFollowUps />

      <div className="adm-grid-2">
        <section className="adm-card">
          <h2>Enquiries — last 14 days</h2>
          <EnquiryTrend trend={d.enquiries.trend} />
        </section>
        <section className="adm-card">
          <h2>Email delivery</h2>
          <table className="adm-table">
            <tbody>
              <tr><td>Sent, last 7 days</td><td className="adm-num">{email.weekSent}</td></tr>
              <tr>
                <td>Failed, last 7 days</td>
                <td className={`adm-num${email.weekFailed > 0 ? " adm-stat-warn" : ""}`}>{email.weekFailed}</td>
              </tr>
              <tr><td>Last successful send</td><td className="adm-num">{when(email.lastSuccessAt)}</td></tr>
              {email.inbox.on && <tr><td>Customer replies last checked</td><td className="adm-num">{when(email.inbox.lastOkAt)}</td></tr>}
            </tbody>
          </table>
          {email.inbox.on && email.inbox.error && <p className="adm-error adm-small" style={{ marginTop: 10 }}>Customer replies cannot be read: {email.inbox.error}</p>}
          {!email.configured && <p className="adm-muted adm-small" style={{ marginTop: 10 }}>SMTP is not configured — no email leaves the server.</p>}
        </section>
      </div>

      <section className="adm-card">
        <h2>Publishing</h2>
        {pendingCount === null ? (
          <p className="adm-muted">The site has not been published from the admin panel yet. Changes made here are not on the site.</p>
        ) : pendingCount === 0 ? (
          <p className="adm-muted">The site is up to date — no unpublished changes.</p>
        ) : (
          <>
            {productCount! > 0 && (
              <p>
                <strong>{productCount} unpublished product change{productCount === 1 ? "" : "s"}</strong>{" "}
                <span className="adm-muted">
                  ({d.pending!.changed} edited, {d.pending!.added} new, {d.pending!.removed} removed or disabled)
                </span>
              </p>
            )}
            {contentChanged.length > 0 && (
              <p>
                <strong>Unpublished content:</strong> <span className="adm-muted">{contentChanged.join(", ")}</span>
              </p>
            )}
            <PendingList />
          </>
        )}
        {lastPublish && (
          <p className="adm-muted">
            Last published {when(lastPublish.finishedAt ?? lastPublish.createdAt)} by {lastPublish.userName || lastPublish.userEmail || "—"}
            {" · "}{lastPublish.productCount ?? "?"} products on the site
          </p>
        )}
        <PublishProgress running={job.running} />
        <p className="adm-form-actions">
          {isAdmin && (
            <button className="adm-btn" type="button" onClick={() => void onPublish(productCount, contentChanged)} disabled={job.running || pendingCount === 0}>
              {job.running ? "Publishing…" : "Publish changes"}
            </button>
          )}
          <Link href="/admin/products?sort=updated" className="adm-btn adm-btn-ghost">Recently edited products</Link>
        </p>
        {!isAdmin && <p className="adm-muted adm-small">An admin publishes changes to the site.</p>}
      </section>

      <div className="adm-grid-2 is-3">
        <section className="adm-card">
          <div className="adm-card-head">
            <h2>Catalogue health</h2>
            <Link href="/admin/products/fix" className="adm-btn adm-btn-sm">Open the fix list</Link>
          </div>
          <table className="adm-table">
            <tbody>
              <tr><td>Live products</td><td className="adm-num"><Link href="/admin/products?vis=live">{d.catalogue.live}</Link></td></tr>
              <tr><td>Disabled (hidden from the website)</td><td className="adm-num"><Link href="/admin/products?vis=hidden">{d.catalogue.hidden}</Link></td></tr>
              <tr>
                <td>Live products without a picture</td>
                <td className="adm-num">{d.catalogue.missingImages ? <Link href="/admin/products?vis=live&missing=images">{d.catalogue.missingImages}</Link> : 0}</td>
              </tr>
              <tr>
                <td>Live products without a price</td>
                <td className="adm-num">{d.catalogue.missingPrice ? <Link href="/admin/products?vis=live&missing=price">{d.catalogue.missingPrice}</Link> : 0}</td>
              </tr>
              <tr>
                <td title="No SEO description and under 150 characters of description, so search engines have little to show">
                  Live products with weak search text
                </td>
                <td className="adm-num">{d.catalogue.weakSeo ? <Link href="/admin/products?vis=live&missing=seo">{d.catalogue.weakSeo}</Link> : 0}</td>
              </tr>
            </tbody>
          </table>
        </section>

        <section className="adm-card">
          <h2>Where enquiries come from — 30 days</h2>
          <SourceBreakdown rows={d.sources} />
        </section>

        <section className="adm-card">
          <h2>Most requested products</h2>
          {d.topProducts.length === 0 ? (
            <p className="adm-muted">No quote requests with a product yet.</p>
          ) : (
            <table className="adm-table">
              <tbody>
                {d.topProducts.map((p, i) => (
                  <tr key={i}>
                    <td><Link href={`/admin/enquiries?q=${encodeURIComponent(p.product)}`}>{p.product || "—"}</Link></td>
                    <td className="adm-num">{p.count}</td>
                  </tr>
                ))}
              </tbody>
            </table>
          )}
        </section>
      </div>

      <section className="adm-card">
        <h2>Publish history</h2>
        <p className="adm-muted adm-card-sub">Every time the website was updated, and what changed on it.</p>
        {d.publishes.length === 0 ? (
          <p className="adm-muted">No publishes yet.</p>
        ) : (
          <div className="adm-users-table-wrap">
            <table className="adm-table">
              <thead>
                <tr><th>#</th><th>When</th><th>By</th><th>Result</th><th>What changed</th><th className="adm-num">Products on site</th><th></th></tr>
              </thead>
              <tbody>
                {d.publishes.map(p => {
                  const live = p.status === "success" || p.status === "rollback";
                  const open = openPublish === p.id;
                  return (
                  <Fragment key={p.id}>
                  <tr>
                    <td>{p.id}</td>
                    <td className="adm-nowrap">{when(p.finishedAt ?? p.createdAt)}</td>
                    <td>{p.userName || p.userEmail || "—"}</td>
                    <td>
                      <span className={`adm-status ${PUBLISH_CLASS[p.status] ?? "s-spam"}`}>{PUBLISH_LABEL[p.status] ?? p.status}</span>
                      {p.status === "failed" && p.error && <div className="adm-muted adm-small adm-publish-error" title={p.error}>{p.error.split("\n")[0].slice(0, 160)}</div>}
                    </td>
                    <td className="adm-small">
                      {!live ? (
                        <span className="adm-muted">{p.status === "failed" ? "Nothing, the website stayed as it was" : "—"}</span>
                      ) : (
                        <>
                          {p.summary && <div>{p.summary}</div>}
                          {p.hasSnapshot && (
                            <button type="button" className="adm-linklike" aria-expanded={open} onClick={() => setOpenPublish(open ? null : p.id)}>
                              {open ? "Hide the changes" : "See the changes"}
                            </button>
                          )}
                        </>
                      )}
                    </td>
                    <td className="adm-num">{p.productCount ?? "—"}</td>
                    <td style={{ textAlign: "right" }}>
                      {isAdmin && p.hasSnapshot && p.id !== lastPublish?.id && (p.status === "success" || p.status === "rollback") && (
                        <button className="adm-btn adm-btn-ghost adm-btn-sm" type="button" onClick={() => void onRollback(p.id, p.status)} disabled={job.running}>
                          Roll back to this
                        </button>
                      )}
                    </td>
                  </tr>
                  {open && (
                    <tr className="adm-open-row">
                      <td colSpan={7}><PublishDetails id={p.id} /></td>
                    </tr>
                  )}
                  </Fragment>
                  );
                })}
              </tbody>
            </table>
          </div>
        )}
        <p className="adm-muted adm-small">The newest 15 versions can be rolled back to.</p>
      </section>
    </div>
  );
}
