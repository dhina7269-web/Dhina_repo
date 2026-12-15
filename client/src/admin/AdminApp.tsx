import { useEffect, useState, type FormEvent, type ReactNode } from "react";
import { Link, Route, Switch, useLocation, useSearch } from "wouter";
import { trpc } from "@/lib/trpc";
import { ChangePassword } from "./Account";
import { Backup, Devices, TwoFactor } from "./Security";
import Activity from "./Activity";
import Categories from "./Categories";
import Dashboard from "./Dashboard";
import { EnquiryDetail, EnquiryList } from "./Enquiries";
import { ProductEdit, ProductList } from "./Products";
import { UsersPage } from "./Users";
import { ContentIndex, ContentJobs, ContentReviews, ContentSettings } from "./Content";
import { ContentGallery, ContentHome } from "./ContentHome";
import { Media } from "./Media";
import { UiProvider } from "./ui";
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
  const [ticket, setTicket] = useState<string | null>(null);
  const finish = (user: { id: number; email: string; name: string; role: "admin" | "staff"; totpEnabled: boolean }) => {
    utils.auth.me.setData(undefined, user);
    navigate(next, { replace: true });
  };
  const login = trpc.auth.login.useMutation({
    onSuccess: res => {
      if ("twoFactor" in res && res.twoFactor) {
        setTicket(res.ticket);
        return;
      }
      finish("user" in res ? res.user : res);
    },
  });
  const login2fa = trpc.auth.login2fa.useMutation({
    onSuccess: user => finish(user),
  });

  useEffect(() => {
    if (me.data) navigate(next, { replace: true });
  }, [me.data, navigate, next]);

  function submit(e: FormEvent<HTMLFormElement>) {
    e.preventDefault();
    const f = new FormData(e.currentTarget);
    if (ticket) {
      login2fa.mutate({ ticket, code: String(f.get("code") || "") });
      return;
    }
    login.mutate({ email: String(f.get("email") || ""), password: String(f.get("password") || "") });
  }

  const error = login.error ?? login2fa.error;
  const pending = login.isPending || login2fa.isPending;

  return (
    <div className="adm adm-login">
      <form className="adm-login-card" onSubmit={submit} noValidate>
        <Brand />
        <h1>Sign in</h1>
        <p className="adm-muted">{ticket ? "Enter the 6-digit code from your authenticator app." : "Staff access to enquiries and products."}</p>
        {error && <p className="adm-error" role="alert">{error.message}</p>}
        {ticket ? (
          <>
            <label className="adm-field">
              <span>Authentication code</span>
              <input className="adm-input" name="code" inputMode="numeric" autoComplete="one-time-code" maxLength={8} required autoFocus />
            </label>
            <button className="adm-btn adm-btn-block" type="submit" disabled={pending}>
              {pending ? "Checking…" : "Verify"}
            </button>
            <p className="adm-muted" style={{ textAlign: "center", marginTop: 14, marginBottom: 0 }}>
              <button type="button" className="adm-linklike" onClick={() => { setTicket(null); login2fa.reset(); }}>
                Back to password
              </button>
            </p>
          </>
        ) : (
          <>
            <label className="adm-field">
              <span>Email</span>
              <input className="adm-input" name="email" type="email" autoComplete="username" required autoFocus />
            </label>
            <label className="adm-field">
              <span>Password</span>
              <input className="adm-input" name="password" type="password" autoComplete="current-password" required />
            </label>
            <button className="adm-btn adm-btn-block" type="submit" disabled={pending}>
              {pending ? "Signing in…" : "Sign in"}
            </button>
            <p className="adm-muted" style={{ textAlign: "center", marginTop: 14, marginBottom: 0 }}>
              <Link href="/admin/forgot">Forgot password?</Link>
            </p>
          </>
        )}
      </form>
    </div>
  );
}

