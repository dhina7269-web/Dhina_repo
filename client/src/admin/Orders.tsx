import { useEffect, useState, type FormEvent } from "react";
import { Link, useLocation, useSearch } from "wouter";
import { Check, ExternalLink } from "lucide-react";
import { trpc, type RouterOutputs } from "@/lib/trpc";
import { formatInr } from "@shared/quote";
import { ORDER_LABEL, ORDER_STEPS, PAYMENT_METHODS, type OrderStatus } from "@shared/order";
import { useLeaveGuard } from "./Products";
import { useUi } from "./ui";
import "./orders.css";

type Order = RouterOutputs["orders"]["get"];

export const ORDER_CLASS: Record<OrderStatus, string> = { confirmed: "s-new", packed: "s-new", dispatched: "s-contacted", delivered: "s-closed", cancelled: "s-spam" };
/** Shorter than what customers read. */
export const ORDER_SHORT: Record<OrderStatus, string> = { ...ORDER_LABEL, confirmed: "Confirmed", cancelled: "Cancelled" };

const fmt = (d: Date | string) => new Date(d).toLocaleDateString("en-IN", { day: "numeric", month: "short", year: "numeric" });
/** A date without a time (2027-01-05). */
const fmtDay = (d: string) => fmt(`${d}T00:00:00`);
const today = () => {
  const d = new Date();
  return `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, "0")}-${String(d.getDate()).padStart(2, "0")}`;
};

function Payment({ o }: { o: { total: number; paid: number; balance: number; status: OrderStatus } }) {
  if (o.balance === 0) return <span className="adm-status s-closed">Paid</span>;
  if (o.status === "cancelled") return <span className="adm-muted">{o.paid > 0 ? `${formatInr(o.paid)} was paid` : "–"}</span>;
  return <>{formatInr(o.balance)}{o.paid > 0 && <div className="adm-muted adm-small">part paid</div>}</>;
}

// ---------------------------------------------------------------- list

const VIEWS = [
  ["open", "Open"], ["tosend", "To send"], ["dispatched", "On the way"], ["late", "Late"], ["unpaid", "Not fully paid"], ["delivered", "Delivered"], ["cancelled", "Cancelled"], ["all", "All"],
] as const;
type View = (typeof VIEWS)[number][0];

