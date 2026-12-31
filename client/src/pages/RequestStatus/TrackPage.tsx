import { useState, type FormEvent } from "react";
import { ArrowRight } from "lucide-react";
import { Link, useLocation } from "wouter";
import { CodeForm } from "@/components/EmailCode";
import { PageIntro } from "@/components/PageIntro";
import { meta } from "@/lib/meta";
import { trackSession, useOwnRequests, type OwnRequests } from "@/lib/ownRequests";
import { post } from "@/lib/post";
import { phoneHref, shows, siteSettings } from "@/lib/settings";
import { PAGE_SEO } from "@shared/seo.mjs";
import { RequestBoard } from "./RequestView";
import "./RequestStatusPage.css";

/**
 * Finds a visitor's requests: their email address, then the code sent to it.
 * Those who have their reference can use that instead (no email needed).
 */
/** The page stays at its address when tracking is switched off, and says whom to ask. */
export function TrackPage() {
  return shows("track") ? <Tracker /> : <TrackingOff />;
}

function TrackingOff() {
  meta(PAGE_SEO["/track"].title, PAGE_SEO["/track"].description, true);
  return (
    <main className="request-status-page">
      <PageIntro eyebrow="YOUR REQUESTS" title="Track your request" body="Our team can tell you where your request stands." />
      <section className="wrap rs-body">
        <div className="rs-card">
          <h2>Ask us about your request</h2>
          <p className="rs-muted">
            {siteSettings.phone && (
              <>
                Call <a href={phoneHref}>{siteSettings.phone}</a> or{" "}
              </>
            )}
            <Link href="/contact#enquiry">write to us</Link>. Please mention your reference (ENQ-…) if you have it.
          </p>
        </div>
      </section>
    </main>
  );
}

function Tracker() {
  meta(PAGE_SEO["/track"].title, PAGE_SEO["/track"].description, true);
  const [, go] = useLocation();
  const [email, setEmail] = useState("");
  const [ticket, setTicket] = useState("");
  const [own, setOwn] = useOwnRequests();
  const [byReference, setByReference] = useState(false);
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState("");

  async function run(work: () => Promise<void>) {
    setBusy(true);
    setError("");
    try {
      await work();
    } catch (e) {
      setError((e as Error).message);
    }
    setBusy(false);
  }
  const start = (to: string) =>
    run(async () => {
      const r = await post<{ ticket: string }>("/api/track/start", { email: to });
      setEmail(to);
      setTicket(r.ticket);
    });
  const check = (code: string) =>
    run(async () => {
      const r = await post<OwnRequests & { session: string }>("/api/track/check", { ticket, code });
      trackSession.set(r.session);
      setOwn(r);
      window.scrollTo({ top: 0 });
    });
  const find = (e: FormEvent<HTMLFormElement>) => {
    e.preventDefault();
    const fd = new FormData(e.currentTarget);
    void run(async () => {
      const r = await post<{ status: string }>("/api/request-status/find", { reference: fd.get("reference"), email: fd.get("email") });
      go(r.status);
    });
  };
  const restart = () => {
    trackSession.set("");
    setOwn(null);
    setTicket("");
    setError("");
  };
  const problem = error && <p className="ec-error" role="alert">{error}</p>;

  const another = (
    <div className="ec-links">
      <button type="button" onClick={restart}>Use another email</button>
    </div>
  );

  if (own?.requests.length)
    return (
      <main className="request-status-page">
        <PageIntro
          eyebrow="YOUR REQUESTS"
          title={own.requests[0].firstName ? `Hello ${own.requests[0].firstName}` : "Your requests"}
          body={`Requests sent with ${own.email}`}
        />
        <section className="wrap rs-body">
          <RequestBoard requests={own.requests}>{another}</RequestBoard>
        </section>
      </main>
    );

  return (
    <main className="request-status-page">
      <PageIntro
        eyebrow="YOUR REQUESTS"
        title="Track your request"
        body={byReference ? "Enter your reference and email address." : "Enter your email address once and see every request you have sent. No reference or password needed."}
      />
      <section className="wrap rs-body">
        {own === undefined ? (
          <p className="rs-muted">Loading your requests…</p>
        ) : own ? (
          <div className="rs-card">
            <h2>No requests yet</h2>
            <p className="rs-muted rs-sent">There are no requests with <b>{own.email}</b>.</p>
            {another}
          </div>
        ) : byReference ? (
          <form className="rs-card enquiry-form rs-find" onSubmit={find}>
            <label>
              <span className="field-label">Reference</span>
              <input name="reference" required maxLength={40} placeholder="ENQ-2026-0142" autoComplete="off" autoCapitalize="characters" spellCheck={false} />
            </label>
            <label>
              <span className="field-label">Email address</span>
              <input name="email" type="email" required maxLength={320} placeholder="name@organisation.com" autoComplete="email" />
            </label>
            {problem}
            <button className="button" type="submit" disabled={busy}>
              {busy ? "Looking…" : "Track request"} <ArrowRight size={16} aria-hidden="true" />
            </button>
          </form>
        ) : ticket ? (
          <div className="rs-card">
            <h2>Check your email</h2>
            <p className="rs-muted rs-sent">
              If you have sent us a request with <b>{email}</b>, a code is on its way there. It works for 10 minutes. Look in your spam folder too.
            </p>
            <CodeForm key={ticket} busy={busy} onCode={code => void check(code)} />
            {problem}
            <div className="ec-links">
              <button type="button" onClick={() => void start(email)} disabled={busy}>Send a new code</button>
              <button type="button" onClick={restart} disabled={busy}>Use another email</button>
            </div>
          </div>
        ) : (
          <form
            className="rs-card enquiry-form rs-find"
            onSubmit={e => {
              e.preventDefault();
              void start(String(new FormData(e.currentTarget).get("email") || "").trim());
            }}
          >
            <label>
              <span className="field-label">Email address</span>
              <input name="email" type="email" required maxLength={320} defaultValue={email} placeholder="name@organisation.com" autoComplete="email" />
            </label>
            {problem}
            <button className="button" type="submit" disabled={busy}>
              {busy ? "Sending…" : "Send code"} <ArrowRight size={16} aria-hidden="true" />
            </button>
          </form>
        )}
        {own === null && (
          <div className="rs-card">
            <h2>{byReference ? "No reference?" : "Code not arriving?"}</h2>
            <div className="ec-links">
              <button
                type="button"
                onClick={() => {
                  setByReference(!byReference);
                  setError("");
                }}
              >
                {byReference ? "Get a code by email instead" : "Use your reference (ENQ-…) instead"}
              </button>
            </div>
            <p className="rs-muted">
              You can also{" "}
              {siteSettings.phone && (
                <>
                  call <a href={phoneHref}>{siteSettings.phone}</a> or{" "}
                </>
              )}
              <Link href="/contact#enquiry">write to us</Link>.
            </p>
          </div>
        )}
      </section>
    </main>
  );
}
