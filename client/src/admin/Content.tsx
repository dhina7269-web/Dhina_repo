import { useEffect, useMemo, useRef, useState, type FormEvent, type ReactNode } from "react";
import { Link } from "wouter";
import { trpc } from "@/lib/trpc";
import { BriefcaseBusiness, House, Images, Settings, Star } from "lucide-react";
import { useUi } from "./ui";

/** Shared building blocks for the Content screens. */

export function PageHead({ title, children }: { title: string; children?: ReactNode }) {
  return (
    <div className="adm-head">
      <div>
        <h1>{title}</h1>
        <p className="adm-muted">Changes go live after Publish changes.</p>
      </div>
      {children}
    </div>
  );
}

export function Field({ label, children, hint }: { label: string; children: ReactNode; hint?: string }) {
  return (
    <label className="adm-field">
      <span>{label}</span>
      {children}
      {hint && <small className="adm-hint">{hint}</small>}
    </label>
  );
}

/** Upload one image for site content; calls back with the stored file name. */
export function ImagePicker({ value, onChange, disabled }: { value: string; onChange: (name: string) => void; disabled?: boolean }) {
  const { toast } = useUi();
  const [busy, setBusy] = useState(false);
  const ref = useRef<HTMLInputElement>(null);

  async function upload(file: File) {
    setBusy(true);
    const fd = new FormData();
    fd.append("image", file);
    try {
      const r = await fetch("/api/admin/content/image", { method: "POST", body: fd, credentials: "include" });
      const res = await r.json().catch(() => ({}));
      if (r.ok && res.ok) onChange(res.name);
      else toast(`${file.name}: ${res.message || "could not be uploaded."}`, "error");
    } catch {
      toast(`${file.name}: could not be uploaded. Try again.`, "error");
    } finally {
      setBusy(false);
      if (ref.current) ref.current.value = "";
    }
  }

  return (
    <div className="adm-imgpick">
      {value ? (
        <img className="adm-imgpick-thumb" src={`/images/${value}`} alt="" />
      ) : (
        <span className="adm-imgpick-empty">No image</span>
      )}
      <div>
        <input
          ref={ref}
          type="file"
          accept=".jpg,.jpeg,.png,.webp,.gif,.bmp,.tif,.tiff"
          hidden
          onChange={e => {
            const f = e.target.files?.[0];
            if (f) void upload(f);
          }}
        />
        <button type="button" className="adm-btn adm-btn-ghost adm-btn-sm" disabled={disabled || busy} onClick={() => ref.current?.click()}>
          {busy ? "Uploading…" : value ? "Replace image" : "Upload image"}
        </button>{" "}
        {value && (
          <button type="button" className="adm-btn adm-btn-ghost adm-btn-sm" disabled={disabled} onClick={() => onChange("")}>
            Remove
          </button>
        )}
      </div>
    </div>
  );
}

/** Up/down reorder state shared by the ordered lists. */
export function useOrder(ids: number[]) {
  const [order, setOrder] = useState<number[]>([]);
  useEffect(() => setOrder(ids), [ids.join(",")]); // eslint-disable-line react-hooks/exhaustive-deps
  const changed = order.join(",") !== ids.join(",");
  const move = (i: number, dir: -1 | 1) => {
    const j = i + dir;
    if (j < 0 || j >= order.length) return;
    const next = [...order];
    [next[i], next[j]] = [next[j], next[i]];
    setOrder(next);
  };
  return { order, setOrder, changed, move };
}

export function OrderButtons({ i, n, onMove, disabled }: { i: number; n: number; onMove: (dir: -1 | 1) => void; disabled?: boolean }) {
  return (
    <span className="adm-order-btns">
      <button type="button" onClick={() => onMove(-1)} disabled={disabled || i === 0} aria-label="Move up">↑</button>
      <button type="button" onClick={() => onMove(1)} disabled={disabled || i === n - 1} aria-label="Move down">↓</button>
    </span>
  );
}

// ---------------------------------------------------------------- settings

