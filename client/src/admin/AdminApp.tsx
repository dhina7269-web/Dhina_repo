import React, { useEffect, useState, type FormEvent, type InputHTMLAttributes, type ReactNode } from "react";
import { Link, Route, Switch, useLocation, useSearch } from "wouter";
import { trpc, type RouterOutputs } from "@/lib/trpc";
import { Analytics } from "./Analytics";
import { Backups } from "./Backups";
import {
  ArrowLeft, ArrowRight, Briefcase, Contact, ExternalLink, Eye, EyeOff, KeyRound, Lock, Mail, ShieldCheck, FileText, FolderTree, History, Images, Inbox, LayoutDashboard,
  ChevronRight, LayoutTemplate, LogOut, Menu, Package, Trophy, UserCog, X, type LucideIcon, ChartLine, DatabaseBackup, Truck
} from "lucide-react";
import { ChangePassword } from "./Account";
import { Devices, TextCodes, TwoFactor } from "./Security";
import Activity from "./Activity";
import Categories from "./Categories";
import Dashboard from "./Dashboard";
import { EnquiryDetail, EnquiryList } from "./Enquiries";
import { ProductEdit, ProductList } from "./Products";
import { FixList } from "./FixList";
import { UsersPage } from "./Users";
import { CustomerOptionsPage } from "./CustomerOptions";
import { ContentIndex, ContentJobs, ContentReviews, ContentSettings } from "./Content";
import { ContentGallery, ContentHome } from "./ContentHome";
import { Media } from "./Media";
import { QuoteEdit, QuoteList, QuotePrint } from "./Quotes";
import { QuoteDetailsPage } from "./QuoteDetails";
import { OrderDetail, OrderList } from "./Orders";
import { SavedReplies } from "./SavedReplies";
import { CustomerDetail, CustomerList } from "./Customers";
import { UiProvider, initials, useUi } from "./ui";
import "./admin.css";
import "./panel.css";

function Brand() {
  return (
    <div className="adm-brand">
      <img src="/images/oprl-logo-v3.png" alt="" />
      <div>
        <b>OPRL</b>
        <small>Admin</small>
      </div>
    </div>
  );
}

/** The brand panel on the sign-in screens (hidden on phones). */
/** The form side of the sign-in screens: top bar, centred card, footer. */
function LoginMain({ children }: { children: ReactNode }) {
  return (
    <div className="adm-login-main">
      <div className="adm-login-bg" aria-hidden="true" />
      <header className="adm-login-topbar">
        <Brand />
        <a href="/" className="adm-login-back">
          <ArrowLeft size={15} aria-hidden="true" /> Back to website
        </a>
      </header>
      <div className="adm-login-center">{children}</div>
      <footer className="adm-login-foot">
        <span><ShieldCheck size={14} aria-hidden="true" /> Secure staff area · sign-ins are logged</span>
        <span>© {new Date().getFullYear()} OPRL Biosciences</span>
      </footer>
    </div>
  );
}

/** A text input with an icon on the left. */
function AuthInput({ icon: Icon, ...props }: { icon: LucideIcon } & InputHTMLAttributes<HTMLInputElement>) {
  return (
    <span className="adm-auth-input">
      <Icon size={17} aria-hidden="true" />
      <input className="adm-input" {...props} />
    </span>
  );
}

/** Password input with show/hide and a Caps Lock warning. */
function PasswordInput(props: InputHTMLAttributes<HTMLInputElement>) {
  const [show, setShow] = useState(false);
  const [caps, setCaps] = useState(false);
  const onKey = (e: React.KeyboardEvent<HTMLInputElement>) => setCaps(e.getModifierState("CapsLock"));
  return (
    <>
      <span className="adm-auth-input">
        <Lock size={17} aria-hidden="true" />
        <input className="adm-input" {...props} type={show ? "text" : "password"} onKeyUp={onKey} onKeyDown={onKey} onBlur={() => setCaps(false)} />
        <button type="button" className="adm-auth-eye" onClick={() => setShow(v => !v)} aria-label={show ? "Hide password" : "Show password"} aria-pressed={show}>
          {show ? <EyeOff size={17} /> : <Eye size={17} />}
        </button>
      </span>
      {caps && <span className="adm-caps" role="status">Caps Lock is on</span>}
    </>
  );
}

