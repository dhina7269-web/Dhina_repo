import { CustomerTracking, EmailField } from "./CustomerTools";
import { useEffect, useRef, useState, type FormEvent } from "react";
import { Link, useLocation, useSearch } from "wouter";
import { trpc, type RouterOutputs } from "@/lib/trpc";
import { initials, useUi } from "./ui";
import { formatInr, greetingName } from "@shared/quote";
import { QUOTE_STATUS_LABEL } from "./Quotes";
import { ORDER_SHORT } from "./Orders";
import { ReplyPicker } from "./SavedReplies";

type Kind = "quote" | "contact" | "job";
type Status = "new" | "contacted" | "closed" | "spam";
type EnquiryRow = {
  id: number;
  kind: Kind;
  name: string;
  phone: string | null;
  email: string | null;
  product: string | null;
  position: string | null;
  message: string | null;
  hasFile: boolean;
  status: Status;
  assignedTo: number | null;
  assigneeName: string | null;
  followUpDate: Date | null;
  seenAt: Date | null;
  hasNewReply: boolean;
  emailVerified: boolean | null;
  cancelledAt: Date | null;
  cancelReason: string | null;
  createdAt: Date;
};

/** Enquiries and job applications share these screens but never one list. */
const AREAS = {
  sales: {
    base: "/admin/enquiries",
    title: "Enquiries",
    intro: "Quote requests and contact messages from the website.",
    one: "enquiry",
    many: "enquiries",
    all: "All enquiries",
    empty: "New messages from the website forms will appear here.",
    search: "Search name, phone, email, product, message",
  },
  jobs: {
    base: "/admin/applications",
    title: "Job applications",
    intro: "Applications sent from the Careers page, with the CV attached.",
    one: "application",
    many: "applications",
    all: "All job applications",
    empty: "Applications sent from the Careers page will appear here.",
    search: "Search name, phone, email, job title, message",
  },
} as const;
type Area = keyof typeof AREAS;
const areaOf = (kind: Kind): Area => (kind === "job" ? "jobs" : "sales");

const KIND_LABEL: Record<Kind, string> = { quote: "Quote", contact: "Contact", job: "Job" };
const STATUS_LABEL: Record<Status, string> = { new: "New", contacted: "Contacted", closed: "Closed", spam: "Spam" };
const STATUSES: Status[] = ["new", "contacted", "closed", "spam"];

const dateFmt = new Intl.DateTimeFormat("en-IN", { day: "numeric", month: "short", year: "numeric", hour: "numeric", minute: "2-digit" });
const fmt = (d: Date | string) => dateFmt.format(new Date(d));
/** A stored UTC time as the value a datetime-local input expects (local time). */
const toLocalInput = (d: Date | string | null | undefined) => {
  if (!d) return "";
  const t = new Date(d);
  return new Date(t.getTime() - t.getTimezoneOffset() * 60000).toISOString().slice(0, 16);
};
const readable = (url: string) => {
  try {
    return decodeURIComponent(url);
  } catch {
    return url;
  }
};

function useFilters(area: Area) {
  const search = useSearch();
  const [, navigate] = useLocation();
  const p = new URLSearchParams(search);
  const status = (STATUSES as string[]).includes(p.get("status") || "") ? (p.get("status") as Status) : undefined;
  const kind = ["quote", "contact"].includes(p.get("kind") || "") ? (p.get("kind") as Kind) : undefined;
  const assignedToParam = p.get("assignedTo");
  const assignedTo = assignedToParam === "unassigned" ? -1 : assignedToParam ? Number(assignedToParam) : undefined;
  const followUp = p.get("followUp") === "true" ? true : undefined;
  const replied = p.get("replied") === "true" ? true : undefined;
  const unverified = p.get("unverified") === "true" ? true : undefined;
  const cancelled = p.get("cancelled") === "true" ? true : undefined;
  const q = p.get("q") || "";
  const page = Math.max(1, Number(p.get("page")) || 1);
  function set(next: Partial<{ status: Status | undefined; kind: Kind | undefined; assignedTo: number | undefined; followUp: boolean | undefined; replied: boolean | undefined; unverified: boolean | undefined; cancelled: boolean | undefined; q: string; page: number }>) {
    const merged = { status, kind, assignedTo, followUp, replied, unverified, cancelled, q, page: 1, ...next };
    const out = new URLSearchParams();
    if (merged.status) out.set("status", merged.status);
    if (merged.kind) out.set("kind", merged.kind);
    if (merged.assignedTo === -1) out.set("assignedTo", "unassigned");
    else if (merged.assignedTo) out.set("assignedTo", String(merged.assignedTo));
    if (merged.followUp) out.set("followUp", "true");
    if (merged.replied) out.set("replied", "true");
    if (merged.unverified) out.set("unverified", "true");
    if (merged.cancelled) out.set("cancelled", "true");
    if (merged.q) out.set("q", merged.q);
    if (merged.page > 1) out.set("page", String(merged.page));
    const qs = out.toString();
    navigate(`${AREAS[area].base}${qs ? `?${qs}` : ""}`);
  }
  return { status, kind, assignedTo, followUp, replied, unverified, cancelled, q, page, set };
}