function ForgotPage() {
  const forgot = trpc.auth.forgotPassword.useMutation();
  const [done, setDone] = useState(false);

  function submit(e: FormEvent<HTMLFormElement>) {
    e.preventDefault();
    const f = new FormData(e.currentTarget);
    forgot.mutate(
      { email: String(f.get("email") || "") },
      { onSuccess: () => setDone(true) }
    );
  }

  return (
    <div className="adm adm-login">
      <form className="adm-login-card" onSubmit={submit} noValidate>
        <Brand />
        <h1>Reset password</h1>
        {done ? (
          <>
            <p className="adm-ok" role="status">
              If a login exists for that email, a reset link is on its way. Check your inbox (and spam folder).
            </p>
            <p className="adm-muted" style={{ textAlign: "center" }}>
              <Link href="/admin/login">Back to sign in</Link>
            </p>
          </>
        ) : (
          <>
            <p className="adm-muted">Enter your staff email and we will send a reset link.</p>
            {forgot.error && <p className="adm-error" role="alert">{forgot.error.message}</p>}
            <label className="adm-field">
              <span>Email</span>
              <input className="adm-input" name="email" type="email" autoComplete="username" required autoFocus />
            </label>
            <button className="adm-btn adm-btn-block" type="submit" disabled={forgot.isPending}>
              {forgot.isPending ? "Sending…" : "Send reset link"}
            </button>
            <p className="adm-muted" style={{ textAlign: "center", marginTop: 14, marginBottom: 0 }}>
              <Link href="/admin/login">Back to sign in</Link>
            </p>
          </>
        )}
      </form>
    </div>
  );
}

function ResetPage() {
  const search = useSearch();
  const token = new URLSearchParams(search).get("token") || "";
  const reset = trpc.auth.resetPassword.useMutation();
  const [done, setDone] = useState(false);
  const [error, setError] = useState<string | null>(null);

  function submit(e: FormEvent<HTMLFormElement>) {
    e.preventDefault();
    const f = new FormData(e.currentTarget);
    const password = String(f.get("password") || "");
    const confirm = String(f.get("confirm") || "");
    if (password !== confirm) {
      setError("Passwords do not match.");
      return;
    }
    setError(null);
    reset.mutate({ token, password }, { onSuccess: () => setDone(true), onError: e => setError(e.message) });
  }

  return (
    <div className="adm adm-login">
      <form className="adm-login-card" onSubmit={submit} noValidate>
        <Brand />
        <h1>Choose a new password</h1>
        {done ? (
          <>
            <p className="adm-ok" role="status">Password updated. You have been signed out everywhere — sign in with the new password.</p>
            <p className="adm-muted" style={{ textAlign: "center" }}>
              <Link href="/admin/login">Go to sign in</Link>
            </p>
          </>
        ) : !token ? (
          <>
            <p className="adm-error" role="alert">This reset link is missing its token. Request a new one.</p>
            <p className="adm-muted" style={{ textAlign: "center" }}>
              <Link href="/admin/forgot">Request a reset link</Link>
            </p>
          </>
        ) : (
          <>
            <p className="adm-muted">At least 10 characters, with letters and numbers.</p>
            {error && <p className="adm-error" role="alert">{error}</p>}
            {reset.error && <p className="adm-error" role="alert">{reset.error.message}</p>}
            <label className="adm-field">
              <span>New password</span>
              <input className="adm-input" name="password" type="password" autoComplete="new-password" required autoFocus />
            </label>
            <label className="adm-field">
              <span>Repeat password</span>
              <input className="adm-input" name="confirm" type="password" autoComplete="new-password" required />
            </label>
            <button className="adm-btn adm-btn-block" type="submit" disabled={reset.isPending}>
              {reset.isPending ? "Saving…" : "Set new password"}
            </button>
          </>
        )}
      </form>
    </div>
  );
}

function NavLink({ href, children, match }: { href: string; children: ReactNode; match: (p: string) => boolean }) {
  const [path] = useLocation();
  return (
    <Link href={href} className={match(path) ? "adm-nav-link on" : "adm-nav-link"}>
      {children}
    </Link>
  );
}

