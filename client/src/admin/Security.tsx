import { useState, type FormEvent } from "react";
import { trpc } from "@/lib/trpc";
import { useUi } from "./ui";

const dtFmt = new Intl.DateTimeFormat("en-IN", { day: "numeric", month: "short", hour: "numeric", minute: "2-digit" });

/** Rough browser/OS label from the user-agent string. */
function deviceLabel(ua: string | null): string {
  if (!ua) return "Unknown device";
  const browser = /edg\//i.test(ua) ? "Edge" : /chrome\//i.test(ua) ? "Chrome" : /safari\//i.test(ua) ? "Safari" : /firefox\//i.test(ua) ? "Firefox" : "Browser";
  const os = /windows/i.test(ua) ? "Windows" : /android/i.test(ua) ? "Android" : /iphone|ipad/i.test(ua) ? "iOS" : /mac os/i.test(ua) ? "macOS" : /linux/i.test(ua) ? "Linux" : "";
  return [browser, os].filter(Boolean).join(" on ");
}

export function Devices() {
  const { toast, confirm } = useUi();
  const utils = trpc.useUtils();
  const sessions = trpc.auth.sessions.useQuery();
  const endOne = trpc.auth.sessionEnd.useMutation({
    onSuccess: () => void utils.auth.sessions.invalidate(),
    onError: e => toast(e.message, "error"),
  });
  const endAll = trpc.auth.sessionsEndAll.useMutation({
    onSuccess: (_r, vars) => {
      void utils.auth.sessions.invalidate();
      toast(vars.keepCurrent ? "Signed out of all other devices." : "Signed out everywhere — please sign in again.");
      if (!vars.keepCurrent) window.location.href = "/admin/login";
    },
    onError: e => toast(e.message, "error"),
  });

  async function onEndAll(keepCurrent: boolean) {
    const ok = await confirm({
      title: keepCurrent ? "Sign out other devices?" : "Sign out everywhere?",
      body: keepCurrent
        ? "Every other phone, computer and browser using this login will be signed out. This device stays signed in."
        : "Every device using this login — including this one — will be signed out. You will need to sign in again.",
      confirmLabel: keepCurrent ? "Sign out others" : "Sign out everywhere",
      danger: !keepCurrent,
    });
    if (ok) endAll.mutate({ keepCurrent });
  }

  return (
    <div className="adm-card adm-panel">
      <h2>Signed-in devices</h2>
      <p className="adm-muted" style={{ marginBottom: 14 }}>
        Everywhere this login is currently signed in. If you do not recognise a device, sign out everywhere and change your password.
      </p>
      {sessions.isLoading && <p className="adm-muted">Loading…</p>}
      {sessions.data && (
        <ul className="adm-device-list">
          {sessions.data.map(s => (
            <li key={s.id} className="adm-device-row">
              <div>
                <b>{deviceLabel(s.userAgent)}{s.current && <span className="adm-badge">This device</span>}</b>
                <div className="adm-muted adm-small">
                  {s.ip || "unknown IP"} · last active {dtFmt.format(new Date(s.lastSeenAt))}
                </div>
              </div>
              {!s.current && (
                <button className="adm-btn adm-btn-sm adm-btn-ghost" type="button" disabled={endOne.isPending} onClick={() => endOne.mutate({ id: s.id })}>
                  Sign out
                </button>
              )}
            </li>
          ))}
        </ul>
      )}
      <div className="adm-form-actions" style={{ marginTop: 14 }}>
        <button className="adm-btn adm-btn-ghost" type="button" disabled={endAll.isPending} onClick={() => void onEndAll(true)}>
          Sign out other devices
        </button>
        <button className="adm-btn adm-btn-ghost" type="button" disabled={endAll.isPending} onClick={() => void onEndAll(false)}>
          Sign out everywhere
        </button>
      </div>
    </div>
  );
}

