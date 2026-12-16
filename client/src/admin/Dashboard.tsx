import type { ReactNode } from "react";
import { Link } from "wouter";
import { trpc } from "@/lib/trpc";
import { PublishProgress, usePublishJob } from "./publishing";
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

/** Tiny CSS bar chart: one bar per day, height scaled to the busiest day. */
function EnquiryTrend({ trend }: { trend: { day: string; n: number }[] }) {
  const max = Math.max(1, ...trend.map(t => t.n));
  const total = trend.reduce((a, t) => a + t.n, 0);
  return (
    <>
      <div className="adm-trend" role="img" aria-label={`${total} enquiries in the last 14 days`}>
        {trend.map(t => (
          <div key={t.day} className="adm-trend-col" title={`${t.day}: ${t.n} enquiry${t.n === 1 ? "" : "ies"}`}>
            <div className="adm-trend-bar" style={{ height: `${Math.max(t.n ? 6 : 2, (t.n / max) * 100)}%` }} />
          </div>
        ))}
      </div>
      <div className="adm-trend-axis">
        <span>{trend[0]?.day.slice(5).split("-").reverse().join("/")}</span>
        <span>{trend[trend.length - 1]?.day.slice(5).split("-").reverse().join("/")}</span>
      </div>
      <p className="adm-muted adm-small">{total} enquiry{total === 1 ? "" : "ies"} in the last 14 days (spam excluded)</p>
    </>
  );
}

function Stat({ n, label, href, warn }: { n: number; label: string; href?: string; warn?: boolean }) {
  const body: ReactNode = (
    <>
      <span className={`adm-stat-n${warn && n > 0 ? " adm-stat-warn" : ""}`}>{n}</span>
      <span className="adm-stat-l">{label}{href && " →"}</span>
    </>
  );
  return <div className="adm-stat">{href ? <Link href={href} className="adm-stat-link">{body}</Link> : body}</div>;
}

export default function Dashboard() {
  const overview = trpc.dashboard.overview.useQuery(undefined, { retry: false, refetchInterval: 60_000 });
  const me = trpc.auth.me.useQuery(undefined, { retry: false });
  const isAdmin = me.data?.role === "admin";
  const { confirm } = useUi();
  const job = usePublishJob();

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
      <h1>Dashboard</h1>

      {emailProblem && <p className="adm-banner" role="alert">{emailProblem}</p>}
      {email.configured && !email.lastFailure && email.lastSuccessAt === null && (
        <p className="adm-muted adm-small">No email has been sent yet — the first enquiry alert will confirm SMTP works.</p>
      )}

      <div className="adm-stats">
        <Stat n={d.enquiries.unread} label="Unread enquiries" href="/admin/enquiries" warn />
        <Stat n={d.enquiries.unansweredOver24h} label="New for over 24 hours" href="/admin/enquiries?status=new" warn />
        <Stat n={d.enquiries.followUpsDue} label="Follow-ups due" href="/admin/enquiries?followUp=true" warn />
        <Stat n={d.enquiries.today} label="Enquiries today" />
        <Stat n={d.enquiries.week} label="Last 7 days" />
      </div>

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
              <tr><td>Last successful send</td><td>{when(email.lastSuccessAt)}</td></tr>
            </tbody>
          </table>
          {!email.configured && <p className="adm-muted adm-small" style={{ marginTop: 10 }}>SMTP is not configured — no email leaves the server.</p>}
        </section>
      </div>

      <section className="adm-card" style={{ marginBottom: 14 }}>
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
                  ({d.pending!.changed} edited, {d.pending!.added} new, {d.pending!.removed} removed or hidden)
                </span>
              </p>
            )}
            {contentChanged.length > 0 && (
              <p>
                <strong>Unpublished content:</strong> <span className="adm-muted">{contentChanged.join(", ")}</span>
              </p>
            )}
          </>
        )}
        {lastPublish && (
          <p className="adm-muted">
            Last published {when(lastPublish.finishedAt ?? lastPublish.createdAt)} by {lastPublish.userName || lastPublish.userEmail || "—"}
            {" · "}{lastPublish.productCount ?? "?"} products on the site
          </p>
        )}
        <PublishProgress running={job.running} />
        <p style={{ display: "flex", gap: 8, flexWrap: "wrap" }}>
          {isAdmin && (
            <button className="adm-btn" type="button" onClick={() => void onPublish(productCount, contentChanged)} disabled={job.running || pendingCount === 0}>
              {job.running ? "Publishing…" : "Publish changes"}
            </button>
          )}
          <Link href="/admin/products?sort=updated" className="adm-btn adm-btn-ghost">Recently edited products</Link>
        </p>
        {!isAdmin && <p className="adm-muted adm-small">An admin publishes changes to the site.</p>}
      </section>

      <div className="adm-grid-2">
        <section className="adm-card">
          <h2>Catalogue health</h2>
          <table className="adm-table">
            <tbody>
              <tr><td>Live products</td><td className="adm-num"><Link href="/admin/products?vis=live">{d.catalogue.live}</Link></td></tr>
              <tr><td>Hidden</td><td className="adm-num"><Link href="/admin/products?vis=hidden">{d.catalogue.hidden}</Link></td></tr>
              <tr>
                <td>Live products without a picture</td>
                <td className="adm-num">{d.catalogue.missingImages ? <Link href="/admin/products?vis=live&missing=images">{d.catalogue.missingImages}</Link> : 0}</td>
              </tr>
              <tr>
                <td>Live products without a price</td>
                <td className="adm-num">{d.catalogue.missingPrice ? <Link href="/admin/products?vis=live&missing=price">{d.catalogue.missingPrice}</Link> : 0}</td>
              </tr>
            </tbody>
          </table>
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
        {d.publishes.length === 0 ? (
          <p className="adm-muted">No publishes yet.</p>
        ) : (
          <div className="adm-users-table-wrap">
            <table className="adm-table">
              <thead>
                <tr><th>#</th><th>When</th><th>By</th><th>Result</th><th className="adm-num">Products</th><th></th></tr>
              </thead>
              <tbody>
                {d.publishes.map(p => (
                  <tr key={p.id}>
                    <td>{p.id}</td>
                    <td>{when(p.finishedAt ?? p.createdAt)}</td>
                    <td>{p.userName || p.userEmail || "—"}</td>
                    <td>
                      {PUBLISH_LABEL[p.status] ?? p.status}
                      {p.status === "failed" && p.error && <div className="adm-muted adm-small" title={p.error}>{p.error.split("\n")[0].slice(0, 160)}</div>}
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
                ))}
              </tbody>
            </table>
          </div>
        )}
        <p className="adm-muted adm-small">The newest 15 versions can be rolled back to.</p>
      </section>
    </div>
  );
}
