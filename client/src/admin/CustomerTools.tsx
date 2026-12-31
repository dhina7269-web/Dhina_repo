import { useState } from "react";
import { trpc } from "@/lib/trpc";
import { greetingName } from "@shared/quote";
import type { MailedStep } from "@shared/customerOptions";
import { useUi } from "./ui";

/** Parts of an enquiry's page that deal with reaching the customer. */

/** The customer's address: correct it, or mark it as checked. */
export function EmailField({ id, email, verified }: { id: number; email: string | null; verified: boolean | null }) {
  const utils = trpc.useUtils();
  const { toast } = useUi();
  const [editing, setEditing] = useState(false);
  const options = {
    onSuccess: () => {
      setEditing(false);
      void utils.enquiries.invalidate();
      void utils.customers.invalidate();
    },
    onError: (e: { message: string }) => toast(e.message, "error"),
  };
  const setEmail = trpc.enquiries.setEmail.useMutation(options);
  const confirmEmail = trpc.enquiries.confirmEmail.useMutation(options);

  if (editing)
    return (
      <form
        className="adm-inline-row adm-email-edit"
        onSubmit={ev => {
          ev.preventDefault();
          const to = String(new FormData(ev.currentTarget).get("email") || "");
          setEmail.mutate({ id, email: to }, { onSuccess: () => toast("Email address saved. Nothing was sent; use Resend confirmation for that.") });
        }}
      >
        <input className="adm-input" name="email" type="email" required maxLength={320} defaultValue={email ?? ""} aria-label="Customer's email address" autoFocus />
        <button className="adm-btn adm-btn-sm" type="submit" disabled={setEmail.isPending}>{setEmail.isPending ? "Saving…" : "Save"}</button>
        <button className="adm-btn adm-btn-ghost adm-btn-sm" type="button" onClick={() => setEditing(false)}>Cancel</button>
      </form>
    );
  return (
    <>
      {email ? <a href={`mailto:${email}`}>{email}</a> : "–"}
      {verified === true && <span className="adm-muted adm-small"> · verified</span>}
      {verified === false && (
        <div className="adm-muted adm-small">Not verified: the customer has not entered the emailed code. If you get no answer by email, call them.</div>
      )}
      <div className="adm-link-row">
        <button type="button" onClick={() => setEditing(true)}>{email ? "Correct the address" : "Add an address"}</button>
        {email && verified !== true && (
          <button type="button" disabled={confirmEmail.isPending} onClick={() => confirmEmail.mutate({ id }, { onSuccess: () => toast("Marked as verified.") })}>
            Mark as verified
          </button>
        )}
      </div>
    </>
  );
}

/** What the customer sees on their tracking page, and ways to get them there. */
export function CustomerTracking({ id, name, email, phoneDigits }: { id: number; name: string; email: string | null; phoneDigits: string }) {
  const { toast, confirm } = useUi();
  const q = trpc.enquiries.tracking.useQuery({ id });
  const options = trpc.content.customerOptions.get.useQuery();
  const resend = trpc.enquiries.resendConfirmation.useMutation({
    onSuccess: r => toast(`Confirmation sent to ${r.to}.`),
    onError: e => toast(e.message, "error"),
  });
  if (!q.data) return null;
  const url = `${window.location.origin}${q.data.path}`;
  const mails = options.data?.statusMails ?? [];
  const mailed = ([["In progress", "Contacted"], ["Closed", "Closed"]] satisfies [MailedStep, string][]).filter(([step]) => mails.includes(step)).map(([, label]) => label);
  const text = `Hi ${greetingName(name) || "there"}, this is OPRL Biosciences. You can see the progress of your request here: ${url}`;

  return (
    <>
      {options.data && email && (
        <p className="adm-muted adm-small">
          {mailed.length ? `${mailed.join(" and ")} also email${mailed.length === 1 ? "s" : ""} the customer.` : "Changing the status does not email the customer."}
        </p>
      )}
      <h2 className="adm-sub">Customer's tracking page</h2>
      <p className="adm-small">They see: <b>{q.data.step}</b></p>
      <div className="adm-tool-buttons">
        <a className="adm-btn adm-btn-ghost adm-btn-sm" href={url} target="_blank" rel="noopener noreferrer">Open page</a>
        <button
          type="button"
          className="adm-btn adm-btn-ghost adm-btn-sm"
          onClick={() => navigator.clipboard.writeText(url).then(() => toast("Link copied."), () => toast("Could not copy. Open the page and copy its address.", "error"))}
        >
          Copy link
        </button>
        {phoneDigits && (
          <a className="adm-btn adm-btn-ghost adm-btn-sm" href={`https://wa.me/${phoneDigits}?text=${encodeURIComponent(text)}`} target="_blank" rel="noopener noreferrer">
            Send link on WhatsApp
          </a>
        )}
        {email && (
          <button
            type="button"
            className="adm-btn adm-btn-ghost adm-btn-sm"
            disabled={resend.isPending}
            onClick={async () => {
              if (await confirm({ title: "Send the confirmation again?", body: `It goes to ${email} with the reference and the tracking link.`, confirmLabel: "Send" })) resend.mutate({ id });
            }}
          >
            {resend.isPending ? "Sending…" : "Resend confirmation"}
          </button>
        )}
      </div>
      <p className="adm-hint">The link is private to this customer. It needs no login.</p>
    </>
  );
}
