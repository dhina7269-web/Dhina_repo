import { useEffect, useRef, useState, type FormEvent } from "react";
import type { OwnRequest } from "@/lib/ownRequests";
import { post } from "@/lib/post";
import { CANCEL_REASONS, OTHER_REASON } from "@shared/enquiry";

/** Cancelling a request: a quiet button, then the reason, which our team gets to read. */
export function CancelRequest({ request, link, onDone }: { request: OwnRequest; link: string; onDone: (r: OwnRequest) => void }) {
  const [open, setOpen] = useState(false);
  const [reason, setReason] = useState("");
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState("");
  const form = useRef<HTMLFormElement>(null);
  useEffect(() => {
    if (open) form.current?.querySelector("input")?.focus();
  }, [open]);

  if (!open)
    return (
      <div className="rs-cancel">
        <button type="button" className="rs-cancel-open" onClick={() => setOpen(true)}>Cancel this request</button>
      </div>
    );

  async function submit(e: FormEvent<HTMLFormElement>) {
    e.preventDefault();
    const details = String(new FormData(e.currentTarget).get("details") || "");
    setBusy(true);
    setError("");
    try {
      onDone(await post<OwnRequest>(`/api/request-status/${link.split("/").pop()}/cancel`, { reason, details }));
    } catch (err) {
      setError((err as Error).message);
      setBusy(false);
    }
  }
  const other = reason === OTHER_REASON;

  return (
    <form className="rs-cancel is-open" ref={form} onSubmit={e => void submit(e)}>
      <fieldset disabled={busy}>
        <legend>Why are you cancelling?</legend>
        {CANCEL_REASONS.map(r => (
          <label key={r} className="rs-reason">
            <input type="radio" name="reason" value={r} required checked={reason === r} onChange={() => setReason(r)} />
            {r}
          </label>
        ))}
        <label className="rs-reason-more">
          <span>{other ? "Please tell us the reason" : "Anything to add? (optional)"}</span>
          <textarea name="details" rows={3} maxLength={500} required={other} />
        </label>
        <p className="rs-muted">
          We stop working on {request.reference}{request.quote ? ` and quotation ${request.quote.number} ends` : ""}. You can send a new request at any time.
        </p>
        {error && <p className="ec-error" role="alert">{error}</p>}
        <div className="rs-cancel-actions">
          <button type="submit" className="rs-cancel-yes">{busy ? "Cancelling…" : "Cancel request"}</button>
          <button type="button" className="rs-cancel-no" onClick={() => setOpen(false)}>Keep it</button>
        </div>
      </fieldset>
    </form>
  );
}
