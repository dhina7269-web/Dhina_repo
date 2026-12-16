import { useRef, useState, type FormEvent } from "react";
import { trpc } from "@/lib/trpc";
import { useUi } from "./ui";

type Role = "admin" | "staff";
type Login = { id: number; name: string; email: string; role: Role; active: boolean; lastSignedIn: Date | null; totpEnabled: boolean; smsTwoFactor: boolean };

const fmt = (d?: Date | string | null) =>
  d ? new Date(d).toLocaleString("en-IN", { day: "numeric", month: "short", hour: "numeric", minute: "2-digit" }) : "Never";

const ROLE_HELP: Record<Role, string> = {
  staff: "Staff — enquiries and products",
  admin: "Admin — also logins, categories, publishing and deleting",
};

function TempPasswordNotice({ email, password, onDone }: { email: string; password: string; onDone: () => void }) {
  const [copied, setCopied] = useState(false);
  return (
    <div className="adm-banner" role="status">
      <p style={{ margin: "0 0 8px" }}>
        Temporary password for <b>{email}</b>. It is shown only once — pass it on securely and ask them to change it
        under Account after signing in.
      </p>
      <code style={{ fontSize: 15, userSelect: "all" }}>{password}</code>{" "}
      <button
        type="button"
        className="adm-btn adm-btn-ghost adm-btn-sm"
        onClick={() => void navigator.clipboard?.writeText(password).then(() => setCopied(true))}
      >
        {copied ? "Copied" : "Copy"}
      </button>{" "}
      <button type="button" className="adm-btn adm-btn-sm" onClick={onDone}>Done</button>
    </div>
  );
}

