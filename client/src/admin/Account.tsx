import { useState, type FormEvent } from "react";
import { trpc } from "@/lib/trpc";

export function ChangePassword() {
  const [done, setDone] = useState(false);
  const [mismatch, setMismatch] = useState(false);
  const change = trpc.auth.changePassword.useMutation({ onSuccess: () => setDone(true) });

  function submit(e: FormEvent<HTMLFormElement>) {
    e.preventDefault();
    const form = e.currentTarget;
    const f = new FormData(form);
    const nextPw = String(f.get("next") || "");
    if (nextPw !== String(f.get("repeat") || "")) {
      setMismatch(true);
      return;
    }
    setMismatch(false);
    setDone(false);
    change.mutate({ current: String(f.get("current") || ""), next: nextPw }, { onSuccess: () => form.reset() });
  }

  return (
    <form className="adm-card adm-panel" onSubmit={submit}>
      <h2>Change password</h2>
      <p style={{ marginBottom: 14 }}>At least 10 characters, with letters and numbers. Other devices are signed out.</p>
      {done && <p className="adm-ok">Password changed.</p>}
      {mismatch && <p className="adm-error">The new passwords do not match.</p>}
      {change.error && <p className="adm-error">{change.error.message}</p>}
      <label className="adm-field"><span>Current password</span><input className="adm-input" name="current" type="password" autoComplete="current-password" required /></label>
      <label className="adm-field"><span>New password</span><input className="adm-input" name="next" type="password" autoComplete="new-password" required /></label>
      <label className="adm-field"><span>Repeat new password</span><input className="adm-input" name="repeat" type="password" autoComplete="new-password" required /></label>
      <button className="adm-btn" type="submit" disabled={change.isPending}>{change.isPending ? "Saving…" : "Change password"}</button>
    </form>
  );
}
