import { useEffect, useRef, useState, type ReactNode } from "react";
import { Link } from "wouter";
import { ArrowLeft, Check, ChevronRight, FlaskConical, Mail, Phone } from "lucide-react";
import type { ListedRequest, OwnRequest } from "@/lib/ownRequests";
import { phoneHref, siteSettings } from "@/lib/settings";
import { STATUS_STEPS, type StatusStep } from "@shared/enquiry";
import { CancelRequest } from "./CancelRequest";
import { ORDER_LABEL, ORDER_STEPS } from "@shared/order";
import { DeliveryFacts, ORDER_TEXT } from "@/components/OrderDelivery";
import "./RequestStatusPage.css";

/** The parts of a visitor's request pages: the list, one request, and whom to ask. */

export const fmtDate = (iso: string) => new Date(iso).toLocaleDateString("en-IN", { day: "numeric", month: "short", year: "numeric" });

const STEP_TEXT: Record<StatusStep, string> = {
  Received: "We have your request. Our Chennai team will look at it shortly.",
  "In progress": "Our team is preparing your quotation and may call or email you about the details.",
  "Quotation sent": "Your quotation has been sent to you. If it came by email, please also check your spam folder.",
  "Order confirmed": "Thank you for your order. Our team will be in touch about delivery.",
  Closed: "This request has been closed. Contact us if you still need help.",
  Cancelled: "You cancelled this request. Contact us if you change your mind.",
};

/** Where a request is: its own steps until it is ordered, then those of the order. */
function progress(r: OwnRequest) {
  if (r.order)
    return {
      title: ORDER_LABEL[r.order.status],
      say: ORDER_TEXT[r.order.status],
      steps: r.order.status === "cancelled" ? [] : ORDER_STEPS.map(s => ({ label: ORDER_LABEL[s], date: r.order!.dates[s] })),
      now: ORDER_STEPS.findIndex(s => s === r.order!.status),
      finished: r.order.status === "delivered",
    };
  const dates: Partial<Record<StatusStep, string>> = { Received: r.received, "Quotation sent": r.quote?.sentAt };
  return {
    title: r.step,
    say: STEP_TEXT[r.step],
    steps: r.step === "Closed" || r.step === "Cancelled" ? [] : STATUS_STEPS.map(s => ({ label: s as string, date: dates[s] })),
    now: STATUS_STEPS.findIndex(s => s === r.step),
    finished: false,
  };
}

/** Photo and page of a product by name. The product list is large, so it comes after the page itself. */
type Known = Map<string, { photo: string; path: string }>;
function useProducts(): Known | null {
  const [known, setKnown] = useState<Known | null>(null);
  useEffect(() => {
    let live = true;
    import("@/lib/catalog").then(
      c => live && setKnown(new Map(c.products.map(p => [p.name.trim(), { photo: c.imgSrc(c.cardImage(p) || ""), path: c.productPath(p) }]))),
      () => {}
    );
    return () => {
      live = false;
    };
  }, []);
  return known;
}

function Thumb({ src }: { src?: string }) {
  return <span className="rs-thumb">{src ? <img src={src} alt="" loading="lazy" /> : <FlaskConical size={20} strokeWidth={1.6} aria-hidden="true" />}</span>;
}

const names = (r: OwnRequest) => (r.items.length ? r.items : r.subject ? [{ name: r.subject, quantity: "", sku: undefined }] : []);

type DetailProps = { request: OwnRequest; link: string; known: Known | null; onChange: (r: OwnRequest) => void };
function Detail({ request: r, link, known, onChange }: DetailProps) {
  const { title, say, steps, now, finished } = progress(r);
  const ended = r.step === "Closed" || r.step === "Cancelled";
  const products = names(r);
  return (
    <article className="rs-detail" aria-labelledby="rs-ref">
      <header className="rs-band">
        <p className="rs-ref" id="rs-ref">{r.reference}</p>
        <h2>{title}</h2>
        <p className="rs-say">{say}</p>
        {steps.length > 0 && (
          <ol className="rs-steps">
            {steps.map(({ label, date }, i) => (
              <li key={label} className={i < now || finished ? "is-done" : i === now ? "is-now" : ""} aria-current={i === now ? "step" : undefined}>
                <span className="rs-dot">{(i < now || finished) && <Check size={14} strokeWidth={3} aria-hidden="true" />}</span>
                <span className="rs-label">
                  {label}
                  {i <= now && date && <small>{fmtDate(date)}</small>}
                </span>
              </li>
            ))}
          </ol>
        )}
      </header>
      <div className="rs-panel">
        {r.cancelled && (
          <p className="rs-cancelled">
            Cancelled on {fmtDate(r.cancelled.at)}.{r.cancelled.reason && <> Your reason: <b>{r.cancelled.reason}</b></>}
          </p>
        )}
        {r.order && <DeliveryFacts order={r.order} />}
        {r.quote && (
          <p className="rs-quote">
            Quotation <b>{r.quote.number}</b> was sent on {fmtDate(r.quote.sentAt)}.
          </p>
        )}
        {products.length > 0 ? (
          <>
            <h3>{products.length > 1 ? `${products.length} products requested` : "Product requested"}</h3>
            <ul className="rs-items">
              {products.map((it, i) => {
                const p = known?.get(it.name.trim());
                return (
                  <li key={`${it.name}-${i}`}>
                    <Thumb src={p?.photo} />
                    <span className="rs-item-name">
                      {p ? <Link href={p.path}>{it.name}</Link> : <b>{it.name}</b>}
                      {it.sku && <small>Cat. no. {it.sku}</small>}
                    </span>
                    {it.quantity && (
                      <span className="rs-qty">
                        <small>Quantity</small>
                        {it.quantity}
                      </span>
                    )}
                  </li>
                );
              })}
            </ul>
          </>
        ) : (
          <p className="rs-muted">You sent us a message.{!ended && " We will reply by email or phone."}</p>
        )}
        {r.canCancel && <CancelRequest request={r} link={link} onDone={onChange} />}
      </div>
    </article>
  );
}

