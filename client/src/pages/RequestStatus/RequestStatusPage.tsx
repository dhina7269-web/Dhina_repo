import { useEffect, useState } from "react";
import { Link } from "wouter";
import { Check, Mail, Phone } from "lucide-react";
import { PageIntro } from "@/components/PageIntro";
import { meta } from "@/lib/meta";
import { phoneHref, siteSettings } from "@/lib/settings";
import { STATUS_STEPS, type QuoteItem, type StatusStep } from "@shared/enquiry";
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
  Received: "We have your request. Our Chennai team will look at it shortly.",
  "In progress":
    "Our team is preparing your quotation and may call or email you about the details.",
  "Quotation sent":
    "Your quotation has been emailed to you. Please check your inbox (and spam folder).",
  "Order confirmed": "Thank you for your order. Our team will be in touch about delivery.",
  Closed: "This request has been closed. Contact us if you still need help.",
};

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

  return (
    <main className="request-status-page">
      <PageIntro
        eyebrow={s?.kind === "contact" ? "YOUR MESSAGE" : "YOUR QUOTE REQUEST"}
        title={s ? s.reference : "Your quote request"}
        body={
          s
            ? `${s.firstName ? `Hello ${s.firstName}. ` : ""}Received on ${fmtDate(s.received)}.`
            : ""
        }
      />

      <section className="wrap rs-body" aria-live="polite">
        {state === "loading" && <p className="rs-muted">Loading your request…</p>}

        {(state === "missing" || state === "error") && (
          <div className="rs-card">
            <h2>
              {state === "missing"
                ? "We could not find this request"
                : "Your request could not be loaded"}
            </h2>
            <p className="rs-muted">
              {state === "missing"
                ? "The link may be incomplete. Please use the full link from your confirmation email, or call us with your reference."
                : "Please check your connection and try again."}
            </p>
            <Link className="button" href="/contact#enquiry">
              Contact us
            </Link>
          </div>
        )}

        {s && (
          <>
            <div className="rs-card">
              <h2>Progress</h2>
              {s.step === "Closed" ? (
                <p className="rs-closed">{STEP_TEXT.Closed}</p>
              ) : (
                <>
                  <ol className="rs-steps">
                    {STATUS_STEPS.map((label, i) => (
                      <li
                        key={label}
                        className={
                          i < stepIndex ? "is-done" : i === stepIndex ? "is-now" : ""
                        }
                        aria-current={i === stepIndex ? "step" : undefined}
                      >
                        <span className="rs-dot">
                          {i < stepIndex ? <Check size={14} aria-hidden="true" /> : i + 1}
                        </span>
                        <span className="rs-label">{label}</span>
                      </li>
                    ))}
                  </ol>
                  <p className="rs-now">{STEP_TEXT[s.step]}</p>
                </>
              )}
              {s.quote && (
                <p className="rs-quote">
                  Quotation <b>{s.quote.number}</b> was emailed on{" "}
                  {fmtDate(s.quote.sentAt)}.
                </p>
              )}
            </div>

            {(s.items.length > 0 || s.subject) && (
              <div className="rs-card">
                <h2>{s.items.length > 1 ? "Products requested" : "Product requested"}</h2>
                {s.items.length > 0 ? (
                  <ul className="rs-items">
                    {s.items.map((it, i) => (
                      <li key={`${it.name}-${i}`}>
                        <span>
                          <b>{it.name}</b>
                          {it.sku && <small>Cat. no. {it.sku}</small>}
                        </span>
                        <span className="rs-qty">{it.quantity}</span>
                      </li>
                    ))}
                  </ul>
                ) : (
                  <p>
                    <b>{s.subject}</b>
                  </p>
                )}
              </div>
            )}

            <div className="rs-card rs-help">
              <h2>Questions?</h2>
              <p className="rs-muted">
                Quote <b>{s.reference}</b> and we will find your request straight away.
              </p>
              <div className="rs-help-actions">
                {siteSettings.phone && (
                  <a className="button button-light" href={phoneHref}>
                    <Phone size={16} aria-hidden="true" /> {siteSettings.phone}
                  </a>
                )}
                <Link className="button button-light" href="/contact#enquiry">
                  <Mail size={16} aria-hidden="true" /> Write to us
                </Link>
              </div>
            </div>
          </>
        )}
      </section>
    </main>
  );
}