function SubmitLabel({ pending, busy, idle }: { pending: boolean; busy: string; idle: string }) {
  return pending ? (
    <><span className="adm-spin" aria-hidden="true" />{busy}</>
  ) : (
    <>{idle}<ArrowRight size={17} aria-hidden="true" /></>
  );
}

/** Fixed, so the scene looks the same on every visit (no layout shift). */
const PARTICLES = [
  [8, 18, 0], [22, 64, 3], [35, 30, 6], [48, 80, 1.5], [61, 12, 4.5], [74, 52, 2],
  [86, 26, 7], [93, 70, 5], [15, 88, 2.5], [55, 44, 8], [80, 90, 3.5], [3, 46, 6.5],
] as const;
const HELIX_ROWS = 16;

/** Animated OPRL scene for the sign-in panel: logo core, orbits, a DNA helix and live-looking activity. */
function LoginScene() {
  return (
    <div className="adm-scene">
      {PARTICLES.map(([x, y, d], i) => (
        <span key={i} className="adm-scene-dot" style={{ left: `${x}%`, top: `${y}%`, animationDelay: `-${d}s` }} />
      ))}

      <div className="adm-helix">
        {Array.from({ length: HELIX_ROWS }, (_, i) => (
          <span key={i} className="adm-helix-row" style={{ animationDelay: `${-i * 0.22}s` }}>
            <i style={{ animationDelay: `${-i * 0.22}s` }} />
            <i style={{ animationDelay: `${-i * 0.22 - 2}s` }} />
          </span>
        ))}
      </div>

      <div className="adm-orbit-wrap">
        <div className="adm-orbit o1"><span /></div>
        <div className="adm-orbit o2"><span /><span /></div>
        <div className="adm-orbit o3"><span /></div>
        <div className="adm-core">
          <div className="adm-core-glow" />
          <div className="adm-core-tile">
            <img src="/images/oprl-logo-v3.png" alt="" />
          </div>
          <div className="adm-core-name">OPRL</div>
        </div>

        <div className="adm-chip-float c1">
          <span className="ic"><Inbox size={15} /></span>
          <span><b>New enquiry</b><small>ELISA kit · 2 min ago</small></span>
        </div>
        <div className="adm-chip-float c2">
          <span className="ic"><FileText size={15} /></span>
          <span><b>Quote Q-2026-0042</b><small>Sent by email</small></span>
        </div>
        <div className="adm-chip-float c3">
          <span className="ic ok"><Trophy size={15} /></span>
          <span><b>Order won</b><small>Teaching kits · 24 units</small></span>
        </div>
      </div>
    </div>
  );
}

