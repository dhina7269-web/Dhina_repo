import { useState, type FormEvent } from "react";
import { CheckCircle2 } from "lucide-react";
import { orCall } from "@/lib/settings";
import { trackSession } from "@/lib/ownRequests";
import { post } from "@/lib/post";
import "./EmailCode.css";

/** The six-digit code box itself. Used here and on the "Track your request" page. */
export function CodeForm({ busy, onCode }: { busy: boolean; onCode: (code: string) => void }) {
  return (
    <form
      className="ec-form"
      onSubmit={(e: FormEvent<HTMLFormElement>) => {
        e.preventDefault();
        onCode(String(new FormData(e.currentTarget).get("code") || ""));
      }}
    >
      <label>
        <span className="field-label">6-digit code</span>
        <input name="code" required inputMode="numeric" autoComplete="one-time-code" pattern="\s*(\d\s*){6}" maxLength={12} title="The 6 digits from the email" placeholder="000000" />
      </label>
      <button className="button" type="submit" disabled={busy}>
        {busy ? "Checking…" : "Confirm"}
      </button>
    </form>
  );
}

/** After a quote request: confirm the email address with the code sent to it, or correct it. */
export function EmailCode({ ticket: first, email: firstEmail }: { ticket: string; email: string }) {
  const [ticket, setTicket] = useState(first);
  const [email, setEmail] = useState(firstEmail);
  const [editing, setEditing] = useState(false);
  const [busy, setBusy] = useState(false);
  const [done, setDone] = useState(false);
  const [note, setNote] = useState("");
  const [error, setError] = useState("");

  async function run(work: () => Promise<void>) {
    setBusy(true);
    setNote("");
    setError("");
    try {
      await work();
    } catch (e) {
      setError((e as Error).message);
    }
    setBusy(false);
  }
  const check = (code: string) =>
    run(async () => {
      const r = await post<{ session: string }>("/api/enquiry-email/check", { ticket, code });
      trackSession.set(r.session);
      setDone(true);
    });
  const resend = (to: string) =>
    run(async () => {
      const r = await post<{ ticket: string; email: string }>("/api/enquiry-email/resend", { ticket, email: to });
      setTicket(r.ticket);
      setEmail(r.email);
      setEditing(false);
      setNote(`A new code is on its way to ${r.email}.`);
    });

  if (done)
    return (
      <p className="ec-done" role="status">
        <CheckCircle2 size={18} aria-hidden="true" /> <span>{email} is confirmed.</span>
      </p>
    );
  return (
    <section className="ec-box" aria-label="Confirm your email address">
      <h3>Confirm your email</h3>
      <p>
        Your request is with us. We emailed a code to <b>{email}</b>; enter it so we know your quotation will reach you.
      </p>
      {editing ? (
        <form
          className="ec-form"
          onSubmit={e => {
            e.preventDefault();
            void resend(String(new FormData(e.currentTarget).get("email") || ""));
          }}
        >
          <label>
            <span className="field-label">Correct email address</span>
            <input name="email" type="email" required maxLength={320} defaultValue={email} autoComplete="email" autoFocus />
          </label>
          <button className="button" type="submit" disabled={busy}>
            {busy ? "Saving…" : "Save and send code"}
          </button>
        </form>
      ) : (
        <CodeForm key={ticket} busy={busy} onCode={check} />
      )}
      {error && <p className="ec-error" role="alert">{error}</p>}
      {note && <p className="ec-note" role="status">{note}</p>}
      <div className="ec-links">
        {editing ? (
          <button type="button" onClick={() => setEditing(false)} disabled={busy}>Keep {email}</button>
        ) : (
          <>
            <button type="button" onClick={() => setEditing(true)} disabled={busy}>Wrong email? Change it</button>
            <button type="button" onClick={() => void resend(email)} disabled={busy}>Send a new code</button>
          </>
        )}
      </div>
      <p className="ec-help">No email? Look in your spam folder{orCall}.</p>
    </section>
  );
}
