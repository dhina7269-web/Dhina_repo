import { useEffect, useState, type FormEvent } from "react";
import { Link, useLocation, useSearch } from "wouter";
import { trpc } from "@/lib/trpc";

type Kind = "quote" | "contact" | "job";
type Status = "new" | "contacted" | "closed" | "spam";

const KIND_LABEL: Record<Kind, string> = { quote: "Quote", contact: "Contact", job: "Job" };
const STATUS_LABEL: Record<Status, string> = { new: "New", contacted: "Contacted", closed: "Closed", spam: "Spam" };
const STATUSES: Status[] = ["new", "contacted", "closed", "spam"];

const dateFmt = new Intl.DateTimeFormat("en-IN", { day: "numeric", month: "short", year: "numeric", hour: "numeric", minute: "2-digit" });
const fmt = (d: Date | string) => dateFmt.format(new Date(d));
const readable = (url: string) => {
  try {
    return decodeURIComponent(url);
  } catch {
    return url;
  }
};

function useFilters() {
  const search = useSearch();
  const [, navigate] = useLocation();
  const p = new URLSearchParams(search);
  const status = (STATUSES as string[]).includes(p.get("status") || "") ? (p.get("status") as Status) : undefined;
  const kind = ["quote", "contact", "job"].includes(p.get("kind") || "") ? (p.get("kind") as Kind) : undefined;
  const q = p.get("q") || "";
  const page = Math.max(1, Number(p.get("page")) || 1);
  function set(next: Partial<{ status: Status | undefined; kind: Kind | undefined; q: string; page: number }>) {
    const merged = { status, kind, q, page: 1, ...next };
    const out = new URLSearchParams();
    if (merged.status) out.set("status", merged.status);
    if (merged.kind) out.set("kind", merged.kind);
    if (merged.q) out.set("q", merged.q);
    if (merged.page > 1) out.set("page", String(merged.page));
    const qs = out.toString();
    navigate(`/admin/enquiries${qs ? `?${qs}` : ""}`);
  }
  return { status, kind, q, page, set };
}

export function EnquiryList() {
  const { status, kind, q, page, set } = useFilters();
  const [text, setText] = useState(q);
  useEffect(() => setText(q), [q]);
  const counts = trpc.enquiries.counts.useQuery();
  const list = trpc.enquiries.list.useQuery({ status, kind, q: q || undefined, page }, { placeholderData: prev => prev });
  const data = list.data;
  const pages = data ? Math.max(1, Math.ceil(data.total / data.pageSize)) : 1;

  const exportParams = new URLSearchParams();
  if (status) exportParams.set("status", status);
  if (kind) exportParams.set("kind", kind);
  if (q) exportParams.set("q", q);

  function onSearch(e: FormEvent) {
    e.preventDefault();
    set({ q: text.trim() });
  }

  const c = counts.data;
  const activeTotal = c ? c.new + c.contacted + c.closed : undefined;

  return (
    <>
      <div className="adm-head">
        <div>
          <h1>Enquiries</h1>
          <p className="adm-muted">Quote requests, contact messages and job applications from the website.</p>
        </div>
        <a className="adm-btn adm-btn-ghost" href={`/api/admin/enquiries.csv${exportParams.size ? `?${exportParams}` : ""}`}>
          Export to Excel
        </a>
      </div>

      <div className="adm-tabs" role="tablist">
        <button type="button" role="tab" aria-selected={!status} className={!status ? "on" : ""} onClick={() => set({ status: undefined })}>
          All{activeTotal !== undefined && <span>{activeTotal}</span>}
        </button>
        {STATUSES.map(s => (
          <button key={s} type="button" role="tab" aria-selected={status === s} className={status === s ? "on" : ""} onClick={() => set({ status: s })}>
            {STATUS_LABEL[s]}
            {c && <span>{c[s]}</span>}
          </button>
        ))}
      </div>

      <div className="adm-filters">
        <form onSubmit={onSearch} className="adm-search">
          <input className="adm-input" type="search" placeholder="Search name, phone, email, product, message" value={text} onChange={e => setText(e.target.value)} />
          <button className="adm-btn" type="submit">Search</button>
        </form>
        <select className="adm-select" value={kind || ""} onChange={e => set({ kind: (e.target.value || undefined) as Kind | undefined })} aria-label="Type">
          <option value="">All types</option>
          <option value="quote">Quote requests</option>
          <option value="contact">Contact messages</option>
          <option value="job">Job applications</option>
        </select>
      </div>

      {list.isError && <p className="adm-error">{list.error.message}</p>}
      {data && data.rows.length === 0 && (
        <div className="adm-card adm-empty">
          <h2>No enquiries {status || kind || q ? "match these filters" : "yet"}</h2>
          <p>New messages from the website forms will appear here.</p>
        </div>
      )}

      {data && data.rows.length > 0 && (
        <div className="adm-list" aria-busy={list.isFetching}>
          {data.rows.map(e => (
            <Link key={e.id} href={`/admin/enquiries/${e.id}`} className={`adm-row${e.status === "new" ? " is-new" : ""}`}>
              <div className="adm-row-main">
                <div className="adm-row-top">
                  <span className={`adm-badge k-${e.kind}`}>{KIND_LABEL[e.kind]}</span>
                  <b>{e.name}</b>
                  {e.hasFile && <span className="adm-clip">CV</span>}
                </div>
                <div className="adm-row-about">{e.product || e.position || e.message}</div>
                <div className="adm-row-contact">{[e.phone, e.email].filter(Boolean).join(" · ")}</div>
              </div>
              <div className="adm-row-side">
                <span className={`adm-status s-${e.status}`}>{STATUS_LABEL[e.status]}</span>
                <time>{fmt(e.createdAt)}</time>
              </div>
            </Link>
          ))}
        </div>
      )}

      {data && pages > 1 && (
        <div className="adm-pager">
          <button className="adm-btn adm-btn-ghost" type="button" disabled={page <= 1} onClick={() => set({ page: page - 1 })}>Previous</button>
          <span>Page {page} of {pages} · {data.total} enquiries</span>
          <button className="adm-btn adm-btn-ghost" type="button" disabled={page >= pages} onClick={() => set({ page: page + 1 })}>Next</button>
        </div>
      )}
    </>
  );
}