function LoginAside() {
  return (
    <div className="adm-login-aside" aria-hidden="true">
      <LoginScene />
      <div className="adm-login-aside-inner">
        <span className="adm-login-kicker">OPRL Biosciences</span>
        <p className="adm-login-quote">Enquiries, quotations and the catalogue — in one place.</p>
        <ul>
          <li>Reply to every enquiry on time</li>
          <li>Send priced quotations in minutes</li>
          <li>Keep the website catalogue up to date</li>
        </ul>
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
  // Second step: which codes this login accepts, and which one is on screen.
  const [methods, setMethods] = useState({ app: false, sms: false });
  const [method, setMethod] = useState<"app" | "sms">("app");
  const [phoneHint, setPhoneHint] = useState<string | null>(null);
  const [smsNote, setSmsNote] = useState<string | null>(null);
  const finish = (user: NonNullable<RouterOutputs["auth"]["me"]>) => {
    utils.auth.me.setData(undefined, user);
    navigate(next, { replace: true });
  };
  const login = trpc.auth.login.useMutation({
    onSuccess: res => {
      if ("twoFactor" in res && res.twoFactor) {
        setTicket(res.ticket);
        setMethods(res.methods);
        setMethod(res.methods.app ? "app" : "sms");
        setPhoneHint(res.phoneHint);
        setSmsNote(res.smsError ?? (res.smsSent ? `We texted a code to ${res.phoneHint}.` : null));
        return;
      }
      finish("user" in res ? res.user : res);
    },
  });
  const login2fa = trpc.auth.login2fa.useMutation({
    onSuccess: user => finish(user),
  });
  const sendSms = trpc.auth.loginSendSms.useMutation({
    onSuccess: r => {
      setMethod("sms");
      setSmsNote(`We texted a code to ${r.phoneHint}.`);
    },
    onError: e => setSmsNote(e.message),
  });
  function backToPassword() {
    setTicket(null);
    setSmsNote(null);
    login2fa.reset();
    sendSms.reset();
  }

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
      <LoginAside />
      <LoginMain>
      <form className="adm-login-card" onSubmit={submit} noValidate>
        <span className="adm-login-eyebrow">{ticket ? "Step 2 of 2" : "Staff sign-in"}</span>
        <h1>{ticket ? "Check your phone" : "Welcome back"}</h1>
        <p className="adm-muted">
          {!ticket
            ? "Sign in to manage enquiries, quotations and the catalogue."
            : method === "sms"
              ? `Enter the 6-digit code we texted to ${phoneHint ?? "your phone"}.`
              : "Enter the 6-digit code from your authenticator app."}
        </p>
        {error && <p className="adm-error" role="alert">{error.message}</p>}
        {ticket ? (
          <>
            <label className="adm-field">
              <span>{method === "sms" ? "Code from the text" : "Authentication code"}</span>
              <AuthInput icon={KeyRound} name="code" inputMode="numeric" autoComplete="one-time-code" maxLength={8} required autoFocus />
            </label>
            <button className="adm-btn adm-btn-block" type="submit" disabled={pending}>
              <SubmitLabel pending={pending} busy="Checking…" idle="Verify" />
            </button>
            {method === "sms" && smsNote && <p className="adm-muted adm-small" role="status" style={{ textAlign: "center", marginTop: 12, marginBottom: 0 }}>{smsNote}</p>}
            <p className="adm-muted adm-login-alt">
              {methods.sms && (
                <button type="button" className="adm-linklike" disabled={sendSms.isPending} onClick={() => sendSms.mutate({ ticket })}>
                  {sendSms.isPending ? "Sending…" : method === "sms" ? "Text me a new code" : "Text me a code instead"}
                </button>
              )}
              {methods.app && method === "sms" && (
                <button type="button" className="adm-linklike" onClick={() => setMethod("app")}>
                  Use authenticator app
                </button>
              )}
              <button type="button" className="adm-linklike" onClick={backToPassword}>
                Back to password
              </button>
            </p>
          </>
        ) : (
          <>
            <label className="adm-field">
              <span>Email</span>
              <AuthInput icon={Mail} placeholder="you@company.com" name="email" type="email" autoComplete="username" required autoFocus />
            </label>
            <label className="adm-field">
              <span className="adm-field-row">
                <span>Password</span>
                <Link href="/admin/forgot" className="adm-field-link">Forgot password?</Link>
              </span>
              <PasswordInput name="password" autoComplete="current-password" placeholder="Your password" required />
            </label>
            <button className="adm-btn adm-btn-block" type="submit" disabled={pending}>
              <SubmitLabel pending={pending} busy="Signing in…" idle="Sign in" />
            </button>
            <p className="adm-login-help">No login yet? Ask an admin to create one for you.</p>
          </>
        )}
      </form>
      </LoginMain>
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
      <LoginAside />
      <LoginMain>
      <form className="adm-login-card" onSubmit={submit} noValidate>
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
              <AuthInput icon={Mail} placeholder="you@company.com" name="email" type="email" autoComplete="username" required autoFocus />
            </label>
            <button className="adm-btn adm-btn-block" type="submit" disabled={forgot.isPending}>
              <SubmitLabel pending={forgot.isPending} busy="Sending…" idle="Send reset link" />
            </button>
            <p className="adm-muted" style={{ textAlign: "center", marginTop: 14, marginBottom: 0 }}>
              <Link href="/admin/login">Back to sign in</Link>
            </p>
          </>
        )}
      </form>
      </LoginMain>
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
      <LoginAside />
      <LoginMain>
      <form className="adm-login-card" onSubmit={submit} noValidate>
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
              <PasswordInput name="password" autoComplete="new-password" required autoFocus />
            </label>
            <label className="adm-field">
              <span>Repeat password</span>
              <PasswordInput name="confirm" autoComplete="new-password" required />
            </label>
            <button className="adm-btn adm-btn-block" type="submit" disabled={reset.isPending}>
              <SubmitLabel pending={reset.isPending} busy="Saving…" idle="Set new password" />
            </button>
          </>
        )}
      </form>
      </LoginMain>
    </div>
  );
}