const SECTIONS = [
  { href: "/admin/content/settings", icon: Settings, title: "Site settings", text: "Phone, email, address, WhatsApp and the enquiry-alert recipient." },
  { href: "/admin/content/home", icon: House, title: "Home page", text: "Hero banner slides, featured products and section images." },
  { href: "/admin/content/gallery", icon: Images, title: "Photo gallery", text: "The Photos page: which product pictures appear and in what order." },
  { href: "/admin/content/jobs", icon: BriefcaseBusiness, title: "Job openings", text: "Vacancies shown on the Careers page." },
  { href: "/admin/content/reviews", icon: Star, title: "Customer reviews", text: "Reviews from the site; hide or reorder them here." },
];

export function ContentIndex() {
  return (
    <>
      <PageHead title="Site content" />
      <div className="adm-grid">
        {SECTIONS.map(s => (
          <Link key={s.href} href={s.href} className="adm-card adm-content-card">
            <span className="adm-crumb-icon" aria-hidden="true"><s.icon size={19} strokeWidth={2} /></span>
            <h2>{s.title}</h2>
            <p className="adm-muted">{s.text}</p>
          </Link>
        ))}
      </div>
    </>
  );
}

export function ContentSettings() {
  const utils = trpc.useUtils();
  const { toast } = useUi();
  const me = trpc.auth.me.useQuery();
  const isAdmin = me.data?.role === "admin";
  const q = trpc.content.settings.get.useQuery();
  const [form, setForm] = useState({ phone: "", phoneIntl: "", whatsapp: "", email: "", address: "", alertTo: "", announcement: "" });
  const [loaded, setLoaded] = useState(false);

  useEffect(() => {
    if (q.data && !loaded) {
      setForm({
        phone: q.data.phone || "",
        phoneIntl: q.data.phoneIntl || "",
        whatsapp: q.data.whatsapp || "",
        email: q.data.email || "",
        address: (q.data.address || []).join("\n"),
        alertTo: q.data.alertTo || "",
        announcement: q.data.announcement || "",
      });
      setLoaded(true);
    }
  }, [q.data, loaded]);

  const save = trpc.content.settings.update.useMutation({
    onSuccess: () => {
      void utils.content.settings.get.invalidate();
      toast("Settings saved. They go live after Publish changes.");
    },
    onError: e => toast(e.message, "error"),
  });

  function onSave(e: FormEvent) {
    e.preventDefault();
    save.mutate({
      phone: form.phone.trim(),
      phoneIntl: form.phoneIntl.trim(),
      whatsapp: form.whatsapp.trim(),
      email: form.email.trim(),
      address: form.address.split("\n").map(s => s.trim()).filter(Boolean),
      alertTo: form.alertTo.trim(),
      announcement: form.announcement.trim(),
    });
  }

  if (q.isLoading) return <p className="adm-muted">Loading…</p>;

  return (
    <>
      <Link href="/admin/content" className="adm-back">← Site content</Link>
      <PageHead title="Site settings">
        {!isAdmin && <span className="adm-muted adm-small">Only admins can change these.</span>}
      </PageHead>
      <form onSubmit={onSave} className="adm-card">
        <h2>Contact details</h2>
        <p className="adm-muted adm-card-sub">Shown in the site footer and on the Contact page.</p>
        <div className="adm-form-grid">
          <Field label="Phone (as displayed)" hint="e.g. 08047643705">
            <input className="adm-input" value={form.phone} onChange={e => setForm({ ...form, phone: e.target.value })} maxLength={60} disabled={!isAdmin} />
          </Field>
          <Field label="Phone for calls (international format)" hint="Used in the tap-to-call link, e.g. +918047643705">
            <input className="adm-input" value={form.phoneIntl} onChange={e => setForm({ ...form, phoneIntl: e.target.value })} maxLength={60} disabled={!isAdmin} />
          </Field>
          <Field label="WhatsApp number" hint="Digits with country code, e.g. 919876543210. Empty hides WhatsApp links.">
            <input className="adm-input" value={form.whatsapp} onChange={e => setForm({ ...form, whatsapp: e.target.value })} maxLength={60} disabled={!isAdmin} />
          </Field>
          <Field label="Email">
            <input className="adm-input" type="email" value={form.email} onChange={e => setForm({ ...form, email: e.target.value })} maxLength={320} disabled={!isAdmin} />
          </Field>
        </div>
        <Field label="Address" hint="One line per row, shown in the footer and Contact page.">
          <textarea className="adm-textarea" rows={4} value={form.address} onChange={e => setForm({ ...form, address: e.target.value })} disabled={!isAdmin} />
        </Field>

        <h2 className="adm-sub">Announcement bar</h2>
        <Field label="Message across the top of every page" hint="e.g. “Diwali holidays: dispatch resumes 10 Nov.” Visitors can close it. Leave empty for no bar. Goes live after Publish changes.">
          <input className="adm-input" value={form.announcement} onChange={e => setForm({ ...form, announcement: e.target.value })} maxLength={300} disabled={!isAdmin} />
        </Field>
        {form.announcement.trim() && (
          <div className="announcement-preview" aria-hidden="true">{form.announcement.trim()}</div>
        )}

        <h2 className="adm-sub">Email alerts</h2>
        <Field label="Send enquiry alerts to" hint="Comma-separated email addresses. Overrides the server's ALERT_TO setting; empty uses the server default.">
          <input className="adm-input" type="email" value={form.alertTo} onChange={e => setForm({ ...form, alertTo: e.target.value })} maxLength={500} disabled={!isAdmin} />
        </Field>

        {isAdmin && (
          <button className="adm-btn" type="submit" disabled={save.isPending}>
            {save.isPending ? "Saving…" : "Save settings"}
          </button>
        )}
      </form>
    </>
  );
}