export function EnquiryList({ area = "sales" }: { area?: Area }) {
  const { status, kind, assignedTo, followUp, replied, unverified, cancelled, q, page, set } = useFilters(area);
  const words = AREAS[area];
  const [text, setText] = useState(q);
  const [selected, setSelected] = useState<Set<number>>(new Set());
  const [bulkStatus, setBulkStatus] = useState<Status | "">("");
  const [bulkAssignedTo, setBulkAssignedTo] = useState<string>("");
  const [bulkEmail, setBulkEmail] = useState(false);
  useEffect(() => setText(q), [q]);
  const filters = { area, kind, q: q || undefined, assignedTo, followUp, replied, unverified, cancelled };
  const counts = trpc.enquiries.counts.useQuery(filters, { placeholderData: prev => prev });
  const users = trpc.users.list.useQuery();
  const list = trpc.enquiries.list.useQuery(
    { ...filters, status, page },
    { placeholderData: prev => prev, refetchInterval: 60_000 }
  );
  const { toast, confirm } = useUi();
  const me = trpc.auth.me.useQuery();
  const isAdmin = me.data?.role === "admin";
  const utils = trpc.useUtils();
  const afterBulk = () => {
    setSelected(new Set());
    void utils.enquiries.list.invalidate();
    void utils.enquiries.counts.invalidate();
    void utils.enquiries.badges.invalidate();
  };
  const bulkUpdate = trpc.enquiries.bulkUpdate.useMutation({ onError: e => toast(e.message, "error") });
  const bulkDelete = trpc.enquiries.bulkDelete.useMutation({ onError: e => toast(e.message, "error") });
  // A selection only makes sense for the rows on screen.
  const viewKey = `${area}|${status}|${kind}|${assignedTo}|${followUp}|${replied}|${unverified}|${cancelled}|${q}|${page}`;
  useEffect(() => setSelected(new Set()), [viewKey]);
  const data = list.data;
  const pages = data ? Math.max(1, Math.ceil(data.total / data.pageSize)) : 1;

  const narrowed = Boolean(kind || q || assignedTo || followUp || replied || unverified || cancelled);
  const clearFilters = () => set({ kind: undefined, q: "", assignedTo: undefined, followUp: undefined, replied: undefined, unverified: undefined, cancelled: undefined });

  const exportParams = new URLSearchParams({ area });
  if (status) exportParams.set("status", status);
  if (kind) exportParams.set("kind", kind);
  if (q) exportParams.set("q", q);
  if (assignedTo === -1) exportParams.set("assignedTo", "unassigned");
  else if (assignedTo) exportParams.set("assignedTo", String(assignedTo));
  if (followUp) exportParams.set("followUp", "true");
  if (replied) exportParams.set("replied", "true");
  if (unverified) exportParams.set("unverified", "true");
  if (cancelled) exportParams.set("cancelled", "true");

  function onSearch(e: FormEvent) {
    e.preventDefault();
    set({ q: text.trim() });
  }

  function toggleSelect(id: number) {
    setSelected(prev => {
      const next = new Set(prev);
      if (next.has(id)) next.delete(id);
      else next.add(id);
      return next;
    });
  }

  function selectAll() {
    if (!data) return;
    if (selected.size === data.rows.length) setSelected(new Set());
    else setSelected(new Set(data.rows.map(e => e.id)));
  }

  function onBulkUpdate() {
    if (!bulkStatus && !bulkAssignedTo) return;
    const ids = Array.from(selected);
    if (!ids.length) return;
    bulkUpdate.mutate(
      {
        ids,
        status: bulkStatus || undefined,
        assignedTo: bulkAssignedTo === "unassign" ? null : bulkAssignedTo ? Number(bulkAssignedTo) : undefined,
        emailCustomers: area === "sales" && Boolean(bulkStatus) && bulkEmail,
      },
      {
        onSuccess: r => {
          setBulkStatus("");
          setBulkAssignedTo("");
          setBulkEmail(false);
          afterBulk();
          toast(`Updated ${r.count} ${r.count === 1 ? words.one : words.many}.`);
        },
      }
    );
  }

  async function onBulkDelete() {
    const ids = Array.from(selected);
    if (!ids.length) return;
    const ok = await confirm({
      title: `Delete ${ids.length} ${ids.length === 1 ? words.one : words.many}?`,
      body: "They are removed for good, together with any attached CV and the customer's emails here. This cannot be undone.",
      confirmLabel: "Delete",
      danger: true,
    });
    if (!ok) return;
    bulkDelete.mutate(
      { ids },
      {
        onSuccess: r => {
          afterBulk();
          toast(`Deleted ${r.count} ${r.count === 1 ? words.one : words.many}.`);
        },
      }
    );
  }

  const c = counts.data;
  const activeTotal = c ? c.new + c.contacted + c.closed : undefined;

  return (
    <>
      <div className="adm-head">
        <div>
          <h1>{words.title}</h1>
          <p className="adm-muted">{words.intro}</p>
        </div>
        <a className="adm-btn adm-btn-ghost" href={`/api/admin/enquiries.csv?${exportParams}`}>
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
          <input className="adm-input" type="search" placeholder={words.search} value={text} onChange={e => setText(e.target.value)} />
          <button className="adm-btn" type="submit">Search</button>
        </form>
        {area === "sales" && (
          <select className="adm-select" value={kind || ""} onChange={e => set({ kind: (e.target.value || undefined) as Kind | undefined })} aria-label="Type">
            <option value="">All types</option>
            <option value="quote">Quote requests</option>
            <option value="contact">Contact messages</option>
          </select>
        )}
        <select className="adm-select" value={assignedTo ? String(assignedTo) : ""} onChange={e => set({ assignedTo: e.target.value === "unassigned" ? -1 : e.target.value ? Number(e.target.value) : undefined })} aria-label="Assignee">
          <option value="">All assignees</option>
          <option value="unassigned">Unassigned</option>
          {users.data?.filter((u: { id: number; name: string; active: boolean }) => u.active).map((u: { id: number; name: string; active: boolean }) => (
            <option key={u.id} value={u.id}>{u.name}</option>
          ))}
        </select>
        <label className="adm-check">
          <input type="checkbox" checked={Boolean(followUp)} onChange={e => set({ followUp: e.target.checked || undefined })} />
          Follow-up due
        </label>
        <label className="adm-check">
          <input type="checkbox" checked={Boolean(replied)} onChange={e => set({ replied: e.target.checked || undefined })} />
          New reply
        </label>
        {area === "sales" && (
          <label className="adm-check">
            <input type="checkbox" checked={Boolean(unverified)} onChange={e => set({ unverified: e.target.checked || undefined })} />
            Email not verified
          </label>
        )}
        {area === "sales" && (
          <label className="adm-check">
            <input type="checkbox" checked={Boolean(cancelled)} onChange={e => set({ cancelled: e.target.checked || undefined })} />
            Cancelled by customer
          </label>
        )}
        {narrowed && (
          <button className="adm-btn adm-btn-ghost" type="button" onClick={clearFilters}>Clear filters</button>
        )}
      </div>

      {selected.size > 0 && (
        <div className="adm-bulkbar" role="region" aria-label="Bulk actions">
          <strong>{selected.size} selected</strong>
          <>
            <select className="adm-select" value={bulkStatus} onChange={e => setBulkStatus(e.target.value as Status | "")}>
              <option value="">Set status…</option>
              {STATUSES.map(s => (
                <option key={s} value={s}>{STATUS_LABEL[s]}</option>
              ))}
            </select>
            <select className="adm-select" value={bulkAssignedTo} onChange={e => setBulkAssignedTo(e.target.value)}>
              <option value="">Assign to…</option>
              <option value="unassign">Unassign</option>
              {users.data?.filter((u: { id: number; name: string; active: boolean }) => u.active).map((u: { id: number; name: string; active: boolean }) => (
                <option key={u.id} value={u.id}>{u.name}</option>
              ))}
            </select>
            {area === "sales" && bulkStatus && bulkStatus !== "spam" && (
              <label className="adm-check">
                <input type="checkbox" checked={bulkEmail} onChange={e => setBulkEmail(e.target.checked)} />
                Email the customers
              </label>
            )}
            <button className="adm-btn adm-btn-sm" onClick={onBulkUpdate} disabled={bulkUpdate.isPending || (!bulkStatus && !bulkAssignedTo)}>
              Apply
            </button>
            {isAdmin && (
              <button className="adm-btn adm-btn-sm adm-btn-danger" onClick={() => void onBulkDelete()} disabled={bulkDelete.isPending}>
                Delete
              </button>
            )}
            <button className="adm-btn adm-btn-sm adm-btn-ghost" onClick={() => setSelected(new Set())}>
              Clear
            </button>
          </>
        </div>
      )}

      {list.isError && <p className="adm-error">{list.error.message}</p>}
      {data && data.rows.length === 0 && (
        <div className="adm-card adm-empty">
          {narrowed ? (
            <>
              <h2>No {words.many} match these filters</h2>
              <p>
                {followUp
                  ? `“Follow-up due” is ticked, so only ${words.many} whose follow-up date has passed are listed.`
                  : "Other ones may be hidden by the filters above."}
              </p>
              <button className="adm-btn" type="button" onClick={clearFilters}>Clear filters</button>
            </>
          ) : status ? (
            <h2>No {words.many} marked “{STATUS_LABEL[status]}”</h2>
          ) : (
            <>
              <h2>No {words.many} yet</h2>
              <p>{words.empty}</p>
            </>
          )}
        </div>
      )}

      {data && data.rows.length > 0 && (
        <div className="adm-list" aria-busy={list.isFetching}>
          <label className="adm-select-all">
            <input
              type="checkbox"
              checked={selected.size === data.rows.length && data.rows.length > 0}
              onChange={selectAll}
            />
            Select all on this page
          </label>
          {data.rows.map((e: EnquiryRow) => (
            <div key={e.id} className={`adm-srow${e.seenAt && !e.hasNewReply ? "" : " is-new"}${selected.has(e.id) ? " is-selected" : ""}`}>
              <label className="adm-srow-check">
                <input
                  type="checkbox"
                  checked={selected.has(e.id)}
                  onChange={() => toggleSelect(e.id)}
                  aria-label={`Select ${words.one} from ${e.name}`}
                />
              </label>
              <Link href={`${words.base}/${e.id}`} className="adm-srow-link">
              <span className="adm-avatar" aria-hidden="true">{initials(e.name)}</span>
              <div className="adm-row-main">
                <div className="adm-row-top">
                  {!e.seenAt && <span className="adm-badge k-unread">Unread</span>}
                  {e.hasNewReply && <span className="adm-badge k-unread">New reply</span>}
                  <span className={`adm-badge k-${e.kind}`}>{KIND_LABEL[e.kind]}</span>
                  <b>{e.name}</b>
                  {e.cancelledAt && <span className="adm-badge k-overdue">Cancelled by customer</span>}
                  {e.emailVerified === false && <span className="adm-badge k-overdue">Email not verified</span>}
                  {e.hasFile && <span className="adm-clip">CV</span>}
                  {e.assigneeName && <span className="adm-muted adm-small">→ {e.assigneeName}</span>}
                  {e.followUpDate && (e.status === "new" || e.status === "contacted") && new Date(e.followUpDate) < new Date() && <span className="adm-badge k-overdue">Overdue</span>}
                </div>
                <div className="adm-row-about">{e.product || e.position || e.message}</div>
                {e.cancelledAt && e.cancelReason && <div className="adm-row-reason">Reason: {e.cancelReason}</div>}
                <div className="adm-row-contact">{[e.phone, e.email].filter(Boolean).join(" · ")}</div>
              </div>
              <div className="adm-row-side">
                <span className={`adm-status s-${e.status}`}>{STATUS_LABEL[e.status]}</span>
                <time>{fmt(e.createdAt)}</time>
              </div>
              </Link>
            </div>
          ))}
        </div>
      )}

      {data && pages > 1 && (
        <div className="adm-pager">
          <button className="adm-btn adm-btn-ghost" type="button" disabled={page <= 1} onClick={() => set({ page: page - 1 })}>Previous</button>
          <span>Page {page} of {pages} · {data.total} {words.many}</span>
          <button className="adm-btn adm-btn-ghost" type="button" disabled={page >= pages} onClick={() => set({ page: page + 1 })}>Next</button>
        </div>
      )}
    </>
  );
}