function NavLink({ href, icon: Icon, children, match, count }: {
  href: string; icon: LucideIcon; children: ReactNode; match: (p: string) => boolean; count?: number;
}) {
  const [path] = useLocation();
  const on = match(path);
  return (
    <Link href={href} className={on ? "adm-nav-link on" : "adm-nav-link"} aria-current={on ? "page" : undefined}>
      <Icon size={18} strokeWidth={1.9} aria-hidden="true" />
      <span className="adm-nav-text">{children}</span>
      {count ? <span className="adm-count">{count > 99 ? "99+" : count}</span> : null}
    </Link>
  );
}

/** Which part of the panel a page belongs to: names the top bar and picks its colour. */
const PAGES: { base: string; area: string; group?: string; title: string; icon: LucideIcon }[] = [
  { base: "/admin/enquiries", area: "sales", group: "Sales", title: "Enquiries", icon: Inbox },
  { base: "/admin/applications", area: "team", group: "Hiring", title: "Job applications", icon: Briefcase },
  { base: "/admin/quotes", area: "sales", group: "Sales", title: "Quotes", icon: FileText },
  { base: "/admin/orders", area: "sales", group: "Sales", title: "Orders", icon: Truck },
  { base: "/admin/customers", area: "sales", group: "Sales", title: "Customers", icon: Contact },
  { base: "/admin/products", area: "catalogue", group: "Catalogue", title: "Products", icon: Package },
  { base: "/admin/categories", area: "catalogue", group: "Catalogue", title: "Categories", icon: FolderTree },
  { base: "/admin/media", area: "catalogue", group: "Catalogue", title: "Media", icon: Images },
  { base: "/admin/analytics", area: "website", group: "Website", title: "Analytics", icon: ChartLine },
  { base: "/admin/content", area: "website", group: "Website", title: "Site content", icon: LayoutTemplate },
  { base: "/admin/users", area: "team", group: "Team", title: "Logins", icon: UserCog },
  { base: "/admin/activity", area: "team", group: "Team", title: "Activity", icon: History },
  { base: "/admin/backups", area: "team", group: "Team", title: "Backups", icon: DatabaseBackup },
  { base: "/admin/account", area: "team", title: "Account", icon: KeyRound },
];
const HOME_PAGE = { base: "/admin", area: "home", group: undefined, title: "Dashboard", icon: LayoutDashboard };