export function TwoFactor() {
  const { toast } = useUi();
  const utils = trpc.useUtils();
  const me = trpc.auth.me.useQuery();
  const [setup, setSetup] = useState<{ secret: string; qr: string } | null>(null);
  const [code, setCode] = useState("");
  const start = trpc.auth.twoFactorSetup.useMutation({
    onSuccess: d => setSetup(d),
    onError: e => toast(e.message, "error"),
  });
  const enable = trpc.auth.twoFactorEnable.useMutation({
    onSuccess: () => {
      setSetup(null);
      setCode("");
      void utils.auth.me.invalidate();
      toast("Two-factor authentication is on.");
    },
    onError: e => toast(e.message, "error"),
  });
  const disable = trpc.auth.twoFactorDisable.useMutation({
    onSuccess: () => {
      setCode("");
      void utils.auth.me.invalidate();
      toast("Two-factor authentication is off.");
    },
    onError: e => toast(e.message, "error"),
  });

  const enabled = me.data?.totpEnabled;

  function onEnable(e: FormEvent) {
    e.preventDefault();
    enable.mutate({ code });
  }
  function onDisable(e: FormEvent) {
    e.preventDefault();
    disable.mutate({ code });
  }

  return (
    <div className="adm-card adm-panel">
      <h2>Two-factor authentication</h2>
      {enabled ? (
        <>
          <p className="adm-ok">On — you will need a code from your authenticator app each time you sign in.</p>
          <form onSubmit={onDisable} className="adm-form-grid">
            <label className="adm-field">
              <span>Code from your app</span>
              <input className="adm-input" inputMode="numeric" autoComplete="one-time-code" maxLength={8} value={code} onChange={e => setCode(e.target.value)} required />
            </label>
            <div>
              <button className="adm-btn adm-btn-ghost" type="submit" disabled={disable.isPending || code.trim().length < 6}>
                {disable.isPending ? "Checking…" : "Turn off"}
              </button>
            </div>
          </form>
        </>
      ) : setup ? (
        <>
          <ol className="adm-tfa-steps">
            <li>Scan this QR code with Google Authenticator, Microsoft Authenticator or a similar app.</li>
            <li>Or enter this key manually: <code>{setup.secret}</code></li>
            <li>Type the 6-digit code the app shows to finish.</li>
          </ol>
          <img className="adm-tfa-qr" src={setup.qr} alt="Two-factor QR code" width={180} height={180} />
          <form onSubmit={onEnable} className="adm-form-grid">
            <label className="adm-field">
              <span>6-digit code</span>
              <input className="adm-input" inputMode="numeric" autoComplete="one-time-code" maxLength={8} value={code} onChange={e => setCode(e.target.value)} required autoFocus />
            </label>
            <div>
              <button className="adm-btn" type="submit" disabled={enable.isPending || code.trim().length < 6}>
                {enable.isPending ? "Checking…" : "Turn on"}
              </button>{" "}
              <button className="adm-btn adm-btn-ghost" type="button" onClick={() => { setSetup(null); setCode(""); }}>
                Cancel
              </button>
            </div>
          </form>
        </>
      ) : (
        <>
          <p className="adm-muted">Adds a second step at sign-in: after your password, a 6-digit code from an authenticator app on your phone.</p>
          <button className="adm-btn" type="button" disabled={start.isPending} onClick={() => start.mutate()}>
            {start.isPending ? "Preparing…" : "Set up two-factor"}
          </button>
        </>
      )}
    </div>
  );
}

export function Backup() {
  const { toast } = useUi();
  const me = trpc.auth.me.useQuery();
  const last = trpc.system.lastBackup.useQuery(undefined, { enabled: me.data?.role === "admin" });
  const fmt = last.data?.at ? dtFmt.format(new Date(last.data.at)) : null;
  return (
    <div className="adm-card adm-panel">
      <h2>Database backup</h2>
      <p className="adm-muted" style={{ marginBottom: 14 }}>
        Downloads the whole database (products, enquiries, settings, accounts) as a file you can keep safe.
        {fmt ? ` Last downloaded ${fmt}.` : " No backup has been downloaded from this panel yet."}
      </p>
      <a className="adm-btn" href="/api/admin/backup" download>
        Download backup
      </a>
    </div>
  );
}