/** 1 → "1st", 2 → "2nd", 11 → "11th". */
const ordinal = (n: number) => {
  const t = n % 100;
  return `${n}${t >= 11 && t <= 13 ? "th" : ["th", "st", "nd", "rd"][n % 10] ?? "th"}`;
};

type Email = RouterOutputs["enquiries"]["emails"]["rows"][number];
const EMAIL_KIND: Record<string, string> = { quote: "Quotation", quote_reminder: "Quotation reminder" };
const fileSize = (n: number) => (n < 1024 * 1024 ? `${Math.max(1, Math.round(n / 1024))} KB` : `${(n / 1024 / 1024).toFixed(1)} MB`);

/** The emails with this customer, both ways, oldest first. */
function Emails({ rows, canReceive, name, refresh }: { rows: Email[]; canReceive: boolean; name: string; refresh: () => Promise<unknown> }) {
  const { toast } = useUi();
  const check = trpc.enquiries.checkInbox.useMutation({
    onSuccess: async r => {
      await refresh();
      toast(r.added ? `${r.added} new ${r.added === 1 ? "reply" : "replies"} received.` : "No new replies.");
    },
    onError: e => toast(e.message, "error"),
  });
  return (
    <section className="adm-card">
      <div className="adm-card-head">
        <h2>Emails</h2>
        {canReceive && (
          <button type="button" className="adm-btn adm-btn-sm adm-btn-ghost" onClick={() => check.mutate()} disabled={check.isPending}>
            {check.isPending ? "Checking…" : "Check for replies"}
          </button>
        )}
      </div>
      {!rows.length && <p className="adm-muted adm-small">No emails yet. When {name} answers one of ours, it appears here.</p>}
      {rows.length > 0 && (
        <ol className="adm-mails">
          {rows.map(m =>
            m.direction === "in" ? (
              <li key={`in${m.id}`} className="adm-mail is-in">
                <header>
                  <b>{m.fromName || m.fromAddress}</b>
                  {m.automatic && <span className="adm-badge">Automatic</span>}
                  <time>{fmt(m.at)}</time>
                </header>
                <p className="adm-mail-text">{m.text || "(No text)"}</p>
                {m.files.length > 0 && (
                  <ul className="adm-mail-files">
                    {m.files.map((f, i) => (
                      <li key={i}><a href={`/api/admin/enquiry-emails/${m.id}/files/${i}`}>{f.name}</a> <span className="adm-muted">{fileSize(f.size)}</span></li>
                    ))}
                  </ul>
                )}
                {m.full && (
                  <details>
                    <summary>Show the full email</summary>
                    <p className="adm-mail-text">{m.full}</p>
                  </details>
                )}
              </li>
            ) : (
              <li key={`out${m.id}`} className="adm-mail is-out">
                <header>
                  <b>{m.userName || "Staff"}</b>
                  {EMAIL_KIND[m.kind] && <span className="adm-badge">{EMAIL_KIND[m.kind]}</span>}
                  {!m.ok && <span className="adm-badge k-overdue">Not sent</span>}
                  <time>{fmt(m.at)}</time>
                </header>
                {EMAIL_KIND[m.kind] ? (
                  <details>
                    <summary>{m.subject}</summary>
                    <p className="adm-mail-text">{m.body}</p>
                  </details>
                ) : (
                  <p className="adm-mail-text">{m.body}</p>
                )}
                {!m.ok && m.error && <p className="adm-error adm-small">{m.error}</p>}
              </li>
            )
          )}
        </ol>
      )}
    </section>
  );
}

