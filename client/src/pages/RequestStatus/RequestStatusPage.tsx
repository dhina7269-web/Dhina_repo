import { useEffect, useState } from "react";
import { Link } from "wouter";
import { Check } from "lucide-react";
import { meta } from "@/lib/meta";
import { phoneHref, siteSettings } from "@/lib/settings";
import { STATUS_STEPS, type QuoteItem, type StatusStep } from "@shared/enquiry";
import { RequestProducts } from "./RequestProducts";
import "./RequestStatusPage.css";

/**
 * A visitor's own quote request, reached from the private link in their
 * confirmation email or the quote panel: /request/<id>-<signature>.
 * Shows where it stands, never prices or staff notes.
 */

type Status = {
  reference: string;
  kind: "quote" | "contact";
  firstName: string;
  received: string;
  subject: string;
  items: QuoteItem[];
  step: StatusStep;
  quote: { number: string; sentAt: string } | null;
};

const fmtDate = (iso: string) =>
  new Date(iso).toLocaleDateString("en-IN", {
    day: "numeric",
    month: "short",
    year: "numeric",
  });

const STEP_TEXT: Record<StatusStep, string> = {
  Received: "We have your request. Our team will look at it shortly.",
  "In progress":
    "Our team is preparing your quotation and may call or email you about the details.",
  "Quotation sent":
    "Your quotation has been emailed to you. Please check your inbox (and spam folder).",
  "Order confirmed": "Thank you for your order. Our team will be in touch about delivery.",
  Closed: "This request has been closed. Contact us if you still need help.",
};

/** A message that has not led to a quotation has no quotation steps. */
const MESSAGE_TEXT: Partial<Record<StatusStep, string>> = {
  Received: "We have your message. Our Chennai team will look at it shortly.",
  "In progress": "Our team is looking into your message and may call or email you.",
};

/** Copies the address of this page, the visitor's only way back to it. */
function CopyLink() {
  const [note, setNote] = useState("");
  return (
    <>
      <button
        type="button"
        className="rs-link"
        onClick={() => {
          // Undefined on a page without https.
          const done = navigator.clipboard?.writeText(window.location.href) ?? Promise.reject();
          done.then(
            () => setNote("Copied"),
            () => setNote("Please copy it from the address bar")
          );
        }}
      >
        Copy this link
      </button>
      <span role="status">{note && ` · ${note}`}</span>
    </>
  );
}

export function RequestStatusPage({ token }: { token: string }) {
  meta("Your quote request", "Check the progress of your quote request.");
  const [state, setState] = useState<"loading" | "missing" | "error" | Status>(
    "loading"
  );

  useEffect(() => {
    // Private page: keep it out of search engines.
    const robots = document.createElement("meta");
    robots.name = "robots";
    robots.content = "noindex, nofollow";
    document.head.appendChild(robots);
    return () => robots.remove();
  }, []);

  useEffect(() => {
    let live = true;
    setState("loading");
    fetch(`/api/request-status/${encodeURIComponent(token)}`)
      .then(async r => {
        const data = await r.json().catch(() => ({}));
        if (!live) return;
        if (r.ok && data.ok) setState(data as Status);
        else setState(r.status === 404 ? "missing" : "error");
      })
      .catch(() => live && setState("error"));
    return () => {
      live = false;
    };
  }, [token]);

  const s = typeof state === "object" ? state : null;
  const stepIndex = s ? STATUS_STEPS.indexOf(s.step as (typeof STATUS_STEPS)[number]) : -1;

  const text = s && ((s.kind === "contact" && MESSAGE_TEXT[s.step]) || STEP_TEXT[s.step]);
  const showSteps = s && s.step !== "Closed" && !(s.kind === "contact" && MESSAGE_TEXT[s.step]);
  const missing = state === "missing";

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

  return (
    <main className="request-status-page" aria-busy={state === "loading"}>
      <div className="wrap">
        <article className="rs-sheet">
          <header>
            <h1>
              {s
                ? s.reference
                : state === "loading"
                  ? "Loading your request…"
                  : missing
                    ? "We could not find this request"
                    : "Your request could not be loaded"}
            </h1>
            {s && (
              <p>
                {s.firstName ? `Hello ${s.firstName}. ` : ""}We received your{" "}
                {s.kind === "contact" ? "message" : "quote request"} on {fmtDate(s.received)}.
              </p>
            )}
            {missing && (
              <p>
                The link may be incomplete. Please use the full link from your confirmation email. Still not
                working? {contact}.
              </p>
            )}
            {state === "error" && (
              <p>
                Please check your connection and{" "}
                <button type="button" className="rs-link" onClick={() => window.location.reload()}>
                  try again
                </button>
                .
              </p>
            )}
          </header>

          {s && (
            <section aria-label="Progress">
              {showSteps && (
                <ol className="rs-steps">
                  {STATUS_STEPS.map((label, i) => (
                    <li
                      key={label}
                      className={i < stepIndex ? "is-done" : i === stepIndex ? "is-now" : ""}
                      aria-current={i === stepIndex ? "step" : undefined}
                    >
                      <span className="rs-dot">
                        {i < stepIndex && <Check size={12} strokeWidth={3} aria-hidden="true" />}
                      </span>
                      <span>{label}</span>
                    </li>
                  ))}
                </ol>
              )}
              <p className="rs-now">
                {text}
                {s.quote && (
                  <>
                    {" "}
                    Quotation <b>{s.quote.number}</b>, {fmtDate(s.quote.sentAt)}.
                  </>
                )}
              </p>
            </section>
          )}

          {s && (s.items.length > 0 || s.subject) && (
            <section aria-label={s.items.length > 1 ? "Products requested" : "Product requested"}>
              <RequestProducts items={s.items.length ? s.items : [{ name: s.subject, quantity: "" }]} />
            </section>
          )}

          {s && (
            <footer>
              <p>Questions? {contact}.</p>
              <p>
                <CopyLink />
              </p>
            </footer>
          )}
        </article>
      </div>
    </main>
  );
}