/** Signed-in layout: sidebar navigation grouped by task; redirects to sign-in when needed. */
function Shell({ children }: { children: ReactNode }) {
  const [path, navigate] = useLocation();
  const utils = trpc.useUtils();
  const [menuOpen, setMenuOpen] = useState(false);
  const me = trpc.auth.me.useQuery(undefined, { retry: false });
  const counts = trpc.enquiries.badges.useQuery(undefined, { enabled: Boolean(me.data), refetchInterval: 60_000 });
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

  // The phone menu closes when a page is picked, and on Escape.
  useEffect(() => setMenuOpen(false), [path]);
  useEffect(() => {
    if (!menuOpen) return;
    const onKey = (e: KeyboardEvent) => e.key === "Escape" && setMenuOpen(false);
    window.addEventListener("keydown", onKey);
    return () => window.removeEventListener("keydown", onKey);
  }, [menuOpen]);

  if (me.isLoading || !me.data) {
    return (
      <div className="adm adm-login">
        <p className="adm-muted">{me.isError ? "Could not reach the server." : "Loading…"}</p>
      </div>
    );
  }
  const user = me.data;
  const newCount = counts.data?.enquiries ?? 0;
  const newJobs = counts.data?.jobs ?? 0;
  const under = (base: string) => (p: string) => p.startsWith(base);
  const here = PAGES.find(p => path.startsWith(p.base)) ?? HOME_PAGE;
  const account = (
    <div className="adm-me">
      <Link href="/admin/account" className="adm-me-link" title="Your account">
        <span className="adm-avatar" aria-hidden="true">{initials(user.name)}</span>
        <span className="adm-me-text">
          <b>{user.name}</b>
          <small>{user.role === "admin" ? "Admin" : "Staff"} · Account</small>
        </span>
      </Link>
      <button type="button" className="adm-me-out" onClick={() => logout.mutate()} disabled={logout.isPending} title="Sign out" aria-label="Sign out">
        <LogOut size={17} />
      </button>
    </div>
  );

  return (
    <div className={`adm adm-shell${menuOpen ? " menu-open" : ""}`} data-area={here.area}>
      <header className="adm-mobilebar">
        <button type="button" className="adm-menu-btn" onClick={() => setMenuOpen(true)} aria-label="Open menu">
          <Menu size={20} />
        </button>
        <Brand />
        {newCount > 0 && <Link href="/admin/enquiries" className="adm-count adm-count-lg">{newCount} new</Link>}
      </header>
      <div className="adm-scrim" onClick={() => setMenuOpen(false)} aria-hidden="true" />

      <aside className="adm-sidebar" aria-label="Admin sections">
        <div className="adm-sidebar-top">
          <Brand />
          <button type="button" className="adm-menu-btn adm-menu-close" onClick={() => setMenuOpen(false)} aria-label="Close menu">
            <X size={20} />
          </button>
        </div>
        <nav className="adm-nav">
          <NavLink href="/admin" icon={LayoutDashboard} match={p => p === "/admin" || p === "/admin/"}>Dashboard</NavLink>

          <div className="adm-nav-group">Sales</div>
          <NavLink href="/admin/enquiries" icon={Inbox} match={under("/admin/enquiries")} count={newCount}>Enquiries</NavLink>
          <NavLink href="/admin/quotes" icon={FileText} match={under("/admin/quotes")}>Quotes</NavLink>
          <NavLink href="/admin/orders" icon={Truck} match={under("/admin/orders")}>Orders</NavLink>
          <NavLink href="/admin/customers" icon={Contact} match={under("/admin/customers")}>Customers</NavLink>

          <div className="adm-nav-group">Hiring</div>
          <NavLink href="/admin/applications" icon={Briefcase} match={under("/admin/applications")} count={newJobs}>Job applications</NavLink>

          <div className="adm-nav-group">Catalogue</div>
          <NavLink href="/admin/products" icon={Package} match={under("/admin/products")}>Products</NavLink>
          {user.role === "admin" && (
            <NavLink href="/admin/categories" icon={FolderTree} match={under("/admin/categories")}>Categories</NavLink>
          )}
          <NavLink href="/admin/media" icon={Images} match={under("/admin/media")}>Media</NavLink>

          <div className="adm-nav-group">Website</div>
          <NavLink href="/admin/analytics" icon={ChartLine} match={under("/admin/analytics")}>Analytics</NavLink>
          <NavLink href="/admin/content" icon={LayoutTemplate} match={under("/admin/content")}>Site content</NavLink>

          {user.role === "admin" && (
            <>
              <div className="adm-nav-group">Team</div>
              <NavLink href="/admin/users" icon={UserCog} match={under("/admin/users")}>Logins</NavLink>
              <NavLink href="/admin/activity" icon={History} match={under("/admin/activity")}>Activity</NavLink>
              <NavLink href="/admin/backups" icon={DatabaseBackup} match={under("/admin/backups")}>Backups</NavLink>
            </>
          )}
        </nav>

        <div className="adm-sidebar-foot">
          <a href="/" target="_blank" rel="noreferrer" className="adm-nav-link adm-nav-site">
            <ExternalLink size={18} strokeWidth={1.9} aria-hidden="true" />
            <span className="adm-nav-text">View website</span>
          </a>
          {account}
        </div>
      </aside>

      <div className="adm-body">
        <header className="adm-topbar">
          <div className="adm-crumb">
            <span className="adm-crumb-icon" aria-hidden="true"><here.icon size={17} strokeWidth={2} /></span>
            {here.group && <><span>{here.group}</span><ChevronRight size={14} aria-hidden="true" /></>}
            <b>{here.title}</b>
          </div>
          <a href="/" target="_blank" rel="noreferrer" className="adm-topbar-site">
            <ExternalLink size={15} aria-hidden="true" /> View website
          </a>
          {account}
        </header>
        <UiProvider>
          <main className="adm-main">{children}</main>
        </UiProvider>
      </div>
    </div>
  );
}

/** Route params may arrive encoded or not, depending on the router version. */
const safeDecode = (s: string) => {
  try {
    return decodeURIComponent(s);
  } catch {
    return s;
  }
};

