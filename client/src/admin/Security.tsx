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

/** Mobile number on the login, and texted codes as a second sign-in step. */
export function TextCodes() {
  const { toast } = useUi();
  const utils = trpc.useUtils();
  const me = trpc.auth.me.useQuery();
  const status = trpc.auth.smsStatus.useQuery();
  const [phone, setPhone] = useState("");
  const [pending, setPending] = useState<string | null>(null);
  const [code, setCode] = useState("");
  const [password, setPassword] = useState("");
  const [askPassword, setAskPassword] = useState<"off" | "remove" | null>(null);
  const saved = (user: NonNullable<ReturnType<typeof utils.auth.me.getData>>, msg: string) => {
    utils.auth.me.setData(undefined, user);
    setPassword("");
    setAskPassword(null);
    toast(msg);
  };
  const start = trpc.auth.phoneStart.useMutation({
    onSuccess: r => { setPending(r.phone); setCode(""); toast(`Code sent to ${r.phone}.`); },
    onError: e => toast(e.message, "error"),
  });
  const confirmPhone = trpc.auth.phoneConfirm.useMutation({
    onSuccess: u => { setPending(null); setPhone(""); setCode(""); saved(u, "Mobile number confirmed."); },
    onError: e => toast(e.message, "error"),
  });
  const setSms = trpc.auth.smsTwoFactorSet.useMutation({
    onSuccess: (u, v) => saved(u, v.enabled ? "Text message codes are on." : "Text message codes are off."),
    onError: e => toast(e.message, "error"),
  });
  const remove = trpc.auth.phoneRemove.useMutation({
    onSuccess: u => saved(u, "Mobile number removed."),
    onError: e => toast(e.message, "error"),
  });

  if (!me.data) return null;
  const configured = status.data?.configured;
  const number = me.data.phone;

  function onStart(e: FormEvent) {
    e.preventDefault();
    start.mutate({ phone });
  }
  function onConfirm(e: FormEvent) {
    e.preventDefault();
    confirmPhone.mutate({ code });
  }
  function onPassword(e: FormEvent) {
    e.preventDefault();
    if (askPassword === "off") setSms.mutate({ enabled: false, password });
    else remove.mutate({ password });
  }

  return (
    <div className="adm-card adm-panel">
      <h2>Text message codes</h2>
      {status.data && !configured && (
        <p className="adm-muted">Texts are not set up on the server yet: add the Twilio details to the server's .env file (see docs/twilio.md).</p>
      )}
      {number ? (
        <p className={me.data.smsTwoFactor ? "adm-ok" : "adm-muted"}>
          Mobile number <b>{number}</b>.{" "}
          {me.data.smsTwoFactor ? "Sign-in can use a code texted to this number." : "Text codes at sign-in are off."}
        </p>
      ) : (
        <p className="adm-muted">Add your mobile number to get sign-in codes by text: handy as a second step, or as a backup to your authenticator app.</p>
      )}

      {pending ? (
        <form onSubmit={onConfirm} className="adm-form-grid">
          <label className="adm-field">
            <span>Code texted to {pending}</span>
            <input className="adm-input" inputMode="numeric" autoComplete="one-time-code" maxLength={8} value={code} onChange={e => setCode(e.target.value)} required autoFocus />
          </label>
          <div>
            <button className="adm-btn" type="submit" disabled={confirmPhone.isPending || code.trim().length < 6}>
              {confirmPhone.isPending ? "Checking…" : "Confirm number"}
            </button>{" "}
            <button className="adm-btn adm-btn-ghost" type="button" onClick={() => setPending(null)}>Cancel</button>
          </div>
        </form>
      ) : askPassword ? (
        <form onSubmit={onPassword} className="adm-form-grid">
          <label className="adm-field">
            <span>Your password, to confirm</span>
            <input className="adm-input" type="password" autoComplete="current-password" value={password} onChange={e => setPassword(e.target.value)} required autoFocus />
          </label>
          <div>
            <button className="adm-btn adm-btn-ghost" type="submit" disabled={setSms.isPending || remove.isPending || !password}>
              {askPassword === "off" ? "Turn off text codes" : "Remove number"}
            </button>{" "}
            <button className="adm-btn adm-btn-ghost" type="button" onClick={() => { setAskPassword(null); setPassword(""); }}>Cancel</button>
          </div>
        </form>
      ) : (
        <>
          {configured && (
            <form onSubmit={onStart} className="adm-form-grid">
              <label className="adm-field">
                <span>{number ? "Change mobile number" : "Mobile number"}</span>
                <input className="adm-input" type="tel" autoComplete="tel" placeholder="+91 98765 43210" value={phone} onChange={e => setPhone(e.target.value)} required />
              </label>
              <div>
                <button className="adm-btn adm-btn-ghost" type="submit" disabled={start.isPending || phone.trim().length < 6}>
                  {start.isPending ? "Sending…" : "Text me a code"}
                </button>
              </div>
            </form>
          )}
          {number && (
            <div className="adm-form-actions" style={{ marginTop: 14 }}>
              {me.data.smsTwoFactor ? (
                <button className="adm-btn adm-btn-ghost" type="button" onClick={() => setAskPassword("off")}>Turn off text codes</button>
              ) : (
                configured && (
                  <button className="adm-btn" type="button" disabled={setSms.isPending} onClick={() => setSms.mutate({ enabled: true })}>
                    Use text codes at sign-in
                  </button>
                )
              )}
              <button className="adm-btn adm-btn-ghost" type="button" onClick={() => setAskPassword("remove")}>Remove number</button>
            </div>
          )}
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
