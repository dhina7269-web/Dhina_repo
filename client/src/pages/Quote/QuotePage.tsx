import { useEffect, useState, type FormEvent } from "react";
import { Link } from "wouter";
import { meta } from "@/lib/meta";
import { phoneHref, siteSettings } from "@/lib/settings";
import { bankRows, formatInr, lineTotal, type PublicQuote } from "@shared/quote";
import { ORDER_LABEL } from "@shared/order";
import { DeliveryFacts, ORDER_TEXT } from "@/components/OrderDelivery";
import "./QuotePage.css";

/**
 * A quotation as its customer sees it, from the private link in the quote
 * email: /quote/<id>-<signature>. They can accept it here.
 */

const fmtDate = (iso: string) => new Date(iso).toLocaleDateString("en-IN", { day: "numeric", month: "short", year: "numeric" });

const contact = (
  <>
    {siteSettings.phone && (
      <>
        Call <a href={phoneHref}>{siteSettings.phone}</a> or{" "}
      </>
    )}
    <Link href="/contact#enquiry">{siteSettings.phone ? "write to us" : "Write to us"}</Link>
  </>
);

function AcceptForm({ token, quote, onAnswer }: { token: string; quote: PublicQuote; onAnswer: (q: PublicQuote) => void }) {
  const [name, setName] = useState(quote.customerName);
  const [po, setPo] = useState("");
  const [note, setNote] = useState("");
  const [address, setAddress] = useState("");
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState("");

  async function submit(e: FormEvent) {
    e.preventDefault();
    if (busy) return;
    setBusy(true);
    setError("");
    try {
      const r = await fetch(`/api/quote/${encodeURIComponent(token)}/accept`, {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ name, po, note, address }),
      });
      const d = await r.json();
      if (d.quote) onAnswer(d.quote);
      else setError(d.message || "Your answer could not be saved. Please try again.");
    } catch {
      setError("Your answer could not be saved. Please check your connection and try again.");
    }
    setBusy(false);
  }

  return (
    <form className="qt-accept" onSubmit={submit}>
      <h2>Accept this quotation</h2>
      <div className="qt-fields">
        <label>
          Your name
          <input required maxLength={160} autoComplete="name" value={name} onChange={e => setName(e.target.value)} />
        </label>
        <label>
          Purchase order number (optional)
          <input maxLength={80} value={po} onChange={e => setPo(e.target.value)} />
        </label>
        <label className="qt-wide">
          Delivery address (optional)
          <textarea rows={3} maxLength={1000} autoComplete="street-address" value={address} onChange={e => setAddress(e.target.value)} />
        </label>
        <label className="qt-wide">
          Note for our team (optional)
          <textarea rows={3} maxLength={1000} value={note} onChange={e => setNote(e.target.value)} />
        </label>
      </div>
      {error && <p role="alert" className="qt-error">{error}</p>}
      <button type="submit" className="button" disabled={busy}>{busy ? "Sending…" : `Accept for ${formatInr(quote.totals.total)}`}</button>
      <p>We will then contact you about payment and delivery. Nothing is charged here.</p>
    </form>
  );
}

const STATE_TEXT: Record<Exclude<PublicQuote["state"], "open" | "accepted">, string> = {
  expired: "This quotation has expired. Contact us and we will send you a new one.",
  replaced: "We have sent you a newer version of this quotation. Please use the link in that email.",
  closed: "This quotation is closed. Contact us if you would still like to order.",
};

