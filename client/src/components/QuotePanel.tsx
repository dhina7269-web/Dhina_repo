import { useEffect, useRef, useState, type FormEvent } from "react";
import { ArrowRight, CheckCircle2, FlaskConical } from "lucide-react";
import {
  Sheet,
  SheetContent,
  SheetDescription,
  SheetTitle,
} from "@/components/ui/sheet";
import {
  brand,
  cardImage,
  imgSrc,
  price,
  productPath,
  products,
  sku,
  type Product,
} from "@/lib/catalog";
import "./QuotePanel.css";

/**
 * Quote request panel. Every "Get quote" link on the site points to
 * /contact?product=<name>#enquiry; a plain click on one opens this panel on
 * the current page instead, with the product's details filled in. Links
 * opened in a new tab (or without script) still reach the Contact page.
 */

type Target = { name: string; product?: Product };
type Sent = { reference?: string; email: string; confirmation: boolean };

const CONTACT_KEY = "oprl-quote-contact";
const savedContact = (): { name?: string; phone?: string; email?: string } => {
  try {
    return JSON.parse(localStorage.getItem(CONTACT_KEY) || "{}");
  } catch {
    return {};
  }
};

function quoteTarget(a: HTMLAnchorElement): Target | null {
  const url = new URL(a.href, window.location.href);
  if (url.origin !== window.location.origin || url.pathname !== "/contact")
    return null;
  const name = url.searchParams.get("product")?.trim();
  if (!name) return null;
  return { name, product: products.find(p => p.name.trim() === name) };
}

