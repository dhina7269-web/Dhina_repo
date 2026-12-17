import { useEffect, useMemo, useRef, useState, type FormEvent } from "react";
import { Link } from "wouter";
import {
  ArrowRight,
  CheckCircle2,
  ClipboardList,
  FlaskConical,
  Plus,
  Search,
  X,
} from "lucide-react";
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
  nameWords,
  price,
  productPath,
  products,
  sku,
  type Product,
} from "@/lib/catalog";
import {
  MAX_ITEMS,
  OPEN_QUOTE_EVENT,
  quoteList,
  useQuoteList,
} from "@/lib/quoteList";
import "./QuotePanel.css";

/**
 * Quote request panel with the visitor's quote list. Every "Get quote" link
 * on the site points to /contact?product=<name>#enquiry; a plain click on
 * one adds that product to the list and opens this panel on the current
 * page. More products can be added from the panel's search or from other
 * "Get quote" buttons, and the whole list is sent as one request. Links
 * opened in a new tab (or without script) still reach the Contact page.
 */

type Sent = {
  reference?: string;
  status?: string;
  email: string;
  confirmation: boolean;
  count: number;
};

const CONTACT_KEY = "oprl-quote-contact";
const savedContact = (): { name?: string; phone?: string; email?: string } => {
  try {
    return JSON.parse(localStorage.getItem(CONTACT_KEY) || "{}");
  } catch {
    return {};
  }
};

const byName = new Map(products.map(p => [p.name.trim(), p]));
const findProduct = (name: string) => byName.get(name.trim());

/** The product named by a "Get quote" link, or null for any other link. */
function quoteLinkProduct(a: HTMLAnchorElement): string | null {
  const url = new URL(a.href, window.location.href);
  if (url.origin !== window.location.origin || url.pathname !== "/contact")
    return null;
  return url.searchParams.get("product")?.trim() || null;
}

/** True for the header's general "Request quote" link. */
const isRequestQuoteLink = (a: HTMLAnchorElement) => {
  const url = new URL(a.href, window.location.href);
  return (
    url.origin === window.location.origin &&
    url.pathname === "/contact" &&
    !url.search &&
    url.hash === "#enquiry"
  );
};

const listEntry = (name: string) => {
  const p = findProduct(name);
  return {
    name: p?.name.trim() || name,
    sku: (p && sku(p)) || undefined,
    path: p ? productPath(p) : undefined,
  };
};

function searchProducts(q: string, exclude: Set<string>): Product[] {
  const words = nameWords(q);
  if (!words.length) return [];
  const scored: [number, Product][] = [];
  for (const p of products) {
    if (exclude.has(p.name.trim())) continue;
    const hay = `${p.name} ${sku(p)} ${brand(p)} ${p.category}`.toLowerCase();
    if (!words.every(w => hay.includes(w))) continue;
    const name = p.name.toLowerCase();
    scored.push([(name.startsWith(words[0]) ? 0 : 1) + name.length / 1000, p]);
  }
  return scored
    .sort((a, b) => a[0] - b[0])
    .slice(0, 6)
    .map(([, p]) => p);
}