/** Signed-in layout: top bar with navigation; redirects to sign-in when needed. */
function Shell({ children }: { children: ReactNode }) {
  const [, navigate] = useLocation();
  const utils = trpc.useUtils();
  const me = trpc.auth.me.useQuery(undefined, { retry: false });
  const counts = trpc.enquiries.counts.useQuery(undefined, { enabled: Boolean(me.data), refetchInterval: 60_000 });
  const logout = trpc.auth.logout.useMutation({
    onSettled: () => {
      utils.auth.me.setData(undefined, null);
      utils.invalidate();
      navigate("/admin/login", { replace: true });
    },
  });

  useEffect(() => {
    if (me.isSuccess && !me.data) {
      navigate(`/admin/login?next=${encodeURIComponent(window.location.pathname + window.location.search)}`, { replace: true });
    }
  }, [me.isSuccess, me.data, navigate]);

  if (me.isLoading || !me.data) {
    return (
      <div className="adm adm-login">
        <p className="adm-muted">{me.isError ? "Could not reach the server." : "Loading…"}</p>
      </div>
    );
  }
  const user = me.data;
  const newCount = counts.data?.new ?? 0;

  return (
    <div className="adm">
      <header className="adm-top">
        <div className="adm-top-left">
          <Brand />
          <nav className="adm-nav">
            <NavLink href="/admin" match={p => p === "/admin"}>Dashboard</NavLink>
            <NavLink href="/admin/enquiries" match={p => p.startsWith("/admin/enquiries")}>
              Enquiries{newCount > 0 && <span className="adm-count">{newCount}</span>}
            </NavLink>
            <NavLink href="/admin/products" match={p => p.startsWith("/admin/products")}>Products</NavLink>
            <NavLink href="/admin/media" match={p => p.startsWith("/admin/media")}>Media</NavLink>
            <NavLink href="/admin/content" match={p => p.startsWith("/admin/content")}>Content</NavLink>
            {user.role === "admin" && (
              <>
                <NavLink href="/admin/users" match={p => p.startsWith("/admin/users")}>Users</NavLink>
                <NavLink href="/admin/categories" match={p => p.startsWith("/admin/categories")}>Categories</NavLink>
                <NavLink href="/admin/activity" match={p => p.startsWith("/admin/activity")}>Activity</NavLink>
              </>
            )}
            <NavLink href="/admin/account" match={p => p.startsWith("/admin/account")}>Account</NavLink>
          </nav>
        </div>
        <div className="adm-user">
          <span>{user.name}</span>
          <button className="adm-btn adm-btn-ghost" type="button" onClick={() => logout.mutate()} disabled={logout.isPending}>
            Sign out
          </button>
        </div>
      </header>
      <UiProvider>
        <main className="adm-main">{children}</main>
      </UiProvider>
    </div>
  );
}

function AccountPage() {
  const me = trpc.auth.me.useQuery();
  return (
    <>
      <h1>Account</h1>
      <p className="adm-muted">
        Signed in as {me.data?.name} ({me.data?.email}) · {me.data?.role}
      </p>
      <ChangePassword />
      <TwoFactor />
      <Devices />
      {me.data?.role === "admin" && <Backup />}
    </>
  );
}

export default function AdminApp() {
  useNoIndex();
  return (
    <Switch>
      <Route path="/admin/login" component={LoginPage} />
      <Route path="/admin/forgot" component={ForgotPage} />
      <Route path="/admin/reset" component={ResetPage} />
      <Route>
        <Shell>
          <Switch>
            <Route path="/admin" component={Dashboard} />
            <Route path="/admin/enquiries" component={EnquiryList} />
            <Route path="/admin/enquiries/:id">{p => <EnquiryDetail id={Number(p.id)} />}</Route>
            <Route path="/admin/products/new">{() => <ProductEdit id="new" />}</Route>
            <Route path="/admin/products">{() => <ProductList />}</Route>
            <Route path="/admin/products/:id">{p => <ProductEdit id={p.id} />}</Route>
            <Route path="/admin/media" component={Media} />
            <Route path="/admin/content" component={ContentIndex} />
            <Route path="/admin/content/settings" component={ContentSettings} />
            <Route path="/admin/content/home" component={ContentHome} />
            <Route path="/admin/content/gallery" component={ContentGallery} />
            <Route path="/admin/content/jobs" component={ContentJobs} />
            <Route path="/admin/content/reviews" component={ContentReviews} />
            <Route path="/admin/categories" component={Categories} />
            <Route path="/admin/activity" component={Activity} />
            <Route path="/admin/users" component={UsersPage} />
            <Route path="/admin/account" component={AccountPage} />
            <Route>
              <h1>Page not found</h1>
              <p className="adm-muted"><Link href="/admin/enquiries">Go to enquiries</Link></p>
            </Route>
          </Switch>
        </Shell>
      </Route>
    </Switch>
  );
}