export function EnquiryDetail({ id }: { id: number }) {
  const utils = trpc.useUtils();
  const q = trpc.enquiries.get.useQuery({ id }, { enabled: Number.isInteger(id) && id > 0, retry: false });
  const [notes, setNotes] = useState("");
  const [saved, setSaved] = useState(false);
  useEffect(() => {
    if (q.data) setNotes(q.data.notes || "");
  }, [q.data?.id]); // eslint-disable-line react-hooks/exhaustive-deps

  const update = trpc.enquiries.update.useMutation({
    onSuccess: data => {
      utils.enquiries.get.setData({ id }, data);
      utils.enquiries.list.invalidate();
      utils.enquiries.counts.invalidate();
    },
  });

  if (q.isLoading) return <p className="adm-muted">Loading…</p>;
  if (!q.data) {
    return (
      <>
        <p className="adm-error">{q.error?.message || "Enquiry not found."}</p>
        <Link href="/admin/enquiries">Back to enquiries</Link>
      </>
    );
  }
  const e = q.data;

  return (
    <>
      <Link href="/admin/enquiries" className="adm-back">← All enquiries</Link>
      <div className="adm-head">
        <div>
          <h1>{e.name}</h1>
          <p className="adm-muted">
            <span className={`adm-badge k-${e.kind}`}>{KIND_LABEL[e.kind]}</span> Received {fmt(e.createdAt)}
          </p>
        </div>
      </div>

      <div className="adm-detail">
        <section className="adm-card">
          <dl className="adm-dl">
            <dt>Phone</dt>
            <dd>{e.phone ? <a href={`tel:${e.phone.replace(/[^0-9+]/g, "")}`}>{e.phone}</a> : "–"}</dd>
            <dt>Email</dt>
            <dd>{e.email ? <a href={`mailto:${e.email}`}>{e.email}</a> : "–"}</dd>
            {e.product && (<><dt>Product</dt><dd>{e.product}</dd></>)}
            {e.position && (<><dt>Position</dt><dd>{e.position}</dd></>)}
            {e.hasFile && (
              <>
                <dt>Resume</dt>
                <dd><a href={`/api/admin/enquiries/${e.id}/file`}>Download {e.fileName}</a>{e.fileSize ? ` (${Math.ceil(e.fileSize / 1024)} KB)` : ""}</dd>
              </>
            )}
            {e.pageUrl && (<><dt>Sent from</dt><dd className="adm-small">{readable(e.pageUrl)}</dd></>)}
          </dl>
          <h2 className="adm-sub">Message</h2>
          <p className="adm-message">{e.message}</p>
        </section>

        <aside className="adm-card adm-side">
          <h2>Status</h2>
          <div className="adm-status-buttons">
            {STATUSES.map(s => (
              <button
                key={s}
                type="button"
                className={e.status === s ? `on s-${s}` : ""}
                disabled={update.isPending}
                onClick={() => update.mutate({ id: e.id, status: s })}
              >
                {STATUS_LABEL[s]}
              </button>
            ))}
          </div>
          <h2 className="adm-sub">Notes</h2>
          <textarea
            className="adm-textarea"
            rows={6}
            value={notes}
            placeholder="Follow-up notes for your team"
            onChange={ev => {
              setNotes(ev.target.value);
              setSaved(false);
            }}
          />
          <button
            className="adm-btn"
            type="button"
            disabled={update.isPending || notes === (e.notes || "")}
            onClick={() => update.mutate({ id: e.id, notes }, { onSuccess: () => setSaved(true) })}
          >
            Save notes
          </button>
          {saved && <p className="adm-ok adm-inline">Saved.</p>}
          {update.error && <p className="adm-error adm-inline">{update.error.message}</p>}
        </aside>
      </div>
    </>
  );
}