export function UsersPage() {
  const utils = trpc.useUtils();
  const { toast, confirm } = useUi();
  const me = trpc.auth.me.useQuery();
  const list = trpc.users.list.useQuery();
  const [temp, setTemp] = useState<{ email: string; password: string } | null>(null);
  const formRef = useRef<HTMLFormElement>(null);

  const refresh = () => utils.users.list.invalidate();
  const onError = (e: { message: string }) => toast(e.message, "error");

  const create = trpc.users.create.useMutation({
    onSuccess: d => {
      if (d.temporaryPassword) setTemp({ email: d.user.email, password: d.temporaryPassword });
      else toast(`Login created for ${d.user.email}.`);
      formRef.current?.reset();
      void refresh();
    },
    onError,
  });
  const update = trpc.users.update.useMutation({ onSuccess: () => void refresh(), onError });
  const resetPw = trpc.users.resetPassword.useMutation({ onError });
  const offTwoFactor = trpc.users.disableTwoFactor.useMutation({ onSuccess: () => void refresh(), onError });

  function submitCreate(e: FormEvent<HTMLFormElement>) {
    e.preventDefault();
    const f = new FormData(e.currentTarget);
    const password = String(f.get("password") || "");
    create.mutate({
      name: String(f.get("name") || ""),
      email: String(f.get("email") || ""),
      role: String(f.get("role") || "staff") as Role,
      password: password || undefined,
    });
  }

  async function changeRole(u: Login, role: Role) {
    const ok = await confirm({
      title: `Make ${u.name} ${role === "admin" ? "an admin" : "staff"}?`,
      body: ROLE_HELP[role] + ".",
      confirmLabel: "Change role",
    });
    if (ok) update.mutate({ id: u.id, role }, { onSuccess: () => toast(`${u.name} is now ${role}.`) });
  }

  async function toggleActive(u: Login) {
    if (u.active) {
      const ok = await confirm({
        title: `Deactivate ${u.name}?`,
        body: "They are signed out everywhere at once and cannot sign in until reactivated. Their history is kept.",
        confirmLabel: "Deactivate",
        danger: true,
      });
      if (!ok) return;
    }
    update.mutate({ id: u.id, active: !u.active }, { onSuccess: () => toast(u.active ? `${u.name} deactivated.` : `${u.name} can sign in again.`) });
  }

  async function resetPassword(u: Login) {
    const ok = await confirm({
      title: `Reset ${u.name}'s password?`,
      body: "A new temporary password is generated and they are signed out everywhere. They can also reset it themselves from the sign-in page.",
      confirmLabel: "Reset password",
    });
    if (!ok) return;
    resetPw.mutate({ id: u.id }, { onSuccess: d => d.temporaryPassword && setTemp({ email: u.email, password: d.temporaryPassword }) });
  }

  async function disableTwoFactor(u: Login) {
    const ok = await confirm({
      title: `Turn off two-factor for ${u.name}?`,
      body: "Use this when they have lost their phone. They are signed out everywhere, then sign in with just their password and can set up two-factor again under Account.",
      confirmLabel: "Turn off two-factor",
      danger: true,
    });
    if (ok) offTwoFactor.mutate({ id: u.id }, { onSuccess: () => toast(`Two-factor is off for ${u.name}.`) });
  }

  if (me.data && me.data.role !== "admin") {
    return (
      <section className="adm-card">
        <h1>Staff logins</h1>
        <p className="adm-muted">Only admins can manage logins.</p>
      </section>
    );
  }

  const rows = (list.data ?? []) as Login[];

  return (
    <>
      <div className="adm-head">
        <div>
          <h1>Staff logins</h1>
          <p className="adm-muted">Who can sign in to this admin panel.</p>
        </div>
      </div>

      {temp && <TempPasswordNotice email={temp.email} password={temp.password} onDone={() => setTemp(null)} />}

      <section className="adm-card" style={{ marginBottom: 20 }}>
        <h2>Add a login</h2>
        <p className="adm-card-sub">Leave the password empty to generate a temporary one.</p>
        <form ref={formRef} className="adm-form-grid adm-users-form" onSubmit={submitCreate}>
          <label className="adm-field">
            <span>Full name</span>
            <input className="adm-input" name="name" required maxLength={120} />
          </label>
          <label className="adm-field">
            <span>Email</span>
            <input className="adm-input" name="email" type="email" required maxLength={320} autoComplete="off" />
          </label>
          <label className="adm-field">
            <span>Role</span>
            <select className="adm-input" name="role" defaultValue="staff">
              <option value="staff">{ROLE_HELP.staff}</option>
              <option value="admin">{ROLE_HELP.admin}</option>
            </select>
          </label>
          <label className="adm-field">
            <span>Password (optional)</span>
            <input className="adm-input" name="password" type="password" autoComplete="new-password" placeholder="Generate one" />
          </label>
          <div className="adm-field">
            <span>&nbsp;</span>
            <button className="adm-btn" type="submit" disabled={create.isPending}>
              {create.isPending ? "Creating…" : "Create login"}
            </button>
          </div>
        </form>
      </section>

      <section className="adm-card">
        <h2>Logins</h2>
        {list.isLoading && <p className="adm-muted">Loading…</p>}
        {list.isError && <p className="adm-error">Could not load logins.</p>}
        {rows.length > 0 && (
          <div className="adm-users-table-wrap">
            <table className="adm-users-table">
              <thead>
                <tr>
                  <th>Name</th>
                  <th>Email</th>
                  <th>Role</th>
                  <th>Status</th>
                  <th>Two-factor</th>
                  <th>Last sign-in</th>
                  <th></th>
                </tr>
              </thead>
              <tbody>
                {rows.map(u => {
                  const self = me.data?.id === u.id;
                  return (
                    <tr key={u.id} style={u.active ? undefined : { opacity: 0.6 }}>
                      <td>
                        <b>{u.name}</b>
                        {self && <span className="adm-badge k-contact">you</span>}
                      </td>
                      <td>{u.email}</td>
                      <td>
                        <select
                          className="adm-input adm-input-sm"
                          value={u.role}
                          disabled={self || update.isPending}
                          title={self ? "You cannot change your own role" : undefined}
                          onChange={e => void changeRole(u, e.target.value as Role)}
                          aria-label={`Role for ${u.name}`}
                        >
                          <option value="staff">Staff</option>
                          <option value="admin">Admin</option>
                        </select>
                      </td>
                      <td>
                        <span className={`adm-status ${u.active ? "s-contacted" : "s-spam"}`}>{u.active ? "Active" : "Deactivated"}</span>
                      </td>
                      <td className="adm-muted">{[u.totpEnabled && "App", u.smsTwoFactor && "Text"].filter(Boolean).join(" + ") || "Off"}</td>
                      <td className="adm-muted">{fmt(u.lastSignedIn)}</td>
                      <td style={{ whiteSpace: "nowrap", textAlign: "right" }}>
                        {!self && (
                          <button
                            type="button"
                            className={`adm-btn adm-btn-sm ${u.active ? "adm-btn-ghost" : ""}`}
                            disabled={update.isPending}
                            onClick={() => void toggleActive(u)}
                          >
                            {u.active ? "Deactivate" : "Reactivate"}
                          </button>
                        )}{" "}
                        <button
                          type="button"
                          className="adm-btn adm-btn-ghost adm-btn-sm"
                          disabled={resetPw.isPending}
                          onClick={() => void resetPassword(u)}
                        >
                          Reset password
                        </button>
                        {!self && (u.totpEnabled || u.smsTwoFactor) && (
                          <>
                            {" "}
                            <button
                              type="button"
                              className="adm-btn adm-btn-ghost adm-btn-sm"
                              disabled={offTwoFactor.isPending}
                              onClick={() => void disableTwoFactor(u)}
                            >
                              Turn off two-factor
                            </button>
                          </>
                        )}
                      </td>
                    </tr>
                  );
                })}
              </tbody>
            </table>
          </div>
        )}
      </section>
    </>
  );
}
