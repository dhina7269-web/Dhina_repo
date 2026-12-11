import { useEffect, useState, type FormEvent } from "react";
import { Route, Switch, useLocation, useSearch } from "wouter";
import { trpc } from "@/lib/trpc";
import "./admin.css";

function Brand() {
  return (
    <div className="adm-brand">
      <img src="/images/oprl-logo.png" alt="" />
      <div>
        <b>OPRL</b>
        <small>Admin</small>
      </div>
    </div>
  );
}

/** Only allow returning to an admin page after sign-in (never another site). */
function safeNext(raw: string | null): string {
  if (!raw || !raw.startsWith("/admin") || raw.startsWith("//") || raw.startsWith("/admin/login")) return "/admin";
  return raw;
}

function useNoIndex() {
  useEffect(() => {
    const meta = document.createElement("meta");
    meta.name = "robots";
    meta.content = "noindex, nofollow";
    document.head.appendChild(meta);
    const title = document.title;
    document.title = "Admin | Oprl Biosciences";
    return () => {
      meta.remove();
      document.title = title;
    };
  }, []);
}

function LoginPage() {
  const [, navigate] = useLocation();
  const search = useSearch();
  const next = safeNext(new URLSearchParams(search).get("next"));
  const utils = trpc.useUtils();
  const me = trpc.auth.me.useQuery(undefined, { retry: false });
  const login = trpc.auth.login.useMutation({
    onSuccess: async user => {
      utils.auth.me.setData(undefined, user);
      navigate(next, { replace: true });
    },
  });

  useEffect(() => {
    if (me.data) navigate(next, { replace: true });
  }, [me.data, navigate, next]);

  function submit(e: FormEvent<HTMLFormElement>) {
    e.preventDefault();
    const f = new FormData(e.currentTarget);
    login.mutate({ email: String(f.get("email") || ""), password: String(f.get("password") || "") });
  }

  return (
    <div className="adm adm-login">
      <form className="adm-login-card" onSubmit={submit} noValidate>
        <Brand />
        <h1>Sign in</h1>
        <p className="adm-muted">Staff access to enquiries and products.</p>
        {login.error && <p className="adm-error" role="alert">{login.error.message}</p>}
        <label className="adm-field">
          <span>Email</span>
          <input className="adm-input" name="email" type="email" autoComplete="username" required autoFocus />
        </label>
        <label className="adm-field">
          <span>Password</span>
          <input className="adm-input" name="password" type="password" autoComplete="current-password" required />
        </label>
        <button className="adm-btn adm-btn-block" type="submit" disabled={login.isPending}>
          {login.isPending ? "Signing in…" : "Sign in"}
        </button>
      </form>
    </div>
  );
}

function ChangePassword() {
  const [done, setDone] = useState(false);
  const change = trpc.auth.changePassword.useMutation({ onSuccess: () => setDone(true) });
  const [mismatch, setMismatch] = useState(false);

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

function Dashboard() {
  const [, navigate] = useLocation();
  const utils = trpc.useUtils();
  const me = trpc.auth.me.useQuery(undefined, { retry: false });
  const logout = trpc.auth.logout.useMutation({
    onSettled: () => {
      utils.auth.me.setData(undefined, null);
      navigate("/admin/login", { replace: true });
    },
  });

  useEffect(() => {
    if (me.isSuccess && !me.data) {
      navigate(`/admin/login?next=${encodeURIComponent(window.location.pathname)}`, { replace: true });
    }
  }, [me.isSuccess, me.data, navigate]);

  if (me.isLoading || !me.data) {
    return <div className="adm adm-login"><p className="adm-muted">{me.isError ? "Could not reach the server." : "Loading…"}</p></div>;
  }
  const user = me.data;

  return (
    <div className="adm">
      <header className="adm-top">
        <Brand />
        <div className="adm-user">
          <span>{user.name} · {user.role}</span>
          <button className="adm-btn adm-btn-ghost" type="button" onClick={() => logout.mutate()} disabled={logout.isPending}>Sign out</button>
        </div>
      </header>
      <main className="adm-main">
        <h1>Welcome, {user.name.split(" ")[0]}</h1>
        <p className="adm-muted">The admin panel is being built in stages.</p>
        <div className="adm-grid">
          <div className="adm-card"><h2>Enquiries</h2><p>Quote requests, contact messages and job applications from the website.</p><span className="adm-tag">Next stage</span></div>
          <div className="adm-card"><h2>Products</h2><p>Add and edit products, prices and photos, then publish the changes.</p><span className="adm-tag">Coming soon</span></div>
        </div>
        <ChangePassword />
      </main>
    </div>
  );
}

export default function AdminApp() {
  useNoIndex();
  return (
    <Switch>
      <Route path="/admin/login" component={LoginPage} />
      <Route component={Dashboard} />
    </Switch>
  );
}
