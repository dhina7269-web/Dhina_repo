import { useState, type MouseEvent } from "react";
import { ChevronRight } from "lucide-react";
import { Link, useLocation, useSearch } from "wouter";
import { trpc } from "@/lib/trpc";
import { initials } from "./ui";
import { formatInr } from "@shared/quote";
import { QUOTE_STATUS_LABEL, STATUS_CLASS } from "./Quotes";

const fmt = (d?: Date | string | null) =>
  d ? new Date(d).toLocaleDateString("en-IN", { day: "numeric", month: "short", year: "numeric" }) : "—";
const STATUS_LABEL: Record<string, string> = { new: "New", contacted: "Contacted", closed: "Closed", spam: "Spam" };
const KIND_LABEL: Record<string, string> = { quote: "Quote request", contact: "Contact message", job: "Job application" };
const SOURCE_LABEL: Record<string, string> = { website: "Website", indiamart: "IndiaMART" };

const SORTS = {
  recent: "Newest enquiry first",
  oldest: "Oldest enquiry first",
  name: "Name, A to Z",
  enquiries: "Most enquiries first",
  won: "Most quotes won first",
} as const;
const SHOWS = {
  all: "All customers",
  open: "With an open enquiry",
  quoted: "Already quoted",
  unquoted: "Not quoted yet",
  won: "Won a quote",
} as const;
type Sort = keyof typeof SORTS;
type Show = keyof typeof SHOWS;

/**
 * Everyone who has sent an enquiry, grouped by email (or phone when there is
 * no email): how often they've asked, what's still open, what they've bought.
 */