export function EnquiryDetail({ id, area = "sales" }: { id: number; area?: Area }) {
  const utils = trpc.useUtils();
  const q = trpc.enquiries.get.useQuery({ id }, { enabled: Number.isInteger(id) && id > 0, retry: false });
  const users = trpc.users.list.useQuery();
  const me = trpc.auth.me.useQuery();
  const isAdmin = me.data?.role === "admin";
  const { toast, confirm } = useUi();
  const [, navigate] = useLocation();
  const [notes, setNotes] = useState("");
  const [followUpDate, setFollowUpDate] = useState("");
  const [replyBody, setReplyBody] = useState("");
  const [replySubject, setReplySubject] = useState("");
  useEffect(() => {
    if (q.data) {
      setNotes(q.data.notes || "");
      setFollowUpDate(toLocalInput(q.data.followUpDate));
    }
  }, [q.data?.id]); // eslint-disable-line react-hooks/exhaustive-deps

  // Older links (alert emails, activity) open every kind under Enquiries.
  const realArea = q.data ? areaOf(q.data.kind) : area;
  const words = AREAS[realArea];
  useEffect(() => {
    if (realArea !== area) navigate(`${AREAS[realArea].base}/${id}`, { replace: true });
  }, [realArea, area, id]); // eslint-disable-line react-hooks/exhaustive-deps

  // Opening an enquiry marks it as seen (separate from its status).
  const markSeen = trpc.enquiries.markSeen.useMutation({
    onSuccess: () => {
      void utils.enquiries.list.invalidate();
      void utils.enquiries.counts.invalidate();
      void utils.enquiries.badges.invalidate();
    },
  });
  const seenSent = useRef<number | null>(null);
  useEffect(() => {
    if (q.data && !q.data.seenAt && seenSent.current !== q.data.id) {
      seenSent.current = q.data.id;
      markSeen.mutate({ id: q.data.id });
    }
  }, [q.data]); // eslint-disable-line react-hooks/exhaustive-deps

  const update = trpc.enquiries.update.useMutation({
    onSuccess: data => {
      utils.enquiries.get.setData({ id }, data);
      void utils.enquiries.tracking.invalidate({ id });
      void utils.enquiries.list.invalidate();
      void utils.enquiries.counts.invalidate();
      void utils.enquiries.badges.invalidate();
    },
    onError: e => toast(e.message, "error"),
  });
  const remove = trpc.enquiries.delete.useMutation({
    onSuccess: () => {
      void utils.enquiries.list.invalidate();
      void utils.enquiries.counts.invalidate();
      void utils.enquiries.badges.invalidate();
      toast(realArea === "jobs" ? "Application deleted." : "Enquiry deleted.");
      navigate(words.base);
    },
    onError: e => toast(e.message, "error"),
  });
  const duplicates = trpc.enquiries.duplicates.useQuery({ id }, { enabled: Number.isInteger(id) && id > 0 });
  const emails = trpc.enquiries.emails.useQuery({ id }, { enabled: Number.isInteger(id) && id > 0, refetchInterval: 60_000 });
  // Reading the conversation clears the "New reply" mark in the list and menu.
  const markRepliesSeen = trpc.enquiries.markRepliesSeen.useMutation({
    onSuccess: () => {
      void utils.enquiries.list.invalidate();
      void utils.enquiries.badges.invalidate();
    },
  });
  const newestReply = emails.data?.rows.reduce((max, m) => (m.direction === "in" && !m.seenAt ? Math.max(max, m.id) : max), 0) ?? 0;
  useEffect(() => {
    if (newestReply) markRepliesSeen.mutate({ id });
  }, [newestReply, id]); // eslint-disable-line react-hooks/exhaustive-deps
  const customer = trpc.customers.forEnquiry.useQuery({ id }, { enabled: Number.isInteger(id) && id > 0 });
  const enquiryQuotes = trpc.quotes.list.useQuery({ enquiryId: id }, { enabled: Number.isInteger(id) && id > 0 });
  const reply = trpc.enquiries.reply.useMutation({
    onSuccess: () => {
      setReplyBody("");
      setReplySubject("");
      void emails.refetch();
      void utils.enquiries.get.invalidate({ id });
      void utils.enquiries.list.invalidate();
      toast("Reply sent.");
    },
    onError: e => toast(e.message, "error"),
  });

  async function onDelete() {
    const ok = await confirm({
      title: `Delete this ${words.one}?`,
      body: "It is removed for good, together with any attached CV and the customer's emails here. This cannot be undone.",
      confirmLabel: "Delete",
      danger: true,
    });
    if (ok) remove.mutate({ id });
  }

  if (q.isLoading) return <p className="adm-muted">Loading…</p>;
  if (!q.data) {
    return (
      <>
        <p className="adm-error">{q.error?.message || "Enquiry not found."}</p>
        <Link href={words.base}>Back to {words.many}</Link>
      </>
    );
  }
  const e = q.data;
  const detailsDirty = notes !== (e.notes || "") || followUpDate !== toLocalInput(e.followUpDate);

  const phoneDigits = e.phone?.replace(/[^0-9]/g, "") || "";
  // Ready-made opening line, so following up on WhatsApp is one tap.
  const waText = `Hi ${greetingName(e.name) || "there"}, this is OPRL Biosciences following up on your enquiry${e.product ? ` about ${e.product}` : ""}.`;
  const whatsappUrl = phoneDigits
    ? `https://wa.me/${phoneDigits.length === 10 ? "91" + phoneDigits : phoneDigits}?text=${encodeURIComponent(waText)}`
    : "";
  const c = customer.data;

  return (
    <>
      <Link href={words.base} className="adm-back">← {words.all}</Link>
      <div className="adm-head">
        <div>
          <h1>{e.name}</h1>
          <p className="adm-muted">
            <span className={`adm-badge k-${e.kind}`}>{KIND_LABEL[e.kind]}</span> Received {fmt(e.createdAt)}
            {c && c.total > 0 && e.kind !== "job" && (
              <>
                {" · "}
                <Link href={`/admin/customers/${encodeURIComponent(c.key)}`}>
                  {c.total > 1 ? `${ordinal(c.nth)} of ${c.total} enquiries from this customer` : "First enquiry from this customer"}
                  {c.quotes ? ` · ${c.quotes} quote${c.quotes === 1 ? "" : "s"}` : ""}
                </Link>
              </>
            )}
          </p>
        </div>
      </div>

      {e.cancelledAt && (
        <div className="adm-error adm-cancelled" role="status">
          <b>Cancelled by the customer on {fmt(e.cancelledAt)}</b>
          <p>Reason: {e.cancelReason || "–"}</p>
          <p className="adm-small">The enquiry was closed, and quotes waiting for an answer were marked as Lost. If they change their mind, set the status to Contacted; that removes this note.</p>
        </div>
      )}

      <div className="adm-detail">
        <div className="adm-stack">
        <section className="adm-card">
          <dl className="adm-dl">
            <dt>Phone</dt>
            <dd>
              {e.phone ? (
                <>
                  <a href={`tel:${e.phone.replace(/[^0-9+]/g, "")}`}>{e.phone}</a>
                  {whatsappUrl && (
                    <>
                      {" · "}
                      <a href={whatsappUrl} target="_blank" rel="noopener noreferrer">WhatsApp</a>
                    </>
                  )}
                </>
              ) : "–"}
            </dd>
            <dt>Email</dt>
            <dd>
              {e.kind === "job" ? (e.email ? <a href={`mailto:${e.email}`}>{e.email}</a> : "–") : <EmailField key={e.id} id={e.id} email={e.email} verified={e.emailVerified} />}
            </dd>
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

        {emails.data && (emails.data.rows.length > 0 || emails.data.canReceive) && e.email && (
          <Emails rows={emails.data.rows} canReceive={emails.data.canReceive} name={e.name} refresh={() => emails.refetch()} />
        )}

        <section className="adm-card">
          <h2>Reply by email</h2>
          {e.email ? (
            <form
              onSubmit={ev => {
                ev.preventDefault();
                if (!replyBody.trim()) return;
                reply.mutate({ id: e.id, subject: replySubject.trim() || undefined, body: replyBody });
              }}
            >
              <ReplyPicker
                fill={{ name: greetingName(e.name) || "Sir/Madam", product: e.product || e.position || "your request" }}
                text={replyBody}
                onPick={setReplyBody}
              />
              <input
                className="adm-input"
                placeholder={`Subject (default: Re: your ${e.product || e.position || "enquiry"})`}
                value={replySubject}
                onChange={ev => setReplySubject(ev.target.value)}
                maxLength={300}
              />
              <textarea
                className="adm-textarea"
                rows={5}
                value={replyBody}
                onChange={ev => setReplyBody(ev.target.value)}
                placeholder={`Write your reply to ${e.email}…`}
                required
              />
              <button className="adm-btn adm-btn-sm" type="submit" disabled={reply.isPending || !replyBody.trim()}>
                {reply.isPending ? "Sending…" : `Send to ${e.email}`}
              </button>
              <p className="adm-hint">Sent from the server's mailbox; the {words.one} is marked “Contacted” if it was still new.</p>
            </form>
          ) : (
            <p className="adm-muted adm-small">No email address on this enquiry — call or WhatsApp instead.</p>
          )}
        </section>

        {e.kind !== "job" && (
          <section className="adm-card">
            <div className="adm-card-head">
              <h2>Quotations</h2>
              <Link href={`/admin/quotes/new?enquiry=${e.id}`} className="adm-btn adm-btn-sm">Create quote</Link>
            </div>
            {enquiryQuotes.data && enquiryQuotes.data.rows.length === 0 && (
              <p className="adm-muted adm-small">No quote yet. Build one with prices from the catalogue and email it from here.</p>
            )}
            {enquiryQuotes.data && enquiryQuotes.data.rows.length > 0 && (
              <ul className="adm-dup-list">
                {enquiryQuotes.data.rows.map(qt => (
                  <li key={qt.id}>
                    <Link href={`/admin/quotes/${qt.id}`} className="adm-dup-link">{qt.number}</Link>
                    <span className="adm-muted adm-small">
                      {" "}— {QUOTE_STATUS_LABEL[qt.status]} · {formatInr(qt.totals.total)} · {fmt(qt.sentAt ?? qt.createdAt)}
                    </span>
                    {qt.order && <>{" "}<Link href={`/admin/orders/${qt.order.id}`} className="adm-dup-link">Order {qt.order.number}: {ORDER_SHORT[qt.order.status]}</Link></>}
                  </li>
                ))}
              </ul>
            )}
          </section>
        )}

        {duplicates.data && duplicates.data.length > 0 && (
          <section className="adm-card">
            <h2>Earlier enquiries from this person</h2>
            <p className="adm-muted adm-small">Same email or phone number — check before replying so you don't send the same answer twice.</p>
            <ul className="adm-dup-list">
              {duplicates.data.map(d => (
                <li key={d.id}>
                  <Link href={`${AREAS[areaOf(d.kind)].base}/${d.id}`} className="adm-dup-link">
                    #{d.id} · {KIND_LABEL[d.kind]} · {STATUS_LABEL[d.status]} · {fmt(d.createdAt)}
                  </Link>
                  <span className="adm-muted adm-small">
                    {" "}— {d.name}
                    {d.product ? ` · ${d.product}` : ""}
                  </span>
                </li>
              ))}
            </ul>
          </section>
        )}

        </div>

        <aside className="adm-card adm-side">
          <h2>Status</h2>
          <div className="adm-status-buttons">
            {STATUSES.map(s => (
              <button
                key={s}
                type="button"
                className={e.status === s ? `on s-${s}` : ""}
                disabled={update.isPending}
                onClick={() => update.mutate({ id: e.id, status: s }, { onSuccess: () => toast(`Marked as ${STATUS_LABEL[s].toLowerCase()}.`) })}
              >
                {STATUS_LABEL[s]}
              </button>
            ))}
          </div>
          {e.kind !== "job" && e.source === "website" && <CustomerTracking id={e.id} name={e.name} email={e.email} phoneDigits={phoneDigits.length === 10 ? `91${phoneDigits}` : phoneDigits} />}

          <h2 className="adm-sub">Assignment</h2>
          <select
            className="adm-select"
            value={e.assignedTo ? String(e.assignedTo) : ""}
            onChange={ev =>
              update.mutate(
                { id: e.id, assignedTo: ev.target.value ? Number(ev.target.value) : null },
                { onSuccess: d => toast(d.assigneeName ? `Assigned to ${d.assigneeName}.` : "Unassigned.") }
              )
            }
            disabled={update.isPending}
          >
            <option value="">Unassigned</option>
            {users.data?.filter((u: { id: number; name: string; active: boolean }) => u.active).map((u: { id: number; name: string; active: boolean }) => (
              <option key={u.id} value={u.id}>{u.name}</option>
            ))}
          </select>

          <p className="adm-hint">Status and assignment save as soon as you change them.</p>

          <form
            onSubmit={ev => {
              ev.preventDefault();
              update.mutate(
                {
                  id: e.id,
                  notes,
                  // datetime-local is local time; the server stores UTC.
                  followUpDate: followUpDate ? new Date(followUpDate).toISOString() : null,
                },
                { onSuccess: () => toast("Follow-up and notes saved.") }
              );
            }}
          >
            <h2 className="adm-sub">Follow-up</h2>
            <div className="adm-inline-row">
              <input
                type="datetime-local"
                className="adm-input"
                value={followUpDate}
                onChange={ev => setFollowUpDate(ev.target.value)}
                aria-label="Follow-up date and time"
              />
              {followUpDate && (
                <button type="button" className="adm-btn adm-btn-ghost adm-btn-sm" onClick={() => setFollowUpDate("")}>
                  Clear
                </button>
              )}
            </div>
            {e.followUpDate && (
              <p className="adm-muted adm-small">
                {new Date(e.followUpDate) < new Date() ? "Overdue: " : "Due: "}
                {fmt(e.followUpDate)}
              </p>
            )}

            <h2 className="adm-sub">Notes</h2>
            <textarea
              className="adm-textarea"
              rows={6}
              value={notes}
              placeholder="Follow-up notes for your team"
              onChange={ev => setNotes(ev.target.value)}
            />
            <button className="adm-btn" type="submit" disabled={update.isPending || !detailsDirty}>
              {update.isPending ? "Saving…" : "Save follow-up & notes"}
            </button>
            {detailsDirty && <p className="adm-muted adm-small">Unsaved changes.</p>}
          </form>

          {isAdmin && (
            <>
              <h2 className="adm-sub">Danger zone</h2>
              <button className="adm-btn adm-btn-danger adm-btn-sm" type="button" disabled={remove.isPending} onClick={() => void onDelete()}>
                Delete {words.one}
              </button>
            </>
          )}
        </aside>
      </div>
    </>
  );
}