export function QuotePage({ token }: { token: string }) {
  meta("Your quotation", "View and accept your quotation.");
  const [quote, setQuote] = useState<PublicQuote | null>(null);
  const [state, setState] = useState<"loading" | "missing" | "error" | "ready">("loading");

  useEffect(() => {
    let live = true;
    setState("loading");
    fetch(`/api/quote/${encodeURIComponent(token)}`)
      .then(async r => {
        const d = r.ok ? await r.json() : null;
        if (!live) return;
        setQuote(d?.quote ?? null);
        setState(d?.quote ? "ready" : r.status === 404 ? "missing" : "error");
      })
      .catch(() => live && setState("error"));
    return () => {
      live = false;
    };
  }, [token]);

  if (!quote || state !== "ready") {
    return (
      <main className="quote-page" aria-busy={state === "loading"}>
        <div className="wrap">
          <article className="qt-sheet">
            <header>
              <h1>{state === "loading" ? "Loading your quotation…" : state === "missing" ? "We could not find this quotation" : "Your quotation could not be loaded"}</h1>
              {state === "missing" && <p>The link may be incomplete. Please use the full link from our email. Still not working? {contact}.</p>}
              {state === "error" && (
                <p>
                  Please check your connection and{" "}
                  <button type="button" className="qt-link" onClick={() => window.location.reload()}>try again</button>.
                </p>
              )}
            </header>
          </article>
        </div>
      </main>
    );
  }

  const q = quote;
  const bank = bankRows(q.company.details);
  return (
    <main className="quote-page">
      <div className="wrap">
        <article className="qt-sheet">
          <header>
            <h1>Quotation {q.number}</h1>
            <p>
              For {[q.customerName, q.customerCompany].filter(Boolean).join(", ")}. Dated {fmtDate(q.date)}
              {q.validUntil && `, valid until ${fmtDate(q.validUntil)}`}.
            </p>
            {q.customerGstin && <p>Your GSTIN: {q.customerGstin}</p>}
            <div role="status">
              {q.state === "accepted" ? (
                <p className="qt-state is-ok">
                  You accepted this quotation{q.acceptedAt && ` on ${fmtDate(q.acceptedAt)}`}. Thank you.{!q.order && " Our team will contact you about payment and delivery."}
                </p>
              ) : (
                q.state !== "open" && <p className="qt-state">{STATE_TEXT[q.state]}</p>
              )}
            </div>
          </header>

          {q.order && (
            <section aria-label="Your order">
              <h2>Order {q.order.number}: {ORDER_LABEL[q.order.status]}</h2>
              <p>{ORDER_TEXT[q.order.status]}</p>
              <DeliveryFacts
                order={q.order}
                money={q.order.status === "cancelled" ? undefined : [["Paid", formatInr(q.order.paid)], ["Still to pay", q.order.balance ? formatInr(q.order.balance) : "Nothing, thank you"]]}
              />
            </section>
          )}

          <section aria-label="Items">
            <ul className="qt-items">
              {q.items.map((l, i) => (
                <li key={i}>
                  <div>
                    <b>{l.name}</b>
                    <span>
                      {l.qty} {l.unit} × {formatInr(l.unitPrice)}
                      {l.discountPct > 0 && `, less ${l.discountPct}%`}
                      {l.hsn && ` · HSN ${l.hsn}`}
                    </span>
                  </div>
                  <span>{formatInr(lineTotal(l))}</span>
                </li>
              ))}
            </ul>
            <dl className="qt-totals">
              <dt>Subtotal</dt><dd>{formatInr(q.totals.subtotal)}</dd>
              <dt>GST {q.gstPct}%</dt><dd>{formatInr(q.totals.gst)}</dd>
              <dt className="is-total">Total</dt><dd className="is-total">{formatInr(q.totals.total)}</dd>
            </dl>
          </section>

          {(q.notes || bank.length > 0) && (
            <section className="qt-small">
              {q.notes && (<div><h2>Terms</h2><p className="qt-notes">{q.notes}</p></div>)}
              {bank.length > 0 && (
                <div>
                  <h2>Bank details</h2>
                  <dl>{bank.map(([k, v]) => <div key={k}><dt>{k}</dt><dd>{v}</dd></div>)}</dl>
                </div>
              )}
            </section>
          )}

          {q.state === "open" && <AcceptForm token={token} quote={q} onAnswer={setQuote} />}

          <footer>
            <p>Questions? {contact}.</p>
            {q.company.details.gstin && <p>OPRL Biosciences GSTIN: {q.company.details.gstin}</p>}
          </footer>
        </article>
      </div>
    </main>
  );
}
