import { useEffect, useMemo, useRef, useState, type FormEvent } from "react";
import { Link, useLocation, useSearch } from "wouter";
import { trpc } from "@/lib/trpc";
import { bankRows, formatInr, greetingName, lineTotal, parsePrice, quoteTotals, type QuoteLine } from "@shared/quote";
import { quantityNumber, quoteItems } from "@shared/enquiry";
import { useUi } from "./ui";
import { useLeaveGuard } from "./Products";

export type QuoteStatus = "draft" | "sent" | "accepted" | "lost";
export const QUOTE_STATUS_LABEL: Record<QuoteStatus, string> = {
  draft: "Draft",
  sent: "Sent",
  accepted: "Won",
  lost: "Lost",
};
export const STATUS_CLASS: Record<QuoteStatus, string> = { draft: "s-new", sent: "s-contacted", accepted: "s-closed", lost: "s-spam" };
const STATUSES: QuoteStatus[] = ["draft", "sent", "accepted", "lost"];

const fmt = (d?: Date | string | null) =>
  d ? new Date(d).toLocaleDateString("en-IN", { day: "numeric", month: "short", year: "numeric" }) : "—";
const toDateInput = (d?: Date | string | null) => {
  if (!d) return "";
  const x = new Date(d);
  return `${x.getFullYear()}-${String(x.getMonth() + 1).padStart(2, "0")}-${String(x.getDate()).padStart(2, "0")}`;
};
const inDays = (n: number) => toDateInput(new Date(Date.now() + n * 86_400_000));

// ---------------------------------------------------------------- list