export function CustomerList() {
  const search = useSearch();
  const [, navigate] = useLocation();
  const params = new URLSearchParams(search);
  const page = Math.max(1, Number(params.get("page")) || 1);
  const sort: Sort = (params.get("sort") || "") in SORTS ? (params.get("sort") as Sort) : "recent";
  const show: Show = (params.get("show") || "") in SHOWS ? (params.get("show") as Show) : "all";
  const [q, setQ] = useState(params.get("q") || "");
  const list = trpc.customers.list.useQuery({ q: params.get("q") || undefined, sort, show, page }, { placeholderData: p => p });

  const set = (next: Record<string, string | number | undefined>) => {
    const p = new URLSearchParams(search);
    for (const [k, v] of Object.entries(next)) {
      if (v === undefined || v === "") p.delete(k);
      else p.set(k, String(v));
    }
    if (!("page" in next)) p.delete("page");
    navigate(`/admin/customers${p.toString() ? `?${p}` : ""}`);
  };
  const narrowed = Boolean(params.get("q")) || show !== "all";
  const clear = () => {
    setQ("");
    set({ q: undefined, show: undefined });
  };
  /** The whole row opens the customer; links and selecting text keep working. */
  const openRow = (e: MouseEvent, href: string) => {
    if ((e.target as HTMLElement).closest("a") || window.getSelection()?.toString()) return;
    if (e.ctrlKey || e.metaKey) window.open(href, "_blank");
    else navigate(href);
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
            {data ? ` ${data.total} ${narrowed ? "match" + (data.total === 1 ? "es" : "") + " the filters" : "customer" + (data.total === 1 ? "" : "s")}.` : ""}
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
        <label className="adm-filter-label">
          <span>Show</span>
          <select className="adm-select" value={show} onChange={e => set({ show: e.target.value === "all" ? undefined : e.target.value })}>
            {Object.entries(SHOWS).map(([k, label]) => <option key={k} value={k}>{label}</option>)}
          </select>
        </label>
        <label className="adm-filter-label">
          <span>Sort by</span>
          <select className="adm-select" value={sort} onChange={e => set({ sort: e.target.value === "recent" ? undefined : e.target.value })}>
            {Object.entries(SORTS).map(([k, label]) => <option key={k} value={k}>{label}</option>)}
          </select>
        </label>
        {narrowed && <button className="adm-btn adm-btn-ghost" type="button" onClick={clear}>Clear filters</button>}
      </div>

      {list.isError && <p className="adm-error">{list.error.message}</p>}
      {data && data.rows.length === 0 && (
        <div className="adm-card adm-empty">
          <h2>{narrowed ? "No customers match these filters" : "No customers yet"}</h2>
          {narrowed
            ? <button className="adm-btn" type="button" onClick={clear}>Clear filters</button>
            : <p className="adm-muted">They appear here as enquiries arrive.</p>}
        </div>
      )}
      {data && data.rows.length > 0 && (
        <section className="adm-card">
          <div className="adm-users-table-wrap">
            <table className="adm-table adm-row-table">
              <thead>
                <tr>
                  <th>Customer</th>
                  <th>Contact</th>
                  <th className="adm-num">Enquiries</th>
                  <th className="adm-num">Quotes</th>
                  <th>Last enquiry</th>
                  <th aria-label="Open"></th>
                </tr>
              </thead>
              <tbody>
                {data.rows.map(c => {
                  const href = `/admin/customers/${encodeURIComponent(c.key)}`;
                  return (
                  <tr key={c.key} onClick={e => openRow(e, href)}>
                    <td>
                      <div className="adm-person">
                        <span className="adm-avatar" aria-hidden="true">{initials(c.name)}</span>
                        <div>
                          <Link href={href}><b>{c.name}</b></Link>
                          {c.company && <div className="adm-muted adm-small">{c.company}</div>}
                        </div>
                      </div>
                    </td>
                    <td className="adm-small">
                      {c.email && <div>{c.email}</div>}
                      {c.phone && <div className="adm-muted">{c.phone}</div>}
                    </td>
                    <td className="adm-num">
                      {c.enquiries}
                      {c.open > 0 && <div className="adm-small is-warn">{c.open} open</div>}
                    </td>
                    <td className="adm-num">
                      {c.quotes || "—"}
                      {c.won > 0 && <div className="adm-small is-ok">{c.won} won</div>}
                    </td>
                    <td className="adm-muted adm-small">{fmt(c.lastAt)}{c.enquiries > 1 ? ` · first ${fmt(c.firstAt)}` : ""}</td>
                    <td className="adm-row-go"><Link href={href}>View details <ChevronRight size={15} aria-hidden="true" /></Link></td>
                  </tr>
                  );
                })}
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

      <div className="adm-stats">
        <div className="adm-stat"><span className="adm-stat-n">{c.enquiries.length}</span><span className="adm-stat-l">Enquiries</span></div>
        <div className="adm-stat"><span className="adm-stat-n">{open}</span><span className="adm-stat-l">Still open</span></div>
        <div className="adm-stat"><span className="adm-stat-n">{c.quotes.length}</span><span className="adm-stat-l">Quotes</span></div>
        <div className="adm-stat"><span className="adm-stat-n">{formatInr(c.wonTotal).replace(/\.00$/, "")}</span><span className="adm-stat-l">Won (incl. GST)</span></div>
      </div>

      <section className="adm-card">
        <h2>Contact details</h2>
        <dl className="adm-contact">
          <div><dt>Name</dt><dd>{c.name}</dd></div>
          <div><dt>Company / institution</dt><dd>{c.company || "—"}</dd></div>
          <div><dt>Email</dt><dd>{c.email ? <a href={`mailto:${c.email}`}>{c.email}</a> : "—"}</dd></div>
          <div><dt>Phone</dt><dd>{c.phone ? <a href={`tel:${c.phone.replace(/[^+\d]/g, "")}`}>{c.phone}</a> : "—"}</dd></div>
          {latest && <div><dt>First enquiry</dt><dd>{fmt(c.enquiries[c.enquiries.length - 1].createdAt)}</dd></div>}
          {latest && <div><dt>Latest enquiry</dt><dd>{fmt(latest.createdAt)}</dd></div>}
        </dl>
      </section>

      <section className="adm-card">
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
                    <td><span className={`adm-status ${STATUS_CLASS[qt.status]}`}>{QUOTE_STATUS_LABEL[qt.status]}</span></td>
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
              {e.message && <div className="adm-small adm-excerpt">{e.message}</div>}
            </li>
          ))}
        </ul>
      </section>
    </>
  );
}
