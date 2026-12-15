import { useEffect, type FormEvent, type ReactNode } from "react";
import { Link, Redirect, Route, Switch, useLocation, useSearch } from "wouter";
import { trpc } from "@/lib/trpc";
import { ChangePassword } from "./Account";
import { EnquiryDetail, EnquiryList } from "./Enquiries";
import { ProductEdit, ProductList } from "./Products";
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
            <NavLink href="/admin/enquiries" match={p => p === "/admin" || p.startsWith("/admin/enquiries")}>
              Enquiries{newCount > 0 && <span className="adm-count">{newCount}</span>}
            </NavLink>
            <NavLink href="/admin/products" match={p => p.startsWith("/admin/products")}>Products</NavLink>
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
      <main className="adm-main">{children}</main>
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
    </>
  );
}

export default function AdminApp() {
  useNoIndex();
  return (
    <Switch>
      <Route path="/admin/login" component={LoginPage} />
      <Route>
        <Shell>
          <Switch>
            <Route path="/admin">
              <Redirect to="/admin/enquiries" replace />
            </Route>
            <Route path="/admin/enquiries" component={EnquiryList} />
            <Route path="/admin/enquiries/:id">{p => <EnquiryDetail id={Number(p.id)} />}</Route>
            <Route path="/admin/products/new">{() => <ProductEdit id="new" />}</Route>
            <Route path="/admin/products">{() => <ProductList />}</Route>
            <Route path="/admin/products/:id">{p => <ProductEdit id={p.id} />}</Route>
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
