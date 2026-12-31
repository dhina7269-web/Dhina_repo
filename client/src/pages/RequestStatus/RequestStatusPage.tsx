import { useEffect, useState } from "react";
import { Link } from "wouter";
import { PageIntro } from "@/components/PageIntro";
import { meta } from "@/lib/meta";
import { useOwnRequests, type OwnRequest } from "@/lib/ownRequests";
import { shows } from "@/lib/settings";
import { fmtDate, RequestBoard, SingleRequest } from "./RequestView";
import "./RequestStatusPage.css";

/**
 * A visitor's own quote request, reached from the private link in their
 * confirmation email or the quote panel: /request/<id>-<signature>.
 * Shows where it stands, never prices or staff notes. A visitor who confirmed
 * their address in this browser gets the rest of their requests beside it.
 */

export function RequestStatusPage({ token }: { token: string }) {
  meta("Your quote request", "Check the progress of your quote request.");
  const [state, setState] = useState<"loading" | "missing" | "error" | OwnRequest>(
    "loading"
  );

  const [own] = useOwnRequests();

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
        if (r.ok && data.ok) setState(data as OwnRequest);
        else setState(r.status === 404 ? "missing" : "error");
      })
      .catch(() => live && setState("error"));
    return () => {
      live = false;
    };
  }, [token]);

  const s = typeof state === "object" ? state : null;
  // The list may belong to another address than this link.
  const link = `/request/${token}`;
  const all = own?.requests.some(r => r.link === link) ? own.requests : null;
  const loading = state === "loading" || own === undefined;

  return (
    <main className="request-status-page">
      <PageIntro
        eyebrow={s?.kind === "contact" ? "YOUR MESSAGE" : "YOUR QUOTE REQUEST"}
        title={s?.firstName ? `Hello ${s.firstName}` : "Your quote request"}
        body={all ? `Requests sent with ${own!.email}` : s ? `Your request of ${fmtDate(s.received)}` : ""}
      />

      <section className="wrap rs-body">
        {loading && <p className="rs-muted">Loading your request…</p>}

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
            <Link className="button" href={state === "missing" && shows("track") ? "/track" : "/contact#enquiry"}>
              {state === "missing" ? "Find it with your email" : "Contact us"}
            </Link>
          </div>
        )}

        {s && !loading &&
          (all ? (
            <RequestBoard key={link} requests={all} first={link} />
          ) : (
            <SingleRequest
              key={link}
              request={s}
              link={link}
              aside={
                shows("track") && (
                  <div className="rs-more">
                    <h3>Sent us more than one?</h3>
                    <p>Confirm your email once and see all of them together.</p>
                    <Link className="button" href="/track">See all my requests</Link>
                  </div>
                )
              }
            />
          ))}
      </section>
    </main>
  );
}
