import { useState } from "react";
import { Link, useLocation, useSearch } from "wouter";
import { trpc } from "@/lib/trpc";
import { formatInr } from "@shared/quote";
import { QUOTE_STATUS_LABEL } from "./Quotes";

const fmt = (d?: Date | string | null) =>
  d ? new Date(d).toLocaleDateString("en-IN", { day: "numeric", month: "short", year: "numeric" }) : "—";
const STATUS_LABEL: Record<string, string> = { new: "New", contacted: "Contacted", closed: "Closed", spam: "Spam" };
const KIND_LABEL: Record<string, string> = { quote: "Quote request", contact: "Contact message", job: "Job application" };
const SOURCE_LABEL: Record<string, string> = { website: "Website", indiamart: "IndiaMART" };

/**
 * Everyone who has sent an enquiry, grouped by email (or phone when there is
 * no email): how often they've asked, what's still open, what they've bought.
 */
export function CustomerList() {
  const search = useSearch();
  const [, navigate] = useLocation();
  const params = new URLSearchParams(search);
  const page = Math.max(1, Number(params.get("page")) || 1);
  const sort = (params.get("sort") as "recent" | "enquiries" | "won" | null) || "recent";
  const [q, setQ] = useState(params.get("q") || "");
  const list = trpc.customers.list.useQuery({ q: params.get("q") || undefined, sort, page }, { placeholderData: p => p });

  const set = (next: Record<string, string | number | undefined>) => {
    const p = new URLSearchParams(search);
    for (const [k, v] of Object.entries(next)) {
      if (v === undefined || v === "") p.delete(k);
      else p.set(k, String(v));
    }
    if (!("page" in next)) p.delete("page");
    navigate(`/admin/customers${p.toString() ? `?${p}` : ""}`);
  };
  const data = list.data;
  const pages = data ? Math.max(1, Math.ceil(data.total / data.pageSize)) : 1;

  return (
    <>
      <div className="adm-head">
        <div>
          <h1>Customers</h1>
          <p className="adm-muted">
            Built from enquiries: one row per email address (or phone number when there's no email).
            {data ? ` ${data.total} customer${data.total === 1 ? "" : "s"}.` : ""}
          </p>
        </div>
      </div>

      <div className="adm-filters">
        <form
          className="adm-search"
          onSubmit={e => {
            e.preventDefault();
            set({ q: q.trim() || undefined });
          }}
        >
          <input className="adm-input" type="search" placeholder="Name, company, email or phone" value={q} onChange={e => setQ(e.target.value)} />
          <button className="adm-btn" type="submit">Search</button>
        </form>
        <select className="adm-select" value={sort} onChange={e => set({ sort: e.target.value === "recent" ? undefined : e.target.value })} aria-label="Sort">
          <option value="recent">Most recent enquiry</option>
          <option value="enquiries">Most enquiries</option>
          <option value="won">Most quotes won</option>
        </select>
      </div>

      {list.isError && <p className="adm-error">{list.error.message}</p>}
      {data && data.rows.length === 0 && (
        <div className="adm-card adm-empty">
          <h2>No customers yet</h2>
          <p className="adm-muted">They appear here as enquiries arrive.</p>
        </div>
      )}
      {data && data.rows.length > 0 && (
        <section className="adm-card">
          <div className="adm-users-table-wrap">
            <table className="adm-table">
              <thead>
                <tr>
                  <th>Customer</th>
                  <th>Contact</th>
                  <th className="adm-num">Enquiries</th>
                  <th className="adm-num">Quotes</th>
                  <th>Last enquiry</th>
                </tr>
              </thead>
              <tbody>
                {data.rows.map(c => (
                  <tr key={c.key}>
                    <td>
                      <Link href={`/admin/customers/${encodeURIComponent(c.key)}`}><b>{c.name}</b></Link>
                      {c.company && <div className="adm-muted adm-small">{c.company}</div>}
                    </td>
                    <td className="adm-small">
                      {c.email && <div>{c.email}</div>}
                      {c.phone && <div className="adm-muted">{c.phone}</div>}
                    </td>
                    <td className="adm-num">
                      {c.enquiries}
                      {c.open > 0 && <div className="adm-small" style={{ color: "#b4540a" }}>{c.open} open</div>}
                    </td>
                    <td className="adm-num">
                      {c.quotes || "—"}
                      {c.won > 0 && <div className="adm-small" style={{ color: "#17703a" }}>{c.won} won</div>}
                    </td>
                    <td className="adm-muted adm-small">{fmt(c.lastAt)}{c.enquiries > 1 ? ` · first ${fmt(c.firstAt)}` : ""}</td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        </section>
      )}
      {data && pages > 1 && (
        <div className="adm-pager">
          <button className="adm-btn adm-btn-ghost" type="button" disabled={page <= 1} onClick={() => set({ page: page - 1 })}>Previous</button>
          <span>Page {page} of {pages}</span>
          <button className="adm-btn adm-btn-ghost" type="button" disabled={page >= pages} onClick={() => set({ page: page + 1 })}>Next</button>
        </div>
      )}
    </>
  );
}

export function CustomerDetail({ customerKey }: { customerKey: string }) {
  const q = trpc.customers.get.useQuery({ key: customerKey }, { retry: false });
  if (q.isLoading) return <p className="adm-muted">Loading…</p>;
  if (!q.data) {
    return (
      <>
        <p className="adm-error">{q.error?.message || "Customer not found."}</p>
        <Link href="/admin/customers">Back to customers</Link>
      </>
    );
  }
  const c = q.data;
  const open = c.enquiries.filter(e => e.status === "new" || e.status === "contacted").length;
  const latest = c.enquiries[0];
  return (
    <>
      <Link href="/admin/customers" className="adm-back">← All customers</Link>
      <div className="adm-head">
        <div>
          <h1>{c.name}</h1>
          <p className="adm-muted">
            {[c.company, c.email, c.phone].filter(Boolean).join(" · ")}
          </p>
        </div>
        <div className="adm-head-actions">
          {latest && <Link href={`/admin/quotes/new?enquiry=${latest.id}`} className="adm-btn">New quote</Link>}
        </div>
      </div>

      <div className="adm-stats" style={{ marginBottom: 14 }}>
        <div className="adm-stat"><span className="adm-stat-n">{c.enquiries.length}</span><span className="adm-stat-l">Enquiries</span></div>
        <div className="adm-stat"><span className="adm-stat-n">{open}</span><span className="adm-stat-l">Still open</span></div>
        <div className="adm-stat"><span className="adm-stat-n">{c.quotes.length}</span><span className="adm-stat-l">Quotes</span></div>
        <div className="adm-stat"><span className="adm-stat-n">{formatInr(c.wonTotal).replace(/\.00$/, "")}</span><span className="adm-stat-l">Won (incl. GST)</span></div>
      </div>

      <section className="adm-card" style={{ marginBottom: 14 }}>
        <h2>Quotations</h2>
        {c.quotes.length === 0 ? (
          <p className="adm-muted adm-small">No quotes yet.</p>
        ) : (
          <div className="adm-users-table-wrap">
            <table className="adm-table">
              <thead>
                <tr><th>Quote</th><th>Items</th><th className="adm-num">Total</th><th>Status</th><th>Date</th></tr>
              </thead>
              <tbody>
                {c.quotes.map(qt => (
                  <tr key={qt.id}>
                    <td><Link href={`/admin/quotes/${qt.id}`}><b>{qt.number}</b></Link></td>
                    <td className="adm-small">{qt.items.slice(0, 2).join(", ")}{qt.items.length > 2 ? ` +${qt.items.length - 2} more` : ""}</td>
                    <td className="adm-num">{formatInr(qt.total)}</td>
                    <td>{QUOTE_STATUS_LABEL[qt.status]}</td>
                    <td className="adm-muted adm-small">{fmt(qt.sentAt ?? qt.createdAt)}</td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        )}
      </section>

      <section className="adm-card">
        <h2>Enquiries</h2>
        <ul className="adm-dup-list">
          {c.enquiries.map(e => (
            <li key={e.id}>
              <Link href={`/admin/enquiries/${e.id}`} className="adm-dup-link">
                {fmt(e.createdAt)} · {KIND_LABEL[e.kind]} · {STATUS_LABEL[e.status]}
              </Link>
              <span className="adm-muted adm-small">
                {e.product ? ` — ${e.product}` : ""}
                {e.source !== "website" ? ` · via ${SOURCE_LABEL[e.source] ?? e.source}` : ""}
              </span>
              {e.message && <div className="adm-small adm-clip">{e.message}</div>}
            </li>
          ))}
        </ul>
      </section>
    </>
  );
}