export function QuotePanel() {
  const [target, setTarget] = useState<Target | null>(null);
  const [open, setOpen] = useState(false);
  const [sending, setSending] = useState(false);
  const [error, setError] = useState("");
  const [sent, setSent] = useState<Sent | null>(null);
  const formRef = useRef<HTMLFormElement>(null);

  useEffect(() => {
    const onClick = (e: MouseEvent) => {
      if (
        e.defaultPrevented ||
        e.button !== 0 ||
        e.metaKey ||
        e.ctrlKey ||
        e.shiftKey ||
        e.altKey
      )
        return;
      const a = (e.target as Element | null)?.closest?.("a[href]");
      if (!(a instanceof HTMLAnchorElement) || a.target === "_blank") return;
      const t = quoteTarget(a);
      if (!t) return;
      e.preventDefault();
      setTarget(t);
      setSent(null);
      setError("");
      setOpen(true);
    };
    window.addEventListener("click", onClick, true);
    return () => window.removeEventListener("click", onClick, true);
  }, []);

  async function submit(e: FormEvent<HTMLFormElement>) {
    e.preventDefault();
    const f = e.currentTarget;
    if (!target || sending) return;
    if (!f.checkValidity()) {
      f.reportValidity();
      return;
    }
    const fd = new FormData(f);
    if (fd.get("website")) return;
    fd.set("form", "enquiry");
    fd.set("product", target.name);
    const code = target.product ? sku(target.product) : "";
    if (code) fd.set("sku", code);
    fd.set(
      "pageUrl",
      target.product ? productPath(target.product) : window.location.pathname
    );
    setSending(true);
    setError("");
    try {
      const r = await fetch("/api/enquiries", { method: "POST", body: fd });
      const data = await r.json().catch(() => ({}));
      if (r.ok && data.ok) {
        const email = String(fd.get("email") || "");
        try {
          localStorage.setItem(
            CONTACT_KEY,
            JSON.stringify({
              name: fd.get("name"),
              phone: fd.get("phone"),
              email,
            })
          );
        } catch {
          /* private browsing: nothing to remember */
        }
        setSent({
          reference: data.reference,
          email,
          confirmation: Boolean(data.confirmation),
        });
      } else
        setError(
          data.message ||
            "Your request could not be sent. Please try again or call 08047643705."
        );
    } catch {
      setError(
        "Your request could not be sent. Please check your connection and try again, or call 08047643705."
      );
    } finally {
      setSending(false);
    }
  }

  const p = target?.product;
  const contact = open ? savedContact() : {};
  const photo = p ? cardImage(p) : "";
  const meta = p ? [brand(p), sku(p)].filter(Boolean) : [];

  return (
    <Sheet open={open} onOpenChange={setOpen}>
      <SheetContent side="right" className="quote-sheet">
        {target && !sent && (
          <div className="qp-body">
            <SheetTitle className="qp-title">Request a quote</SheetTitle>
            <SheetDescription className="qp-lead">
              Tell us how many you need. Our Chennai team will reply with a
              formal quotation.
            </SheetDescription>

            <div className="qp-product">
              <div className="qp-thumb">
                {photo ? (
                  <img src={imgSrc(photo)} alt="" />
                ) : (
                  <FlaskConical aria-hidden="true" />
                )}
              </div>
              <div className="qp-product-copy">
                <b>{target.name}</b>
                {meta.length > 0 && <span>{meta.join(" · ")}</span>}
                {p && <span className="qp-price">{price(p)}</span>}
              </div>
            </div>

            <form
              ref={formRef}
              className="enquiry-form qp-form"
              onSubmit={submit}
              noValidate
            >
              <label className="honeypot" aria-hidden="true">
                Leave blank
                <input name="website" tabIndex={-1} autoComplete="off" />
              </label>
              <label>
                <span className="field-label">Quantity</span>
                <input
                  name="quantity"
                  required
                  maxLength={60}
                  placeholder="e.g. 5 kits"
                  autoFocus
                />
              </label>
              <div className="form-row">
                <label>
                  <span className="field-label">Full name</span>
                  <input
                    name="name"
                    required
                    maxLength={160}
                    autoComplete="name"
                    defaultValue={contact.name || ""}
                    placeholder="Your name"
                  />
                </label>
                <label>
                  <span className="field-label">Mobile number</span>
                  <input
                    name="phone"
                    required
                    type="tel"
                    maxLength={40}
                    pattern="[0-9+\(\)\-.\s]{5,}"
                    autoComplete="tel"
                    defaultValue={contact.phone || ""}
                    placeholder="+91"
                  />
                </label>
              </div>
              <label>
                <span className="field-label">Email address</span>
                <input
                  name="email"
                  required
                  type="email"
                  maxLength={320}
                  autoComplete="email"
                  defaultValue={contact.email || ""}
                  placeholder="name@organisation.com"
                />
              </label>
              <label>
                <span className="field-label">
                  Notes <small>(optional)</small>
                </span>
                <textarea
                  name="message"
                  rows={3}
                  maxLength={5000}
                  placeholder="Specifications, application or delivery location"
                />
              </label>
              {error && (
                <p className="form-message qp-error" role="alert">
                  {error}
                </p>
              )}
              <button
                className="button qp-submit"
                type="submit"
                disabled={sending}
                aria-busy={sending}
              >
                {sending ? "Sending…" : "Send quote request"}
                {!sending && <ArrowRight size={16} aria-hidden="true" />}
              </button>
            </form>
          </div>
        )}

        {target && sent && (
          <div className="qp-body qp-done" role="status">
            <CheckCircle2 className="qp-done-icon" aria-hidden="true" />
            <SheetTitle className="qp-title">Quote request sent</SheetTitle>
            <SheetDescription className="qp-lead">
              Thank you. Our team will send your quotation for{" "}
              <b>{target.name}</b>, usually within one working day.
            </SheetDescription>
            {sent.reference && (
              <div className="qp-ref">
                <span>Your reference</span>
                <b>{sent.reference}</b>
              </div>
            )}
            <p className="qp-note">
              {sent.confirmation
                ? `A confirmation has been emailed to ${sent.email}.`
                : "Please note the reference if you call us on 08047643705."}
            </p>
            <button
              type="button"
              className="button qp-submit"
              onClick={() => setOpen(false)}
            >
              Continue browsing
            </button>
          </div>
        )}
      </SheetContent>
    </Sheet>
  );
}