export function Help({ reference }: { reference?: string }) {
  return (
    <div className="rs-help">
      <h3>Questions?</h3>
      <p>{reference ? <>Mention <b>{reference}</b> and we will find your request straight away.</> : "Our Chennai team can look up your request."}</p>
      {siteSettings.phone && (
        <a href={phoneHref}>
          <Phone size={16} aria-hidden="true" /> {siteSettings.phone}
        </a>
      )}
      <Link href="/contact#enquiry">
        <Mail size={16} aria-hidden="true" /> Write to us
      </Link>
    </div>
  );
}

/** One request, from its private link. `aside` offers the way to the others. */
export function SingleRequest({ request: loaded, link, aside }: { request: OwnRequest; link: string; aside?: ReactNode }) {
  const known = useProducts();
  const [request, setRequest] = useState(loaded);
  return (
    <div className="rs-board is-single">
      <Detail request={request} link={link} known={known} onChange={setRequest} />
      <aside className="rs-side">
        {aside}
        <Help reference={request.reference} />
      </aside>
    </div>
  );
}

/**
 * All requests of a visitor who confirmed their address. On a PC the list
 * stays beside the open request; a phone shows one or the other.
 */
export function RequestBoard({ requests: loaded, first, children }: { requests: ListedRequest[]; first?: string; children?: ReactNode }) {
  const known = useProducts();
  /** Requests cancelled since the list was loaded. */
  const [changed, setChanged] = useState<Record<string, OwnRequest>>({});
  const requests = loaded.map(r => ({ ...r, ...changed[r.link] }));
  const [link, setLink] = useState(first ?? requests[0].link);
  /** Phones only: a request is open instead of the list. */
  const [open, setOpen] = useState(Boolean(first));
  const board = useRef<HTMLDivElement>(null);
  const current = requests.find(r => r.link === link) ?? requests[0];
  const show = (next: boolean) => {
    setOpen(next);
    // Phones swap one screen for the other, so start at its top.
    if (window.matchMedia("(max-width: 900px)").matches)
      requestAnimationFrame(() => board.current?.scrollIntoView({ block: "start" }));
  };

  return (
    <div className={`rs-board${open ? " is-open" : ""}`} ref={board}>
      <nav className="rs-list" aria-label="Your requests">
        <h2>{requests.length === 1 ? "1 request" : `${requests.length} requests`}</h2>
        <ul>
          {requests.map(r => (
            <li key={r.link}>
              <button
                type="button"
                className={r === current ? "is-current" : ""}
                aria-current={r === current ? "true" : undefined}
                onClick={() => {
                  setLink(r.link);
                  show(true);
                }}
              >
                <Thumb src={known?.get(names(r)[0]?.name.trim() ?? "")?.photo} />
                <span className="rs-list-text">
                  <b>{r.items[0]?.name || r.subject || "Message"}</b>
                  <small>
                    {r.items.length > 1 && `and ${r.items.length - 1} more, `}
                    {fmtDate(r.received)}
                  </small>
                  <span className="rs-pill" data-step={r.order?.status === "cancelled" ? "Closed" : r.step}>{progress(r).title}</span>
                </span>
                <ChevronRight size={18} aria-hidden="true" />
              </button>
            </li>
          ))}
        </ul>
        {children}
      </nav>
      <div className="rs-main" aria-live="polite">
        <button type="button" className="rs-back" onClick={() => show(false)}>
          <ArrowLeft size={16} aria-hidden="true" /> All requests
        </button>
        <Detail key={current.link} request={current} link={current.link} known={known} onChange={r => setChanged(c => ({ ...c, [current.link]: r }))} />
      </div>
      <Help reference={open ? current.reference : undefined} />
    </div>
  );
}