export function QuotePanel() {
  const list = useQuoteList();
  const [open, setOpen] = useState(false);
  const [sending, setSending] = useState(false);
  const [error, setError] = useState("");
  const [sent, setSent] = useState<Sent | null>(null);
  const [focusName, setFocusName] = useState("");
  const [query, setQuery] = useState("");
  const bodyRef = useRef<HTMLDivElement>(null);
  const listRef = useRef(list);
  listRef.current = list;

  useEffect(() => {
    const show = () => {
      setSent(null);
      setError("");
      setOpen(true);
    };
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
      const name = quoteLinkProduct(a);
      if (name) {
        e.preventDefault();
        const entry = listEntry(name);
        if (!quoteList.add(entry)) {
          setError(
            `Your quote list is full (${MAX_ITEMS} products). Send it first, then add more.`
          );
        }
        setFocusName(entry.name);
        show();
        return;
      }
      // With products listed, "Request quote" opens the list instead of Contact.
      if (isRequestQuoteLink(a) && listRef.current.length > 0) {
        e.preventDefault();
        setFocusName("");
        show();
      }
    };
    const onOpen = () => {
      setFocusName("");
      show();
    };
    window.addEventListener("click", onClick, true);
    window.addEventListener(OPEN_QUOTE_EVENT, onOpen);
    return () => {
      window.removeEventListener("click", onClick, true);
      window.removeEventListener(OPEN_QUOTE_EVENT, onOpen);
    };
  }, []);

  // Put the cursor in the quantity of the product just added.
  useEffect(() => {
    if (!open || sent) return;
    const t = window.setTimeout(() => {
      const box = bodyRef.current;
      if (!box) return;
      const target =
        (focusName &&
          box.querySelector<HTMLInputElement>(
            `input[data-qty="${CSS.escape(focusName)}"]`
          )) ||
        box.querySelector<HTMLInputElement>("input[data-qty]");
      target?.focus();
    }, 80);
    return () => window.clearTimeout(t);
  }, [open, sent, focusName]);

  const listed = useMemo(() => new Set(list.map(i => i.name.trim())), [list]);
  const results = useMemo(
    () => (query.trim().length >= 2 ? searchProducts(query, listed) : []),
    [query, listed]
  );

  function addFromSearch(p: Product) {
    const entry = listEntry(p.name);
    if (!quoteList.add(entry)) {
      setError(
        `Your quote list is full (${MAX_ITEMS} products). Send it first, then add more.`
      );
      return;
    }
    setQuery("");
    setFocusName(entry.name);
  }

  async function submit(e: FormEvent<HTMLFormElement>) {
    e.preventDefault();
    const f = e.currentTarget;
    if (sending) return;
    if (!list.length) {
      setError("Add at least one product to your quote list.");
      return;
    }
    if (!f.checkValidity()) {
      f.reportValidity();
      return;
    }
    const fd = new FormData(f);
    if (fd.get("website")) return;
    fd.set("form", "enquiry");
    fd.set("product", list[0].name);
    fd.set(
      "items",
      JSON.stringify(
        list.map(i => ({
          name: i.name,
          quantity: i.quantity.trim(),
          ...(i.sku ? { sku: i.sku } : {}),
        }))
      )
    );
    fd.set(
      "pageUrl",
      (list.length === 1 && list[0].path) || window.location.pathname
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
          status: typeof data.status === "string" ? data.status : undefined,
          email,
          confirmation: Boolean(data.confirmation),
          count: list.length,
        });
        quoteList.clear();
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

  const contact = open ? savedContact() : {};
  const count = list.length;

  return (
    <>
      {count > 0 && !open && (
        <button
          type="button"
          className="qp-fab"
          onClick={() => {
            setFocusName("");
            setSent(null);
            setError("");
            setOpen(true);
          }}
        >
          <ClipboardList size={17} aria-hidden="true" />
          Quote list
          <span className="qp-fab-count">{count}</span>
        </button>
      )}
      <Sheet open={open} onOpenChange={setOpen}>
        <SheetContent side="right" className="quote-sheet">
          {!sent && (
            <div className="qp-body" ref={bodyRef}>
              <SheetTitle className="qp-title">Request a quote</SheetTitle>
              <SheetDescription className="qp-lead">
                Add every product you need and how many. Our Chennai team will
                reply with one formal quotation.
              </SheetDescription>

              <div className="qp-list-head">
                <b>Your quote list</b>
                <span>
                  {count} {count === 1 ? "product" : "products"}
                </span>
              </div>

              {count === 0 ? (
                <p className="qp-empty">
                  Your quote list is empty. Search below, or use "Get quote" on
                  any product.
                </p>
              ) : (
                <ul className="qp-items">
                  {list.map(item => {
                    const p = findProduct(item.name);
                    const photo = p ? cardImage(p) : "";
                    const meta = p ? [brand(p), sku(p)].filter(Boolean) : [];
                    return (
                      <li className="qp-product" key={item.name}>
                        <div className="qp-thumb">
                          {photo ? (
                            <img src={imgSrc(photo)} alt="" />
                          ) : (
                            <FlaskConical aria-hidden="true" />
                          )}
                        </div>
                        <div className="qp-product-copy">
                          {item.path ? (
                            <Link href={item.path} onClick={() => setOpen(false)}>
                              <b>{item.name}</b>
                            </Link>
                          ) : (
                            <b>{item.name}</b>
                          )}
                          {meta.length > 0 && <span>{meta.join(" · ")}</span>}
                          {p && <span className="qp-price">{price(p)}</span>}
                          <label className="qp-qty">
                            <span>Quantity</span>
                            <input
                              data-qty={item.name}
                              value={item.quantity}
                              onChange={e =>
                                quoteList.setQuantity(item.name, e.target.value)
                              }
                              required
                              maxLength={60}
                              placeholder="e.g. 5 kits"
                              aria-label={`Quantity of ${item.name}`}
                              form="qp-form"
                            />
                          </label>
                        </div>
                        <button
                          type="button"
                          className="qp-remove"
                          aria-label={`Remove ${item.name} from the quote list`}
                          onClick={() => quoteList.remove(item.name)}
                        >
                          <X size={16} aria-hidden="true" />
                        </button>
                      </li>
                    );
                  })}
                </ul>
              )}

              {count < MAX_ITEMS && (
                <div className="qp-add">
                  <label className="qp-search">
                    <Search size={16} aria-hidden="true" />
                    <input
                      type="search"
                      value={query}
                      onChange={e => setQuery(e.target.value)}
                      placeholder="Add another product: name or catalogue no."
                      aria-label="Search products to add"
                      autoComplete="off"
                    />
                  </label>
                  {query.trim().length >= 2 && (
                    <ul className="qp-results" aria-label="Matching products">
                      {results.length === 0 ? (
                        <li className="qp-no-results">No matching products.</li>
                      ) : (
                        results.map(p => (
                          <li key={p.id}>
                            <button type="button" onClick={() => addFromSearch(p)}>
                              <Plus size={15} aria-hidden="true" />
                              <span>
                                <b>{p.name}</b>
                                {sku(p) && <small>{sku(p)}</small>}
                              </span>
                            </button>
                          </li>
                        ))
                      )}
                    </ul>
                  )}
                </div>
              )}

              <form
                id="qp-form"
                className="enquiry-form qp-form"
                onSubmit={submit}
                noValidate
              >
                <label className="honeypot" aria-hidden="true">
                  Leave blank
                  <input name="website" tabIndex={-1} autoComplete="off" />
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
                  disabled={sending || count === 0}
                  aria-busy={sending}
                >
                  {sending
                    ? "Sending…"
                    : count > 1
                      ? `Send quote request (${count} products)`
                      : "Send quote request"}
                  {!sending && <ArrowRight size={16} aria-hidden="true" />}
                </button>
              </form>
            </div>
          )}

          {sent && (
            <div className="qp-body qp-done" role="status">
              <CheckCircle2 className="qp-done-icon" aria-hidden="true" />
              <SheetTitle className="qp-title">Quote request sent</SheetTitle>
              <SheetDescription className="qp-lead">
                Thank you. Our team will send your quotation for{" "}
                {sent.count === 1 ? "this product" : `all ${sent.count} products`},
                usually within one working day.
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
              {sent.status && (
                <Link
                  href={sent.status}
                  className="button button-light qp-track"
                  onClick={() => setOpen(false)}
                >
                  Track this request <ArrowRight size={16} aria-hidden="true" />
                </Link>
              )}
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
    </>
  );
}