export function QuoteList() {
  const search = useSearch();
  const [, navigate] = useLocation();
  const params = new URLSearchParams(search);
  const status = (params.get("status") as QuoteStatus | null) || undefined;
  const page = Math.max(1, Number(params.get("page")) || 1);
  const [q, setQ] = useState(params.get("q") || "");
  const list = trpc.quotes.list.useQuery({ status, q: params.get("q") || undefined, page }, { placeholderData: p => p });

  const set = (next: Record<string, string | number | undefined>) => {
    const p = new URLSearchParams(search);
    for (const [k, v] of Object.entries(next)) {
      if (v === undefined || v === "") p.delete(k);
      else p.set(k, String(v));
    }
    if (!("page" in next)) p.delete("page");
    navigate(`/admin/quotes${p.toString() ? `?${p}` : ""}`);
  };

  const data = list.data;
  const pages = data ? Math.max(1, Math.ceil(data.total / data.pageSize)) : 1;

  return (
    <>
      <div className="adm-head">
        <div>
          <h1>Quotations</h1>
          <p className="adm-muted">Price quotes sent to customers. Start one from an enquiry to fill in the customer.</p>
        </div>
        <div className="adm-head-actions">
          <Link href="/admin/quotes/details" className="adm-btn adm-btn-ghost">GST and bank details</Link>
          <Link href="/admin/quotes/new" className="adm-btn">New quote</Link>
        </div>
      </div>

      <QuoteFollowUps />

      <div className="adm-tabs" role="tablist">
        <button type="button" role="tab" aria-selected={!status} className={!status ? "on" : ""} onClick={() => set({ status: undefined })}>All</button>
        {STATUSES.map(s => (
          <button key={s} type="button" role="tab" aria-selected={status === s} className={status === s ? "on" : ""} onClick={() => set({ status: s })}>
            {QUOTE_STATUS_LABEL[s]}
          </button>
        ))}
      </div>

      <div className="adm-filters">
        <form
          className="adm-search"
          onSubmit={e => {
            e.preventDefault();
            set({ q: q.trim() || undefined });
          }}
        >
          <input className="adm-input" type="search" placeholder="Customer, company, email or product" value={q} onChange={e => setQ(e.target.value)} />
          <button className="adm-btn" type="submit">Search</button>
        </form>
      </div>

      {list.isError && <p className="adm-error">{list.error.message}</p>}
      {data && data.rows.length === 0 && (
        <div className="adm-card adm-empty">
          <h2>No quotations yet</h2>
          <p className="adm-muted">Open an enquiry and choose “Create quote”, or start a blank one.</p>
        </div>
      )}
      {data && data.rows.length > 0 && (
        <section className="adm-card">
          <div className="adm-users-table-wrap">
            <table className="adm-table">
              <thead>
                <tr>
                  <th>Quote</th>
                  <th>Customer</th>
                  <th>Items</th>
                  <th className="adm-num">Total</th>
                  <th>Status</th>
                  <th>Date</th>
                </tr>
              </thead>
              <tbody>
                {data.rows.map(r => (
                  <tr key={r.id}>
                    <td><Link href={`/admin/quotes/${r.id}`}><b>{r.number}</b></Link></td>
                    <td>
                      {r.customerName}
                      {r.customerCompany && <div className="adm-muted adm-small">{r.customerCompany}</div>}
                    </td>
                    <td className="adm-small">
                      {r.items[0]?.name}
                      {r.items.length > 1 && <span className="adm-muted"> +{r.items.length - 1} more</span>}
                    </td>
                    <td className="adm-num">{formatInr(r.totals.total)}</td>
                    <td><span className={`adm-status ${STATUS_CLASS[r.status]}`}>{QUOTE_STATUS_LABEL[r.status]}</span></td>
                    <td className="adm-muted adm-small">{fmt(r.sentAt ?? r.createdAt)}{r.createdByName ? ` · ${r.createdByName}` : ""}</td>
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

// ------------------------------------------------------------- follow-up

const daysSince = (d: Date | string) => Math.floor((Date.now() - new Date(d).getTime()) / 86_400_000);

/** Sent quotes nobody has answered, with a one-click reminder. Shows nothing when there are none. */
export function QuoteFollowUps() {
  const { toast, confirm } = useUi();
  const utils = trpc.useUtils();
  const q = trpc.quotes.followUps.useQuery();
  const remind = trpc.quotes.remind.useMutation({
    onSuccess: r => {
      void utils.quotes.invalidate();
      toast(`Reminder sent to ${r.email}.`);
    },
    onError: e => toast(e.message, "error"),
  });
  if (!q.data?.length) return null;
  return (
    <section className="adm-card">
      <h2>Quotes to follow up</h2>
      <p className="adm-muted adm-card-sub">Sent, but no answer for 3 days or more.</p>
      <ul className="adm-follow">
        {q.data.map(r => {
          const expired = Boolean(r.validUntil && new Date(r.validUntil) < new Date());
          const days = daysSince(r.sentAt!);
          return (
            <li key={r.id}>
              <div>
                <Link href={`/admin/quotes/${r.id}`}><b>{r.customerCompany || r.customerName}</b></Link>
                <span className="adm-muted adm-small">
                  {[
                    r.number,
                    formatInr(r.totals.total),
                    `sent ${days} day${days === 1 ? "" : "s"} ago`,
                    r.lastReminderAt && `reminded ${fmt(r.lastReminderAt)}`,
                    expired && `expired ${fmt(r.validUntil)}`,
                  ].filter(Boolean).join(" · ")}
                </span>
              </div>
              {r.customerEmail && !expired ? (
                <button
                  type="button"
                  className="adm-btn adm-btn-sm"
                  disabled={remind.isPending}
                  onClick={async () => {
                    const ok = await confirm({
                      title: "Send a reminder?",
                      body: `${r.customerEmail} gets quotation ${r.number} again, with a short note asking whether they would like to go ahead.`,
                      confirmLabel: "Send reminder",
                    });
                    if (ok) remind.mutate({ id: r.id });
                  }}
                >
                  {remind.isPending && remind.variables.id === r.id ? "Sending…" : "Send reminder"}
                </button>
              ) : (
                <Link href={`/admin/quotes/${r.id}`} className="adm-btn adm-btn-sm adm-btn-ghost">{expired ? "Make a new version" : "Open: no email"}</Link>
              )}
            </li>
          );
        })}
      </ul>
    </section>
  );
}

// ---------------------------------------------------------------- editor

type Form = {
  enquiryId: number | null;
  customerName: string;
  customerCompany: string;
  customerEmail: string;
  customerPhone: string;
  customerGstin: string;
  items: QuoteLine[];
  gstPct: number;
  validUntil: string;
  notes: string;
};

const emptyForm = (): Form => ({
  enquiryId: null,
  customerName: "",
  customerCompany: "",
  customerEmail: "",
  customerPhone: "",
  customerGstin: "",
  items: [],
  gstPct: 18,
  validUntil: inDays(30),
  notes: "",
});

function ProductPicker({ onPick }: { onPick: (line: QuoteLine) => void }) {
  const [q, setQ] = useState("");
  const [open, setOpen] = useState(false);
  const [debounced, setDebounced] = useState("");
  useEffect(() => {
    const t = setTimeout(() => setDebounced(q.trim()), 200);
    return () => clearTimeout(t);
  }, [q]);
  const results = trpc.quotes.productSearch.useQuery({ q: debounced }, { enabled: debounced.length >= 2 });
  const pick = (p: { id?: number; name: string; price?: string | null; unit?: string | null; hsn?: string | null }) => {
    onPick({ productId: p.id, name: p.name, qty: 1, unit: p.unit || "", unitPrice: parsePrice(p.price), discountPct: 0, hsn: p.hsn || "" });
    setQ("");
    setOpen(false);
  };
  return (
    <div className="adm-search" style={{ position: "relative" }}>
      <input
        className="adm-input"
        placeholder="Add a product: type its name…"
        value={q}
        onChange={e => {
          setQ(e.target.value);
          setOpen(true);
        }}
        onFocus={() => setOpen(true)}
        onBlur={() => setTimeout(() => setOpen(false), 150)}
        onKeyDown={e => {
          if (e.key === "Enter") {
            e.preventDefault();
            const first = results.data?.[0];
            if (first) pick(first);
          }
        }}
        aria-label="Add a product"
      />
      <button type="button" className="adm-btn adm-btn-ghost" onClick={() => q.trim() && pick({ name: q.trim() })} title="Add a line that isn't in the catalogue">
        Add as typed
      </button>
      {open && results.data && results.data.length > 0 && (
        <div className="adm-autocomplete" role="listbox">
          {results.data.map(p => (
            <div key={p.id} role="option" aria-selected={false} className="adm-sugg" onMouseDown={() => pick(p)}>
              {p.name}
              <span className="adm-muted">
                {" · "}
                {p.price ? `Rs ${p.price}${p.unit ? ` / ${p.unit}` : ""}` : "no price"}
                {p.availability === "discontinued" ? " · discontinued" : p.availability === "out_of_stock" ? " · out of stock" : ""}
                {p.hidden ? " · hidden" : ""}
              </span>
            </div>
          ))}
        </div>
      )}
    </div>
  );
}

/** Where this quote stands, what to do next and what the customer sees. */
const NEXT_STEP: Record<"new" | "draft" | "sent" | "accepted" | "lost", string> = {
  new: "Fill in the items and save. Saving makes a draft; the customer does not see it yet.",
  draft: "Only your team can see this draft. Send it with “Send by email”: the customer gets the full quotation in their inbox, with a button to accept it online. If you give it by WhatsApp or as a PDF instead, press “Mark as sent” afterwards.",
  sent: "The customer has the quotation. If they accept it online, it is marked won by itself and you get an email. If they answer by email, phone or WhatsApp, press “Mark won” or “Mark lost” at the bottom of this page. If they ask for a change, press “Copy as new version” and send that.",
  accepted: "The customer accepted. Arrange the payment and delivery with them.",
  lost: "The customer did not go ahead. Use “Copy as new version” if they come back.",
};

function NextStep({ status, fromEnquiry }: { status: keyof typeof NEXT_STEP; fromEnquiry: boolean }) {
  const at = { new: 0, draft: 1, sent: 2, accepted: 3, lost: 3 }[status];
  return (
    <section className="adm-card">
      <h2>What happens next</h2>
      <ol className="adm-flow">
        {["Prepare the quote", "Send it to the customer", "Wait for their answer", status === "lost" ? "Lost" : "Won or lost"].map((s, i) => (
          <li key={s} className={i < at ? "is-done" : i === at ? "is-now" : ""} aria-current={i === at ? "step" : undefined}>{s}</li>
        ))}
      </ol>
      <p className="adm-small">{NEXT_STEP[status]}</p>
      {fromEnquiry && <p className="adm-muted adm-small">The customer can also follow the progress on the request page linked in their enquiry email.</p>}
    </section>
  );
}

export function QuoteEdit({ id }: { id: string }) {
  const isNew = id === "new";
  const dbId = isNew ? 0 : Number(id);
  const search = useSearch();
  const fromEnquiry = Number(new URLSearchParams(search).get("enquiry")) || 0;
  const [, navigate] = useLocation();
  const { toast, confirm } = useUi();
  const utils = trpc.useUtils();
  const me = trpc.auth.me.useQuery();

  const quote = trpc.quotes.get.useQuery({ id: dbId }, { enabled: dbId > 0, retry: false });
  const enquiry = trpc.enquiries.get.useQuery({ id: fromEnquiry }, { enabled: isNew && fromEnquiry > 0, retry: false });
  const enquiryProduct = enquiry.data?.product?.trim() || "";
  // A request from the quote panel lists its products and quantities; older ones name one product.
  const requested = useMemo(() => {
    const listed = quoteItems(enquiry.data?.message);
    return listed.length ? listed.map(it => ({ name: it.name, qty: quantityNumber(it.quantity) })) : enquiryProduct ? [{ name: enquiryProduct, qty: 1 }] : [];
  }, [enquiry.data?.message, enquiryProduct]);
  const productMatch = trpc.quotes.productsByName.useQuery({ names: requested.map(r => r.name) }, { enabled: isNew && requested.length > 0 });

  const [form, setForm] = useState<Form>(emptyForm);
  const [baseline, setBaseline] = useState(() => JSON.stringify(emptyForm()));
  const loaded = useRef<string>("");

  // Fill the form once: from the saved quote, or from the enquiry for a new one.
  useEffect(() => {
    if (!isNew && quote.data && loaded.current !== `q${quote.data.id}-${quote.data.updatedAt}`) {
      const d = quote.data;
      const next: Form = {
        enquiryId: d.enquiryId,
        customerName: d.customerName,
        customerCompany: d.customerCompany ?? "",
        customerEmail: d.customerEmail ?? "",
        customerPhone: d.customerPhone ?? "",
        customerGstin: d.customerGstin ?? "",
        items: d.items,
        gstPct: d.gstPct,
        validUntil: toDateInput(d.validUntil),
        notes: d.notes ?? "",
      };
      loaded.current = `q${d.id}-${d.updatedAt}`;
      setForm(next);
      setBaseline(JSON.stringify(next));
    }
  }, [isNew, quote.data]);
  useEffect(() => {
    if (!isNew || !fromEnquiry || !enquiry.data || loaded.current === `e${fromEnquiry}`) return;
    if (requested.length && productMatch.isLoading) return;
    const e = enquiry.data;
    const items: QuoteLine[] = requested.map(({ name, qty }) => {
      const match = productMatch.data?.find(p => p.name.trim().toLowerCase() === name.trim().toLowerCase());
      return match
        ? { productId: match.id, name: match.name, qty, unit: match.unit || "", unitPrice: parsePrice(match.price), discountPct: 0, hsn: match.hsn || "" }
        : { name, qty, unit: "", unitPrice: 0, discountPct: 0 };
    });
    const next: Form = {
      ...emptyForm(),
      enquiryId: e.id,
      customerName: e.name,
      customerCompany: e.company ?? "",
      customerEmail: e.email ?? "",
      customerPhone: e.phone ?? "",
      items,
    };
    loaded.current = `e${fromEnquiry}`;
    setForm(next);
    setBaseline(JSON.stringify(emptyForm()));
  }, [isNew, fromEnquiry, enquiry.data, requested, productMatch.isLoading, productMatch.data]);

  // The usual terms start off every new quote.
  const details = trpc.quotes.details.useQuery();
  const termsFilled = useRef(false);
  useEffect(() => {
    const terms = details.data?.terms;
    if (!isNew || !terms || termsFilled.current) return;
    if (fromEnquiry && enquiry.isLoading) return;
    if (fromEnquiry && enquiry.data && loaded.current !== `e${fromEnquiry}`) return;
    termsFilled.current = true;
    setForm(f => (f.notes ? f : { ...f, notes: terms }));
    setBaseline(b => JSON.stringify({ ...JSON.parse(b), notes: terms }));
  }, [isNew, details.data, fromEnquiry, enquiry.isLoading, enquiry.data, form]);

  const editable = isNew || quote.data?.status === "draft";
  const dirty = editable && JSON.stringify(form) !== baseline;
  useLeaveGuard(dirty);

  const totals = useMemo(() => quoteTotals(form.items, form.gstPct), [form.items, form.gstPct]);
  const setLine = (i: number, patch: Partial<QuoteLine>) =>
    setForm(f => ({ ...f, items: f.items.map((l, j) => (j === i ? { ...l, ...patch } : l)) }));

  const afterSave = (d: { id: number }) => {
    void utils.quotes.list.invalidate();
    void utils.quotes.get.invalidate({ id: d.id });
  };
  const create = trpc.quotes.create.useMutation({
    onSuccess: d => {
      afterSave(d);
      setBaseline(JSON.stringify(form));
      toast(`Saved as ${d.number}.`);
      navigate(`/admin/quotes/${d.id}`, { replace: true });
    },
    onError: e => toast(e.message, "error"),
  });
  const update = trpc.quotes.update.useMutation({
    onSuccess: d => {
      afterSave(d);
      setBaseline(JSON.stringify(form));
      toast("Draft saved.");
    },
    onError: e => toast(e.message, "error"),
  });
  const setStatus = trpc.quotes.setStatus.useMutation({
    onSuccess: d => {
      afterSave(d);
      void utils.enquiries.invalidate();
      void utils.orders.invalidate();
      toast(d.order ? `Won. Order ${d.order.number} is ready to be packed.` : `Marked as ${QUOTE_STATUS_LABEL[d.status].toLowerCase()}.`);
    },
    onError: e => toast(e.message, "error"),
  });
  const duplicate = trpc.quotes.duplicate.useMutation({
    onSuccess: d => {
      afterSave(d);
      toast(`Copied as ${d.number} — edit and send it.`);
      navigate(`/admin/quotes/${d.id}`);
    },
    onError: e => toast(e.message, "error"),
  });
  const remove = trpc.quotes.remove.useMutation({
    onSuccess: () => {
      void utils.quotes.list.invalidate();
      toast("Quote deleted.");
      navigate(form.enquiryId ? `/admin/enquiries/${form.enquiryId}` : "/admin/quotes");
    },
    onError: e => toast(e.message, "error"),
  });
  const send = trpc.quotes.send.useMutation({
    onSuccess: d => {
      afterSave(d);
      void utils.enquiries.invalidate();
      setSending(false);
      toast(`Quote emailed to ${d.customerEmail}.`);
    },
    onError: e => toast(e.message, "error"),
  });

  const [sending, setSending] = useState(false);
  const [message, setMessage] = useState("");
  useEffect(() => {
    if (sending && !message) {
      setMessage(
        `Dear ${greetingName(form.customerName) || "Sir/Madam"},\n\nThank you for your enquiry. Please find our quotation below. Feel free to reply to this email or call us with any questions.\n\nRegards,\n${me.data?.name ?? ""}\nOPRL Biosciences`
      );
    }
  }, [sending]); // eslint-disable-line react-hooks/exhaustive-deps

  const payload = () => ({
    enquiryId: form.enquiryId,
    customerName: form.customerName,
    customerCompany: form.customerCompany,
    customerEmail: form.customerEmail,
    customerPhone: form.customerPhone,
    customerGstin: form.customerGstin.trim().toUpperCase(),
    items: form.items.map(l => ({ ...l, qty: Number(l.qty) || 0, unitPrice: Number(l.unitPrice) || 0, discountPct: Number(l.discountPct) || 0 })),
    gstPct: Number(form.gstPct) || 0,
    notes: form.notes,
    validUntil: form.validUntil ? new Date(`${form.validUntil}T23:59:59`) : null,
  });

  function onSave(e?: FormEvent) {
    e?.preventDefault();
    if (!form.items.length) {
      toast("Add at least one item.", "error");
      return;
    }
    if (isNew) create.mutate(payload());
    else update.mutate({ id: dbId, ...payload() });
  }

  async function onDelete() {
    const ok = await confirm({
      title: "Delete this quote?",
      body: quote.data?.status === "draft" ? "The draft is removed." : "This quote was sent to the customer. Deleting it removes the record for good.",
      confirmLabel: "Delete",
      danger: true,
    });
    if (ok) remove.mutate({ id: dbId });
  }

  function whatsappShare() {
    const lines = form.items.map((l, i) => `${i + 1}. ${l.name} — ${l.qty} ${l.unit} × ${formatInr(l.unitPrice)}${l.discountPct ? ` less ${l.discountPct}%` : ""} = ${formatInr(lineTotal(l))}`);
    const text = [
      `Quotation ${quote.data?.number ?? ""} from OPRL Biosciences`,
      "",
      ...lines,
      "",
      `Subtotal: ${formatInr(totals.subtotal)}`,
      `GST ${form.gstPct}%: ${formatInr(totals.gst)}`,
      `Total: ${formatInr(totals.total)}`,
      form.validUntil ? `Valid until ${fmt(form.validUntil)}` : "",
      quote.data?.link ? `View and accept online: ${quote.data.link}` : "",
    ]
      .filter(l => l !== "")
      .join("\n");
    const digits = form.customerPhone.replace(/\D/g, "");
    const to = digits.length === 10 ? `91${digits}` : digits;
    window.open(`https://wa.me/${to}?text=${encodeURIComponent(text)}`, "_blank", "noopener");
  }

  if (!isNew && quote.isLoading) return <p className="adm-muted">Loading…</p>;
  if (!isNew && !quote.data) {
    return (
      <>
        <p className="adm-error">{quote.error?.message || "Quote not found."}</p>
        <Link href="/admin/quotes">Back to quotations</Link>
      </>
    );
  }
  const d = quote.data;
  const busy = create.isPending || update.isPending;

  return (
    <>
      <Link href={form.enquiryId ? `/admin/enquiries/${form.enquiryId}` : "/admin/quotes"} className="adm-back">
        ← {form.enquiryId ? "Back to the enquiry" : "All quotations"}
      </Link>
      <div className="adm-head">
        <div>
          <h1>{isNew ? "New quotation" : d!.number}</h1>
          <p className="adm-muted">
            {d ? (
              <>
                <span className={`adm-status ${STATUS_CLASS[d.status]}`}>{QUOTE_STATUS_LABEL[d.status]}</span>{" "}
                Created {fmt(d.createdAt)}{d.createdByName ? ` by ${d.createdByName}` : ""}
                {d.sentAt ? ` · sent ${fmt(d.sentAt)}` : ""}
              </>
            ) : (
              "Prices come from the catalogue; change them freely for this customer."
            )}
          </p>
        </div>
        {d && (
          <div className="adm-head-actions">
            {d.order && <Link href={`/admin/orders/${d.order.id}`} className="adm-btn">Order {d.order.number}</Link>}
            {d.status === "accepted" && !d.order && (
              <button className="adm-btn" type="button" disabled={setStatus.isPending} onClick={() => setStatus.mutate({ id: d.id, status: "accepted" })}>Make the order</button>
            )}
            <a className="adm-btn adm-btn-ghost" href={`/admin/quotes/${d.id}/print`} target="_blank" rel="noopener">Print / PDF</a>
            {d.link && d.status === "sent" && (
              <button
                className="adm-btn adm-btn-ghost"
                type="button"
                title="The page where the customer reads and accepts this quote"
                onClick={() => {
                  const copied = navigator.clipboard?.writeText(d.link) ?? Promise.reject();
                  copied.then(() => toast("Customer link copied."), () => toast(d.link, "info"));
                }}
              >
                Copy customer link
              </button>
            )}
            {form.customerPhone && <button className="adm-btn adm-btn-ghost" type="button" onClick={whatsappShare}>WhatsApp</button>}
            {d.status !== "accepted" && d.status !== "lost" && (
              <button className="adm-btn" type="button" disabled={dirty} title={dirty ? "Save the draft first" : undefined} onClick={() => setSending(s => !s)}>
                {d.status === "draft" ? "Send by email" : "Send again"}
              </button>
            )}
          </div>
        )}
      </div>

      {sending && d && (
        <section className="adm-card">
          <h2>Email this quote to {form.customerEmail || "the customer"}</h2>
          {!form.customerEmail && <p className="adm-error">Add the customer's email address and save first.</p>}
          <label className="adm-field">
            <span>Message above the quotation</span>
            <textarea className="adm-textarea" rows={7} value={message} onChange={e => setMessage(e.target.value)} maxLength={3000} />
          </label>
          <p className="adm-muted adm-small">The items, totals and terms are added below your message as a formatted table. Replies come to the site's email address.</p>
          <div className="adm-form-actions">
            <button className="adm-btn" type="button" disabled={send.isPending || !form.customerEmail || !message.trim()} onClick={() => send.mutate({ id: d.id, message })}>
              {send.isPending ? "Sending…" : "Send quote"}
            </button>
            <button className="adm-btn adm-btn-ghost" type="button" onClick={() => setSending(false)}>Cancel</button>
          </div>
        </section>
      )}

      {!editable && d && (
        <div className="adm-banner" role="status">
          This quote has been sent, so it's kept exactly as the customer received it. To change prices or items, make a copy.{" "}
          <button className="adm-btn adm-btn-sm" type="button" disabled={duplicate.isPending} onClick={() => duplicate.mutate({ id: d.id })}>
            Copy as new version
          </button>
        </div>
      )}

      {d?.acceptedAt && (
        <section className="adm-card">
          <h2>Accepted online</h2>
          <dl className="adm-dl">
            <dt>By</dt><dd>{d.acceptedBy}</dd>
            <dt>On</dt><dd>{fmt(d.acceptedAt)}</dd>
            {d.acceptedPo && (<><dt>Purchase order</dt><dd>{d.acceptedPo}</dd></>)}
            {d.acceptedNote && (<><dt>Note</dt><dd style={{ whiteSpace: "pre-wrap" }}>{d.acceptedNote}</dd></>)}
          </dl>
        </section>
      )}

      <NextStep status={d ? d.status : "new"} fromEnquiry={Boolean(form.enquiryId)} />

      <form onSubmit={onSave} className="adm-stack">
        <section className="adm-card">
          <h2>Customer</h2>
          <div className="adm-form-grid">
            <label className="adm-field">
              <span>Name</span>
              <input className="adm-input" required maxLength={160} value={form.customerName} disabled={!editable} onChange={e => setForm({ ...form, customerName: e.target.value })} />
            </label>
            <label className="adm-field">
              <span>Company / institution</span>
              <input className="adm-input" maxLength={200} value={form.customerCompany} disabled={!editable} onChange={e => setForm({ ...form, customerCompany: e.target.value })} />
            </label>
            <label className="adm-field">
              <span>Email</span>
              <input className="adm-input" type="email" maxLength={320} value={form.customerEmail} disabled={!editable} onChange={e => setForm({ ...form, customerEmail: e.target.value })} />
            </label>
            <label className="adm-field">
              <span>Phone</span>
              <input className="adm-input" maxLength={40} value={form.customerPhone} disabled={!editable} onChange={e => setForm({ ...form, customerPhone: e.target.value })} />
            </label>
            <label className="adm-field">
              <span>GSTIN (optional)</span>
              <input className="adm-input" maxLength={15} value={form.customerGstin} disabled={!editable} onChange={e => setForm({ ...form, customerGstin: e.target.value.toUpperCase().replace(/\s/g, "") })} />
            </label>
          </div>
        </section>

        <section className="adm-card">
          <h2>Items</h2>
          {editable && <ProductPicker onPick={line => setForm(f => ({ ...f, items: [...f.items, line] }))} />}
          {form.items.length === 0 ? (
            <p className="adm-muted adm-more">No items yet.</p>
          ) : (
            <div className="adm-users-table-wrap">
              <table className="adm-table adm-quote-items">
                <thead>
                  <tr>
                    <th>Item</th>
                    <th>HSN</th>
                    <th className="adm-num">Qty</th>
                    <th>Unit</th>
                    <th className="adm-num">Rate (Rs)</th>
                    <th className="adm-num">Discount %</th>
                    <th className="adm-num">Amount</th>
                    {editable && <th></th>}
                  </tr>
                </thead>
                <tbody>
                  {form.items.map((l, i) => (
                    <tr key={i}>
                      <td>
                        <input className="adm-input adm-input-sm" value={l.name} disabled={!editable} maxLength={300} onChange={e => setLine(i, { name: e.target.value })} aria-label={`Item ${i + 1} name`} />
                      </td>
                      <td>
                        <input className="adm-input adm-input-sm adm-q-unit" value={l.hsn ?? ""} disabled={!editable} maxLength={8} inputMode="numeric" pattern="\d{4,8}" title="4 to 8 digits" onChange={e => setLine(i, { hsn: e.target.value.replace(/\D/g, "") })} aria-label={`Item ${i + 1} HSN code`} />
                      </td>
                      <td className="adm-num">
                        <input className="adm-input adm-input-sm adm-q-num" type="number" min={0} step="any" value={l.qty} disabled={!editable} onChange={e => setLine(i, { qty: Number(e.target.value) })} aria-label={`Item ${i + 1} quantity`} />
                      </td>
                      <td>
                        <input className="adm-input adm-input-sm adm-q-unit" value={l.unit} disabled={!editable} maxLength={40} onChange={e => setLine(i, { unit: e.target.value })} aria-label={`Item ${i + 1} unit`} />
                      </td>
                      <td className="adm-num">
                        <input className="adm-input adm-input-sm adm-q-num" type="number" min={0} step="any" value={l.unitPrice} disabled={!editable} onChange={e => setLine(i, { unitPrice: Number(e.target.value) })} aria-label={`Item ${i + 1} rate`} />
                      </td>
                      <td className="adm-num">
                        <input className="adm-input adm-input-sm adm-q-pct" type="number" min={0} max={100} step="any" value={l.discountPct} disabled={!editable} onChange={e => setLine(i, { discountPct: Number(e.target.value) })} aria-label={`Item ${i + 1} discount`} />
                      </td>
                      <td className="adm-num">{formatInr(lineTotal(l))}</td>
                      {editable && (
                        <td>
                          <button type="button" className="adm-icon-btn" aria-label={`Remove ${l.name}`} onClick={() => setForm(f => ({ ...f, items: f.items.filter((_, j) => j !== i) }))}>×</button>
                        </td>
                      )}
                    </tr>
                  ))}
                </tbody>
                <tfoot>
                  <tr>
                    <td colSpan={6} className="adm-num">Subtotal</td>
                    <td className="adm-num">{formatInr(totals.subtotal)}</td>
                    {editable && <td></td>}
                  </tr>
                  <tr>
                    <td colSpan={6} className="adm-num">
                      GST{" "}
                      <input className="adm-input adm-input-sm adm-q-pct" type="number" min={0} max={100} step="any" value={form.gstPct} disabled={!editable} onChange={e => setForm({ ...form, gstPct: Number(e.target.value) })} aria-label="GST percent" />{" "}
                      %
                    </td>
                    <td className="adm-num">{formatInr(totals.gst)}</td>
                    {editable && <td></td>}
                  </tr>
                  <tr>
                    <td colSpan={6} className="adm-num"><b>Total</b></td>
                    <td className="adm-num"><b>{formatInr(totals.total)}</b></td>
                    {editable && <td></td>}
                  </tr>
                </tfoot>
              </table>
            </div>
          )}
        </section>

        <section className="adm-card">
          <h2>Terms</h2>
          <div className="adm-form-grid">
            <label className="adm-field">
              <span>Valid until</span>
              <input className="adm-input" type="date" value={form.validUntil} disabled={!editable} onChange={e => setForm({ ...form, validUntil: e.target.value })} />
            </label>
          </div>
          <label className="adm-field">
            <span>Notes and terms (delivery, payment, freight)</span>
            <textarea
              className="adm-textarea"
              rows={4}
              maxLength={5000}
              value={form.notes}
              disabled={!editable}
              placeholder={"Delivery: 7–10 working days from order.\nPayment: 100% advance.\nFreight: extra at actuals."}
              onChange={e => setForm({ ...form, notes: e.target.value })}
            />
          </label>
        </section>

        <div className="adm-form-actions">
          {editable && (
            <button className="adm-btn" type="submit" disabled={busy || (!isNew && !dirty)}>
              {busy ? "Saving…" : isNew ? "Save quote" : dirty ? "Save draft" : "Saved"}
            </button>
          )}
          {d && d.status === "draft" && (
            <button className="adm-btn adm-btn-ghost" type="button" disabled={setStatus.isPending || dirty} onClick={() => setStatus.mutate({ id: d.id, status: "sent" })} title="Use when you gave it to them another way (WhatsApp, print)">
              Mark as sent
            </button>
          )}
          {d && d.status === "sent" && (
            <>
              <button className="adm-btn adm-btn-ghost" type="button" disabled={setStatus.isPending} onClick={() => setStatus.mutate({ id: d.id, status: "accepted" })}>Mark won</button>
              <button className="adm-btn adm-btn-ghost" type="button" disabled={setStatus.isPending} onClick={() => setStatus.mutate({ id: d.id, status: "lost" })}>Mark lost</button>
            </>
          )}
          {d && editable && (
            <button className="adm-btn adm-btn-ghost" type="button" disabled={duplicate.isPending} onClick={() => duplicate.mutate({ id: d.id })}>Copy</button>
          )}
          {d && (d.status === "draft" || me.data?.role === "admin") && (
            <button className="adm-btn adm-btn-danger adm-push" type="button" disabled={remove.isPending} onClick={() => void onDelete()}>Delete</button>
          )}
        </div>
      </form>
    </>
  );
}

// ---------------------------------------------------------------- print

/** A clean page to print or "Save as PDF" from the browser. */
export function QuotePrint({ id }: { id: number }) {
  const q = trpc.quotes.get.useQuery({ id }, { retry: false });
  const settings = trpc.content.settings.get.useQuery();
  const details = trpc.quotes.details.useQuery();
  useEffect(() => {
    document.body.classList.add("adm-printing");
    return () => document.body.classList.remove("adm-printing");
  }, []);
  if (q.isLoading) return <p className="adm-muted">Loading…</p>;
  if (!q.data) return <p className="adm-error">{q.error?.message || "Quote not found."}</p>;
  const d = q.data;
  const s = settings.data;
  const bank = details.data ? bankRows(details.data) : [];
  const withHsn = d.items.some(l => l.hsn);
  const span = withHsn ? 6 : 5;
  return (
    <div className="adm-print">
      <div className="adm-print-bar">
        <button className="adm-btn" type="button" onClick={() => window.print()}>Print or save as PDF</button>
        <Link href={`/admin/quotes/${d.id}`} className="adm-btn adm-btn-ghost">Back to the quote</Link>
      </div>
      <article className="adm-print-page">
        <header className="adm-print-head">
          <div>
            <h1>OPRL Biosciences</h1>
            {s && (
              <p>
                {s.address.join(" ")}
                <br />
                {[s.phone, s.email].filter(Boolean).join(" · ")}
                {details.data?.gstin && (<><br />GSTIN: {details.data.gstin}</>)}
              </p>
            )}
          </div>
          <div className="adm-print-meta">
            <h2>Quotation</h2>
            <p>
              <b>{d.number}</b>
              <br />
              Date: {fmt(d.sentAt ?? d.createdAt)}
              {d.validUntil && (
                <>
                  <br />
                  Valid until: {fmt(d.validUntil)}
                </>
              )}
            </p>
          </div>
        </header>
        <section className="adm-print-to">
          <span>To</span>
          <b>{d.customerName}</b>
          {d.customerCompany && <div>{d.customerCompany}</div>}
          <div>{[d.customerEmail, d.customerPhone].filter(Boolean).join(" · ")}</div>
          {d.customerGstin && <div>GSTIN: {d.customerGstin}</div>}
        </section>
        <table className="adm-print-table">
          <thead>
            <tr>
              <th>#</th>
              <th>Item</th>
              {withHsn && <th>HSN</th>}
              <th className="adm-num">Qty</th>
              <th className="adm-num">Rate</th>
              <th className="adm-num">Discount</th>
              <th className="adm-num">Amount</th>
            </tr>
          </thead>
          <tbody>
            {d.items.map((l, i) => (
              <tr key={i}>
                <td>{i + 1}</td>
                <td>{l.name}</td>
                {withHsn && <td>{l.hsn || "—"}</td>}
                <td className="adm-num">{l.qty} {l.unit}</td>
                <td className="adm-num">{formatInr(l.unitPrice)}</td>
                <td className="adm-num">{l.discountPct ? `${l.discountPct}%` : "—"}</td>
                <td className="adm-num">{formatInr(lineTotal(l))}</td>
              </tr>
            ))}
          </tbody>
          <tfoot>
            <tr><td colSpan={span} className="adm-num">Subtotal</td><td className="adm-num">{formatInr(d.totals.subtotal)}</td></tr>
            <tr><td colSpan={span} className="adm-num">GST {d.gstPct}%</td><td className="adm-num">{formatInr(d.totals.gst)}</td></tr>
            <tr className="is-total"><td colSpan={span} className="adm-num">Total</td><td className="adm-num">{formatInr(d.totals.total)}</td></tr>
          </tfoot>
        </table>
        {d.notes && (
          <section className="adm-print-notes">
            <b>Terms</b>
            <p>{d.notes}</p>
          </section>
        )}
        {bank.length > 0 && (
          <section className="adm-print-notes">
            <b>Bank details</b>
            <p>{bank.map(([k, v]) => `${k}: ${v}`).join("\n")}</p>
          </section>
        )}
        <footer className="adm-print-foot">Thank you for your enquiry. For any questions, reply to our email or call us.</footer>
      </article>
    </div>
  );
}