/** The daily follow-up digest: on/off, and a copy now to see it. */
function Notifications() {
  const me = trpc.auth.me.useQuery();
  const utils = trpc.useUtils();
  const { toast } = useUi();
  const setDigest = trpc.auth.setDigest.useMutation({
    onSuccess: (_d, v) => {
      void utils.auth.me.invalidate();
      toast(v.on ? "You'll get the daily follow-up email." : "Daily follow-up email turned off.");
    },
    onError: e => toast(e.message, "error"),
  });
  const sendNow = trpc.auth.sendDigestNow.useMutation({
    onSuccess: d => toast(d.sent ? "Sent — check your inbox." : "Nothing is due for you today, so no email was sent.", d.sent ? "ok" : "info"),
    onError: e => toast(e.message, "error"),
  });
  const on = me.data?.digestEmails ?? true;
  return (
    <section className="adm-card">
      <h2>Email notifications</h2>
      <p className="adm-card-sub">
        Each morning, a list of enquiries whose follow-up date is today or past, for enquiries assigned to you
        {me.data?.role === "admin" ? " and any that nobody is assigned to" : ""}. No email on days with nothing due.
      </p>
      <label className="adm-check">
        <input type="checkbox" checked={on} disabled={setDigest.isPending} onChange={e => setDigest.mutate({ on: e.target.checked })} />
        Send me the daily follow-up email
      </label>
      <p style={{ marginTop: 12 }}>
        <button className="adm-btn adm-btn-ghost adm-btn-sm" type="button" disabled={sendNow.isPending} onClick={() => sendNow.mutate()}>
          {sendNow.isPending ? "Sending…" : "Email me today's list now"}
        </button>
      </p>
    </section>
  );
}

function AccountPage() {
  const me = trpc.auth.me.useQuery();
  return (
    <>
      <div className="adm-head">
        <div>
          <h1>Account</h1>
          <p className="adm-muted">
            Signed in as {me.data?.name} ({me.data?.email}) · {me.data?.role}
          </p>
        </div>
      </div>
      <div className="adm-account">
      <ChangePassword />
      <Notifications />
      <TwoFactor />
      <TextCodes />
      <Devices />
      </div>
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
            <Route path="/admin/enquiries">{() => <EnquiryList key="sales" area="sales" />}</Route>
            <Route path="/admin/enquiries/replies" component={SavedReplies} />
            <Route path="/admin/enquiries/:id">{p => <EnquiryDetail id={Number(p.id)} area="sales" />}</Route>
            <Route path="/admin/applications">{() => <EnquiryList key="jobs" area="jobs" />}</Route>
            <Route path="/admin/applications/:id">{p => <EnquiryDetail id={Number(p.id)} area="jobs" />}</Route>
            <Route path="/admin/products/fix" component={FixList} />
            <Route path="/admin/products/new">{() => <ProductEdit id="new" />}</Route>
            <Route path="/admin/products">{() => <ProductList />}</Route>
            <Route path="/admin/products/:id">{p => <ProductEdit id={p.id} />}</Route>
            <Route path="/admin/orders" component={OrderList} />
            <Route path="/admin/orders/:id">{p => <OrderDetail key={p.id} id={Number(p.id)} />}</Route>
            <Route path="/admin/quotes" component={QuoteList} />
            <Route path="/admin/quotes/details" component={QuoteDetailsPage} />
            <Route path="/admin/quotes/new">{() => <QuoteEdit id="new" />}</Route>
            <Route path="/admin/quotes/:id/print">{p => <QuotePrint id={Number(p.id)} />}</Route>
            <Route path="/admin/quotes/:id">{p => <QuoteEdit id={p.id} />}</Route>
            <Route path="/admin/customers" component={CustomerList} />
            <Route path="/admin/customers/:key">{p => <CustomerDetail customerKey={safeDecode(p.key)} />}</Route>
            <Route path="/admin/media" component={Media} />
            <Route path="/admin/analytics" component={Analytics} />
            <Route path="/admin/content" component={ContentIndex} />
            <Route path="/admin/content/settings" component={ContentSettings} />
            <Route path="/admin/content/customer-options" component={CustomerOptionsPage} />
            <Route path="/admin/content/home" component={ContentHome} />
            <Route path="/admin/content/gallery" component={ContentGallery} />
            <Route path="/admin/content/jobs" component={ContentJobs} />
            <Route path="/admin/content/reviews" component={ContentReviews} />
            <Route path="/admin/categories" component={Categories} />
            <Route path="/admin/activity" component={Activity} />
            <Route path="/admin/backups" component={Backups} />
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