export function OrderList() {
  const [, navigate] = useLocation();
  const params = new URLSearchParams(useSearch());
  const view = VIEWS.find(([v]) => v === params.get("view"))?.[0] ?? "open";
  const page = Math.max(1, Number(params.get("page")) || 1);
  const term = params.get("q") || "";
  const [q, setQ] = useState(term);
  const list = trpc.orders.list.useQuery({ view, q: term || undefined, page }, { placeholderData: p => p });
  const go = (next: { view?: View; q?: string; page?: number }) => {
    const p = new URLSearchParams();
    const to = { view, q: term, page: 1, ...next };
    if (to.view !== "open") p.set("view", to.view);
    if (to.q) p.set("q", to.q);
    if (to.page > 1) p.set("page", String(to.page));
    navigate(`/admin/orders${p.size ? `?${p}` : ""}`);
  };
  const data = list.data;
  const pages = data ? Math.max(1, Math.ceil(data.total / data.pageSize)) : 1;
  return (
    <>
      <div className="adm-head">
        <div>
          <h1>Orders</h1>
          <p className="adm-muted">Every accepted quotation becomes an order here by itself.</p>
        </div>
      </div>
      <div className="adm-tabs" role="tablist">
        {VIEWS.map(([v, label]) => (
          <button key={v} type="button" role="tab" aria-selected={view === v} className={view === v ? "on" : ""} onClick={() => go({ view: v })}>{label}</button>
        ))}
      </div>
      <div className="adm-filters">
        <form
          className="adm-search"
          onSubmit={e => {
            e.preventDefault();
            go({ q: q.trim() });
          }}
        >
          <input className="adm-input" type="search" aria-label="Search orders" placeholder="Customer, product, PO or tracking number" value={q} onChange={e => setQ(e.target.value)} />
          <button className="adm-btn" type="submit">Search</button>
        </form>
      </div>
      {list.isError && <p className="adm-error">{list.error.message}</p>}
      {data && data.rows.length === 0 && (
        <div className="adm-card adm-empty">
          <h2>No orders here</h2>
          <p className="adm-muted">{term ? "Nothing matches this search." : "When a customer accepts a quotation, or you mark one as won, its order appears here."}</p>
        </div>
      )}
      {data && data.rows.length > 0 && (
        <section className="adm-card">
          <div className="adm-users-table-wrap">
            <table className="adm-table">
              <thead><tr><th>Order</th><th>Customer</th><th>Items</th><th>Step</th><th>Delivery</th><th className="adm-num">Total</th><th className="adm-num">To pay</th></tr></thead>
              <tbody>
                {data.rows.map(o => (
                  <tr key={o.id}>
                    <td><Link href={`/admin/orders/${o.id}`}><b>{o.number}</b></Link><div className="adm-muted adm-small">{fmt(o.createdAt)}</div></td>
                    <td>{o.customerName}{o.customerCompany && <div className="adm-muted adm-small">{o.customerCompany}</div>}</td>
                    <td className="adm-small">{o.items[0]?.name}{o.items.length > 1 && <span className="adm-muted"> +{o.items.length - 1} more</span>}</td>
                    <td><span className={`adm-status ${ORDER_CLASS[o.status]}`}>{ORDER_SHORT[o.status]}</span></td>
                    <td className="adm-small">
                      {o.deliveredAt ? fmt(o.deliveredAt) : o.expectedOn && o.status !== "cancelled" ? <span className={o.late ? "ord-late" : ""}>{o.late ? "Late: " : "By "}{fmtDay(o.expectedOn)}</span> : "–"}
                    </td>
                    <td className="adm-num">{formatInr(o.total)}</td>
                    <td className="adm-num"><Payment o={o} /></td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        </section>
      )}
      {pages > 1 && (
        <div className="adm-pager">
          <button className="adm-btn adm-btn-ghost" type="button" disabled={page <= 1} onClick={() => go({ page: page - 1 })}>Previous</button>
          <span>Page {page} of {pages}</span>
          <button className="adm-btn adm-btn-ghost" type="button" disabled={page >= pages} onClick={() => go({ page: page + 1 })}>Next</button>
        </div>
      )}
    </>
  );
}

// ---------------------------------------------------------------- one order

const NEXT: Partial<Record<OrderStatus, { to: OrderStatus; label: string }>> = {
  confirmed: { to: "packed", label: "Mark as packed" },
  packed: { to: "dispatched", label: "Mark as dispatched" },
  dispatched: { to: "delivered", label: "Mark as delivered" },
};

const formOf = (o: Order) => ({
  expectedOn: o.expectedOn ?? "", courier: o.courier ?? "", trackingNo: o.trackingNo ?? "", trackingUrl: o.trackingUrl ?? "", poNumber: o.poNumber ?? "", address: o.address ?? "", notes: o.notes ?? "",
});

function Steps({ o }: { o: Order }) {
  const at = { confirmed: o.createdAt, packed: o.packedAt, dispatched: o.dispatchedAt, delivered: o.deliveredAt };
  const now = ORDER_STEPS.findIndex(s => s === o.status);
  if (o.status === "cancelled") return <p className="adm-banner">This order was cancelled{o.cancelledAt && ` on ${fmt(o.cancelledAt)}`}.</p>;
  return (
    <ol className="ord-steps">
      {ORDER_STEPS.map((s, i) => (
        <li key={s} className={i < now || o.status === "delivered" ? "is-done" : i === now ? "is-now" : ""} aria-current={i === now ? "step" : undefined}>
          <span className="ord-dot">{(i < now || o.status === "delivered") && <Check size={14} strokeWidth={3} aria-hidden="true" />}</span>
          <b>{ORDER_SHORT[s]}</b>
          <small>{i <= now && at[s] ? fmt(at[s]!) : ""}</small>
        </li>
      ))}
    </ol>
  );
}

function Payments({ o, onChange }: { o: Order; onChange: (o: Order) => void }) {
  const { toast, confirm } = useUi();
  const empty = { amount: "", receivedOn: today(), method: PAYMENT_METHODS[0] as (typeof PAYMENT_METHODS)[number], reference: "" };
  const [form, setForm] = useState(empty);
  const onError = (e: { message: string }) => toast(e.message, "error");
  const add = trpc.orders.addPayment.useMutation({
    onSuccess: d => {
      onChange(d);
      setForm(empty);
      toast(d.balance ? `Payment saved. ${formatInr(d.balance)} still to pay.` : "Payment saved. The order is fully paid.");
    },
    onError,
  });
  const remove = trpc.orders.removePayment.useMutation({ onSuccess: onChange, onError });
  const submit = (e: FormEvent) => {
    e.preventDefault();
    if (!add.isPending) add.mutate({ ...form, id: o.id, amount: Math.round(Number(form.amount) * 100) / 100 });
  };
  return (
    <section className="adm-card">
      <h2>Payment</h2>
      <dl className="ord-money">
        <div><dt>Total</dt><dd>{formatInr(o.total)}</dd></div>
        <div><dt>Received</dt><dd>{formatInr(o.paid)}</dd></div>
        <div className={o.balance && o.status !== "cancelled" ? "is-due" : ""}><dt>To pay</dt><dd>{formatInr(o.status === "cancelled" ? 0 : o.balance)}</dd></div>
      </dl>
      {o.payments.length > 0 && (
        <div className="adm-users-table-wrap">
          <table className="adm-table">
            <thead><tr><th>Date</th><th>How</th><th>Reference</th><th className="adm-num">Amount</th><th /></tr></thead>
            <tbody>
              {o.payments.map(p => (
                <tr key={p.id}>
                  <td style={{ whiteSpace: "nowrap" }}>{fmtDay(p.receivedOn)}</td>
                  <td>{p.method}</td>
                  <td>{p.reference || "–"}{p.by && <div className="adm-muted adm-small">entered by {p.by}</div>}</td>
                  <td className="adm-num">{formatInr(p.amount)}</td>
                  <td className="adm-num">
                    <button
                      type="button"
                      className="adm-icon-btn"
                      aria-label={`Remove the payment of ${formatInr(p.amount)}`}
                      disabled={remove.isPending}
                      onClick={async () => {
                        if (await confirm({ title: `Remove this payment of ${formatInr(p.amount)}?`, body: "Only for a wrong entry. It stays in the activity log.", confirmLabel: "Remove", danger: true })) remove.mutate({ id: o.id, paymentId: p.id });
                      }}
                    >×</button>
                  </td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      )}
      {o.balance > 0 && o.status !== "cancelled" && (
        <form onSubmit={submit} className="ord-pay">
          <h3>Add a payment</h3>
          <div className="adm-form-grid">
            <label className="adm-field">
              <span>Amount (Rs)</span>
              <input className="adm-input" type="number" inputMode="decimal" min="0.01" step="0.01" required value={form.amount} onChange={e => setForm({ ...form, amount: e.target.value })} />
            </label>
            <label className="adm-field">
              <span>Received on</span>
              <input className="adm-input" type="date" required max={today()} value={form.receivedOn} onChange={e => setForm({ ...form, receivedOn: e.target.value })} />
            </label>
            <label className="adm-field">
              <span>How it was paid</span>
              <select className="adm-select" value={form.method} onChange={e => setForm({ ...form, method: e.target.value as typeof form.method })}>
                {PAYMENT_METHODS.map(m => <option key={m}>{m}</option>)}
              </select>
            </label>
            <label className="adm-field">
              <span>UTR or cheque number (optional)</span>
              <input className="adm-input" maxLength={120} value={form.reference} onChange={e => setForm({ ...form, reference: e.target.value })} />
            </label>
          </div>
          <div className="adm-form-actions">
            <button className="adm-btn" type="submit" disabled={add.isPending}>{add.isPending ? "Saving…" : "Add payment"}</button>
            <button className="adm-btn adm-btn-ghost" type="button" onClick={() => setForm({ ...form, amount: String(o.balance) })}>Fill in the full {formatInr(o.balance)}</button>
          </div>
        </form>
      )}
    </section>
  );
}

export function OrderDetail({ id }: { id: number }) {
  const { toast, confirm } = useUi();
  const [, navigate] = useLocation();
  const utils = trpc.useUtils();
  const me = trpc.auth.me.useQuery();
  const q = trpc.orders.get.useQuery({ id }, { retry: false });
  const o = q.data;
  const [form, setForm] = useState<ReturnType<typeof formOf> | null>(null);
  const [tell, setTell] = useState(true);
  useEffect(() => {
    if (o) setForm(f => f ?? formOf(o));
  }, [o]);
  const dirty = Boolean(o && form && JSON.stringify(form) !== JSON.stringify(formOf(o)));
  useLeaveGuard(dirty);

  const refresh = (d: Order) => {
    utils.orders.get.setData({ id }, d);
    void utils.orders.list.invalidate();
    void utils.quotes.invalidate();
    void utils.dashboard.invalidate();
  };
  const onError = (e: { message: string }) => {
    toast(e.message, "error");
    void utils.orders.get.invalidate({ id });
  };
  const save = trpc.orders.save.useMutation({ onSuccess: d => { refresh(d); setForm(formOf(d)); }, onError });
  const move = trpc.orders.move.useMutation({
    onSuccess: r => {
      refresh(r.order);
      const now = `${r.order.number} is now “${ORDER_SHORT[r.order.status]}”.`;
      if (r.emailed === false) toast(`${now} The email to the customer could not be sent.`, "error");
      else toast(r.emailed ? `${now} The customer has been emailed.` : now);
    },
    onError,
  });
  const email = trpc.orders.email.useMutation({ onSuccess: r => toast(`Emailed to ${r.email}.`), onError });
  const remove = trpc.orders.remove.useMutation({
    onSuccess: () => {
      void utils.orders.list.invalidate();
      void utils.quotes.invalidate();
      toast("Order deleted.");
      navigate("/admin/orders");
    },
    onError,
  });

  if (q.isLoading) return <p className="adm-muted">Loading…</p>;
  if (!o || !form) return q.error ? <><p className="adm-error">{q.error.message}</p><Link href="/admin/orders">All orders</Link></> : <p className="adm-muted">Loading…</p>;

  const busy = save.isPending || move.isPending;
  const saveForm = () => save.mutateAsync({ id, ...form, expectedOn: form.expectedOn || null });
  /** What was typed goes along: the email must have the tracking number just entered. */
  async function moveTo(to: OrderStatus, withEmail: boolean) {
    if (busy) return;
    try {
      if (dirty) await saveForm();
      await move.mutateAsync({ id, from: o!.status, to, email: withEmail });
    } catch {
      /* shown by onError */
    }
  }
  async function cancel() {
    const ok = await confirm({
      title: `Cancel order ${o!.number}?`,
      body: <>The quotation stays as it is. {o!.paid > 0 && <b>{formatInr(o!.paid)} was already received. </b>}{tell && o!.canEmail ? "The customer is emailed." : "The customer is not emailed."}</>,
      confirmLabel: "Cancel the order",
      danger: true,
    });
    if (ok) await moveTo("cancelled", tell && o!.canEmail);
  }
  const next = NEXT[o.status];
  const prev = o.status === "cancelled" ? "confirmed" : ORDER_STEPS[ORDER_STEPS.indexOf(o.status) - 1];
  const field = (k: keyof typeof form) => ({ className: "adm-input", value: form[k], onChange: (e: { target: { value: string } }) => setForm({ ...form, [k]: e.target.value }) });
  const closed = o.status === "delivered" || o.status === "cancelled";

  return (
    <>
      <Link href="/admin/orders" className="adm-back">← All orders</Link>
      <div className="adm-head">
        <div>
          <h1>{o.number}</h1>
          <p className="adm-muted">
            <span className={`adm-status ${ORDER_CLASS[o.status]}`}>{ORDER_SHORT[o.status]}</span>
            {o.late && <span className="ord-late">Late: expected {fmtDay(o.expectedOn!)}</span>}
            {o.customerName}{o.customerCompany && `, ${o.customerCompany}`}
          </p>
        </div>
        <div className="adm-head-actions">
          <Link href={`/admin/quotes/${o.quoteId}`} className="adm-btn adm-btn-ghost">Quotation {o.quoteNumber}</Link>
          {o.link && <a href={o.link} target="_blank" rel="noreferrer" className="adm-btn adm-btn-ghost">Customer's page <ExternalLink size={15} aria-hidden="true" /></a>}
        </div>
      </div>

      <section className="adm-card">
        <Steps o={o} />
        <div className="ord-move">
          {next && <button type="button" className="adm-btn" disabled={busy} onClick={() => void moveTo(next.to, tell && o.canEmail)}>{busy ? "Saving…" : next.label}</button>}
          {o.canEmail && o.status !== "cancelled" && next && (
            <label className="adm-check"><input type="checkbox" checked={tell} onChange={e => setTell(e.target.checked)} /> <span>Email the customer</span></label>
          )}
          <span className="ord-more">
            {prev && <button type="button" className="adm-linklike" disabled={busy} onClick={() => void moveTo(prev, false)}>{o.status === "cancelled" ? "Open it again" : `Back to “${ORDER_SHORT[prev]}”`}</button>}
            {o.canEmail && <button type="button" className="adm-linklike" disabled={email.isPending || dirty} title={dirty ? "Save the changes first" : undefined} onClick={() => email.mutate({ id })}>{email.isPending ? "Sending…" : "Send this step's email again"}</button>}
            {!closed && <button type="button" className="adm-linklike ord-danger" disabled={busy} onClick={() => void cancel()}>Cancel the order</button>}
          </span>
        </div>
        {o.status === "packed" && !form.trackingNo && <p className="adm-muted adm-small">Fill in the courier and tracking number below first, so the email has them.</p>}
        {!o.canEmail && <p className="adm-muted adm-small">{o.customerEmail ? "Email is not set up on the server, so the customer is not told by email." : "This customer has no email address, so tell them by phone."}</p>}
      </section>

      <div className="adm-detail">
        <div className="ord-col">
          <form
            className="adm-card"
            onSubmit={e => {
              e.preventDefault();
              if (!busy) saveForm().then(() => toast("Saved."), () => {});
            }}
          >
            <h2>Delivery</h2>
            <div className="adm-form-grid">
              <label className="adm-field"><span>Expected delivery</span><input type="date" {...field("expectedOn")} /></label>
              <label className="adm-field"><span>Customer's PO number</span><input maxLength={80} {...field("poNumber")} /></label>
              <label className="adm-field"><span>Courier</span><input maxLength={120} placeholder="e.g. DTDC, Blue Dart, own vehicle" {...field("courier")} /></label>
              <label className="adm-field"><span>Tracking number</span><input maxLength={120} {...field("trackingNo")} /></label>
            </div>
            <label className="adm-field"><span>Tracking link (optional)</span><input type="url" pattern="[Hh][Tt][Tt][Pp][Ss]?://.+" title="A web address that starts with https://" maxLength={500} placeholder="https://" {...field("trackingUrl")} /></label>
            <label className="adm-field"><span>Delivery address</span><textarea rows={3} maxLength={1000} {...field("address")} className="adm-textarea" /></label>
            <label className="adm-field"><span>Notes for the team (the customer does not see these)</span><textarea rows={3} maxLength={5000} {...field("notes")} className="adm-textarea" /></label>
            <div className="adm-form-actions">
              <button className="adm-btn" type="submit" disabled={busy || !dirty}>{save.isPending ? "Saving…" : dirty ? "Save" : "Saved"}</button>
            </div>
          </form>
          <Payments o={o} onChange={refresh} />
        </div>
        <div className="ord-col">
          <section className="adm-card">
            <h2>Customer</h2>
            <dl className="adm-dl">
              <dt>Name</dt><dd>{o.customerName}</dd>
              {o.customerCompany && <><dt>Company</dt><dd>{o.customerCompany}</dd></>}
              {o.customerPhone && <><dt>Phone</dt><dd><a href={`tel:${o.customerPhone.replace(/[^\d+]/g, "")}`}>{o.customerPhone}</a></dd></>}
              {o.customerEmail && <><dt>Email</dt><dd><a href={`mailto:${o.customerEmail}`}>{o.customerEmail}</a></dd></>}
              {o.enquiryId && <><dt>Enquiry</dt><dd><Link href={`/admin/enquiries/${o.enquiryId}`}>Open the enquiry</Link></dd></>}
              {o.acceptedNote && <><dt>Their note</dt><dd style={{ whiteSpace: "pre-wrap" }}>{o.acceptedNote}</dd></>}
            </dl>
          </section>
          <section className="adm-card">
            <h2>Items</h2>
            <ul className="ord-items">
              {o.items.map((l, i) => <li key={i}><span>{l.name}</span><b>{l.qty} {l.unit}</b></li>)}
            </ul>
          </section>
          {me.data?.role === "admin" && (
            <button
              type="button"
              className="adm-btn adm-btn-danger"
              disabled={remove.isPending}
              onClick={async () => {
                if (await confirm({ title: `Delete order ${o.number}?`, body: "Only for tests and mistakes: the order and its payments are gone for good. If the customer called it off, cancel it instead.", confirmLabel: "Delete", danger: true })) remove.mutate({ id });
              }}
            >Delete order</button>
          )}
        </div>
      </div>
    </>
  );
}