// ------------------------------------------------------------------- jobs

type Job = {
  id: number; title: string; location: string | null; points: string[]; active: boolean;
  position: number; createdAt: Date; updatedAt: Date;
};

export function ContentJobs() {
  const utils = trpc.useUtils();
  const { toast, confirm } = useUi();
  const list = trpc.content.jobs.list.useQuery();
  const onError = (e: { message: string }) => toast(e.message, "error");
  const create = trpc.content.jobs.create.useMutation({ onError });
  const update = trpc.content.jobs.update.useMutation({ onError });
  const remove = trpc.content.jobs.remove.useMutation({ onError });
  const reorder = trpc.content.jobs.reorder.useMutation({ onError });
  const refresh = () => void utils.content.jobs.list.invalidate();

  const [editing, setEditing] = useState<number | null>(null);
  const [form, setForm] = useState({ title: "", location: "", points: "", active: true });
  const [newForm, setNewForm] = useState({ title: "", location: "", points: "" });
  const ids = useMemo(() => list.data?.map(j => j.id) ?? [], [list.data]);
  const { order, changed, move } = useOrder(ids);
  const byId = new Map((list.data ?? []).map(j => [j.id, j]));
  const rows = order.map(id => byId.get(id)).filter((j): j is Job => Boolean(j));

  function startEdit(j: Job) {
    setEditing(j.id);
    setForm({ title: j.title, location: j.location || "", points: (j.points || []).join("\n"), active: j.active });
  }

  function payload(f: { title: string; location: string; points: string; active?: boolean }) {
    return {
      title: f.title.trim(),
      location: f.location.trim() || undefined,
      points: f.points.split("\n").map(s => s.trim()).filter(Boolean),
      ...(f.active !== undefined ? { active: f.active } : {}),
    };
  }

  function onNew(e: FormEvent) {
    e.preventDefault();
    create.mutate(payload(newForm), {
      onSuccess: () => {
        setNewForm({ title: "", location: "", points: "" });
        refresh();
        toast("Job added.");
      },
    });
  }

  function onSave(e: FormEvent) {
    e.preventDefault();
    if (editing === null) return;
    update.mutate({ id: editing, ...payload(form) }, {
      onSuccess: () => {
        setEditing(null);
        refresh();
        toast("Job saved.");
      },
    });
  }

  async function onDelete(j: Job) {
    const ok = await confirm({ title: `Delete “${j.title}”?`, body: "The opening disappears from the Careers page at the next publish.", confirmLabel: "Delete", danger: true });
    if (ok) remove.mutate({ id: j.id }, { onSuccess: refresh });
  }

  const jobForm = (f: typeof form, set: (v: typeof form) => void, onSubmit: (e: FormEvent) => void, submitLabel: string, pending: boolean) => (
    <form onSubmit={onSubmit}>
      <div className="adm-form-grid">
        <Field label="Job title">
          <input className="adm-input" value={f.title} onChange={e => set({ ...f, title: e.target.value })} required maxLength={200} />
        </Field>
        <Field label="Location (optional)">
          <input className="adm-input" value={f.location} onChange={e => set({ ...f, location: e.target.value })} maxLength={300} placeholder="e.g. Chennai & remote" />
        </Field>
      </div>
      <Field label="Points" hint="One per line — shown as the bullet list on the job card.">
        <textarea className="adm-textarea" rows={4} value={f.points} onChange={e => set({ ...f, points: e.target.value })} />
      </Field>
      <label className="adm-check">
        <input type="checkbox" checked={f.active} onChange={e => set({ ...f, active: e.target.checked })} />
        Open — untick to hide this opening without deleting it
      </label>
      <div className="adm-form-actions">
        <button className="adm-btn adm-btn-sm" type="submit" disabled={pending || !f.title.trim()}>{pending ? "Saving…" : submitLabel}</button>{" "}
        <button className="adm-btn adm-btn-ghost adm-btn-sm" type="button" onClick={() => setEditing(null)}>Cancel</button>
      </div>
    </form>
  );

  if (list.isLoading) return <p className="adm-muted">Loading…</p>;
  if (list.error) return <p className="adm-error">{list.error.message}</p>;

  return (
    <>
      <Link href="/admin/content" className="adm-back">← Site content</Link>
      <PageHead title="Job openings" />
      <section className="adm-card">
        <h2>Add opening</h2>
        {jobForm({ ...newForm, active: true }, v => setNewForm({ title: v.title, location: v.location, points: v.points }), onNew, "Add job", create.isPending)}
      </section>

      <div className="adm-card">
        <div className="adm-card-head">
          <h2>Openings ({rows.length})</h2>
          {changed && (
            <div className="adm-head-actions">
              <button className="adm-btn adm-btn-ghost adm-btn-sm" type="button" onClick={() => reorder.mutate({ ids }, { onSuccess: () => { refresh(); toast("Order saved."); } })} disabled={reorder.isPending}>
                {reorder.isPending ? "Saving…" : "Save order"}
              </button>
            </div>
          )}
        </div>
        {rows.length === 0 ? (
          <p className="adm-muted">No job openings. The Careers page shows “No current openings”.</p>
        ) : (
          <div className="adm-users-table-wrap">
            <table className="adm-table">
              <thead><tr><th>Order</th><th>Title</th><th>Location</th><th>Status</th><th></th></tr></thead>
              <tbody>
                {rows.map((j, i) => (
                  <tr key={j.id}>
                    <td style={{ whiteSpace: "nowrap" }}>
                      {editing === j.id ? "" : <OrderButtons i={i} n={rows.length} onMove={d => move(i, d)} disabled={changed} />}
                    </td>
                    {editing === j.id ? (
                      <td colSpan={4}>{jobForm(form, setForm, onSave, "Save job", update.isPending)}</td>
                    ) : (
                      <>
                        <td><b>{j.title}</b><div className="adm-muted adm-small">{j.points?.length ?? 0} points</div></td>
                        <td>{j.location || <span className="adm-muted">—</span>}</td>
                        <td>{j.active ? <span className="adm-status s-closed">Open</span> : <span className="adm-status s-spam">Hidden</span>}</td>
                        <td style={{ whiteSpace: "nowrap", textAlign: "right" }}>
                          <button className="adm-btn adm-btn-ghost adm-btn-sm" type="button" onClick={() => startEdit(j)}>Edit</button>{" "}
                          <button className="adm-btn adm-btn-danger adm-btn-sm" type="button" onClick={() => void onDelete(j)} disabled={remove.isPending}>Delete</button>
                        </td>
                      </>
                    )}
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        )}
      </div>
    </>
  );
}

// --------------------------------------------------------------- reviews

type Review = {
  id: number; name: string; place: string | null; reviewDate: string | null;
  rating: number; product: string | null; comment: string | null; reply: string | null; visible: boolean;
  position: number; createdAt: Date; updatedAt: Date;
};

export function ContentReviews() {
  const utils = trpc.useUtils();
  const { toast, confirm } = useUi();
  const list = trpc.content.reviews.list.useQuery();
  const onError = (e: { message: string }) => toast(e.message, "error");
  const create = trpc.content.reviews.create.useMutation({ onError });
  const update = trpc.content.reviews.update.useMutation({ onError });
  const remove = trpc.content.reviews.remove.useMutation({ onError });
  const reorder = trpc.content.reviews.reorder.useMutation({ onError });
  const refresh = () => void utils.content.reviews.list.invalidate();

  const empty = { name: "", place: "", reviewDate: "", rating: 5, product: "", comment: "", reply: "", visible: true };
  const [editing, setEditing] = useState<number | null>(null);
  const [form, setForm] = useState(empty);
  const [newForm, setNewForm] = useState(empty);
  const ids = useMemo(() => list.data?.map(r => r.id) ?? [], [list.data]);
  const { order, changed, move } = useOrder(ids);
  const byId = new Map((list.data ?? []).map(r => [r.id, r]));
  const rows = order.map(id => byId.get(id)).filter((r): r is Review => Boolean(r));

  function startEdit(r: Review) {
    setEditing(r.id);
    setForm({
      name: r.name, place: r.place || "", reviewDate: r.reviewDate || "", rating: r.rating,
      product: r.product || "", comment: r.comment || "", reply: r.reply || "", visible: r.visible,
    });
  }

  function payload(f: typeof empty) {
    return {
      name: f.name.trim(),
      place: f.place.trim() || undefined,
      reviewDate: f.reviewDate.trim() || undefined,
      rating: f.rating,
      product: f.product.trim() || undefined,
      comment: f.comment.trim() || undefined,
      reply: f.reply.trim() || undefined,
      visible: f.visible,
    };
  }

  const reviewForm = (f: typeof empty, set: (v: typeof empty) => void, onSubmit: (e: FormEvent) => void, submitLabel: string, pending: boolean, onCancel?: () => void) => (
    <form onSubmit={onSubmit}>
      <div className="adm-form-grid cols-3">
        <Field label="Reviewer name">
          <input className="adm-input" value={f.name} onChange={e => set({ ...f, name: e.target.value })} required maxLength={160} />
        </Field>
        <Field label="Place">
          <input className="adm-input" value={f.place} onChange={e => set({ ...f, place: e.target.value })} maxLength={200} placeholder="e.g. Mumbai, Maharashtra" />
        </Field>
        <Field label="Date" hint="As shown on the site, e.g. 27-July-26">
          <input className="adm-input" value={f.reviewDate} onChange={e => set({ ...f, reviewDate: e.target.value })} maxLength={40} />
        </Field>
        <Field label="Rating">
          <select className="adm-select adm-input" value={f.rating} onChange={e => set({ ...f, rating: Number(e.target.value) })}>
            {[5, 4, 3, 2, 1].map(n => <option key={n} value={n}>{n} star{n > 1 ? "s" : ""}</option>)}
          </select>
        </Field>
        <Field label="Product / category">
          <input className="adm-input" value={f.product} onChange={e => set({ ...f, product: e.target.value })} maxLength={300} />
        </Field>
      </div>
      <Field label="Review text">
        <textarea className="adm-textarea" rows={3} value={f.comment} onChange={e => set({ ...f, comment: e.target.value })} maxLength={5000} />
      </Field>
      <Field label="Your reply (optional)" hint="Shown under the review on the site.">
        <textarea className="adm-textarea" rows={2} value={f.reply} onChange={e => set({ ...f, reply: e.target.value })} maxLength={5000} />
      </Field>
      <label className="adm-check">
        <input type="checkbox" checked={f.visible} onChange={e => set({ ...f, visible: e.target.checked })} />
        Show this review on the site
      </label>
      <div className="adm-form-actions">
        <button className="adm-btn adm-btn-sm" type="submit" disabled={pending || !f.name.trim()}>{pending ? "Saving…" : submitLabel}</button>{" "}
        {onCancel && <button className="adm-btn adm-btn-ghost adm-btn-sm" type="button" onClick={onCancel}>Cancel</button>}
      </div>
    </form>
  );

  function onNew(e: FormEvent) {
    e.preventDefault();
    create.mutate(payload(newForm), {
      onSuccess: () => {
        setNewForm(empty);
        refresh();
        toast("Review added.");
      },
    });
  }

  function onSave(e: FormEvent) {
    e.preventDefault();
    if (editing === null) return;
    update.mutate({ id: editing, ...payload(form) }, {
      onSuccess: () => {
        setEditing(null);
        refresh();
        toast("Review saved.");
      },
    });
  }

  async function onDelete(r: Review) {
    const ok = await confirm({ title: `Delete the review by ${r.name}?`, confirmLabel: "Delete", danger: true });
    if (ok) remove.mutate({ id: r.id }, { onSuccess: refresh });
  }

  if (list.isLoading) return <p className="adm-muted">Loading…</p>;
  if (list.error) return <p className="adm-error">{list.error.message}</p>;

  return (
    <>
      <Link href="/admin/content" className="adm-back">← Site content</Link>
      <PageHead title="Customer reviews" />
      <section className="adm-card">
        <h2>Add review</h2>
        {reviewForm(newForm, setNewForm, onNew, "Add review", create.isPending)}
      </section>

      <div className="adm-card">
        <div className="adm-card-head">
          <h2>Reviews ({rows.length})</h2>
          {changed && (
            <div className="adm-head-actions">
              <button className="adm-btn adm-btn-ghost adm-btn-sm" type="button" onClick={() => reorder.mutate({ ids }, { onSuccess: () => { refresh(); toast("Order saved."); } })} disabled={reorder.isPending}>
                {reorder.isPending ? "Saving…" : "Save order"}
              </button>
            </div>
          )}
        </div>
        {rows.length === 0 ? (
          <p className="adm-muted">No reviews yet.</p>
        ) : (
          <div className="adm-users-table-wrap">
            <table className="adm-table">
              <thead><tr><th>Order</th><th>Reviewer</th><th>Rating</th><th>Product</th><th>Shown</th><th></th></tr></thead>
              <tbody>
                {rows.map((r, i) => (
                  <tr key={r.id}>
                    <td style={{ whiteSpace: "nowrap" }}>
                      {editing === r.id ? "" : <OrderButtons i={i} n={rows.length} onMove={d => move(i, d)} disabled={changed} />}
                    </td>
                    {editing === r.id ? (
                      <td colSpan={5}>{reviewForm(form, setForm, onSave, "Save review", update.isPending, () => setEditing(null))}</td>
                    ) : (
                      <>
                        <td><b>{r.name}</b><div className="adm-muted adm-small">{[r.place, r.reviewDate].filter(Boolean).join(" · ")}</div></td>
                        <td className="adm-stars">{"★".repeat(r.rating)}<span>{"★".repeat(5 - r.rating)}</span></td>
                        <td>{r.product || <span className="adm-muted">—</span>}</td>
                        <td>{r.visible ? <span className="adm-status s-closed">Yes</span> : <span className="adm-status s-spam">Hidden</span>}</td>
                        <td style={{ whiteSpace: "nowrap", textAlign: "right" }}>
                          <button className="adm-btn adm-btn-ghost adm-btn-sm" type="button" onClick={() => startEdit(r)}>Edit</button>{" "}
                          <button className="adm-btn adm-btn-danger adm-btn-sm" type="button" onClick={() => void onDelete(r)} disabled={remove.isPending}>Delete</button>
                        </td>
                      </>
                    )}
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        )}
      </div>
    </>
  );
}
