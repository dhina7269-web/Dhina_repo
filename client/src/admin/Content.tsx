import { useEffect, useMemo, useRef, useState, type FormEvent, type ReactNode } from "react";
import { Link } from "wouter";
import { trpc } from "@/lib/trpc";
import { BriefcaseBusiness, House, Images, MailCheck, Monitor, Settings, Smartphone, Star } from "lucide-react";
import { DEVICE_NAME, DeviceSwitch, useEditDevice, withDevice } from "./DeviceSwitch";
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
export function ImagePicker({ value, onChange, disabled, noRemove }: { value: string; onChange: (name: string) => void; disabled?: boolean; noRemove?: boolean }) {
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
        {value && !noRemove && (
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

/** The same facts and lists on every screen; the home page has a version per screen. */
const SHARED_SECTIONS = [
  { href: "/admin/content/settings", icon: Settings, title: "Site settings", where: "Every page", text: "Phone, email, address and alerts, and the announcement bar (one for desktop, one for mobile)." },
  { href: "/admin/content/customer-options", icon: MailCheck, title: "Customer options", where: "Quote form, Track page, products and emails", text: "Email code, Track your request, status emails and product brochures: switch each on or off." },
  { href: "/admin/content/gallery", icon: Images, title: "Photo gallery", where: "Photos", text: "Which product pictures appear on the Photos page." },
  { href: "/admin/content/jobs", icon: BriefcaseBusiness, title: "Job openings", where: "Careers", text: "Vacancies with their requirements; open, on hold or hidden." },
  { href: "/admin/content/reviews", icon: Star, title: "Customer reviews", where: "Reviews and Home", text: "Reviews from the site; hide or reorder them here." },
];

export function ContentIndex() {
  const device = useEditDevice();
  return (
    <>
      <PageHead title="Site content" />
      <DeviceSwitch href="/admin/content" />
      <div className="adm-grid">
        <Link href={withDevice("/admin/content/home", device)} className="adm-card adm-content-card">
          <span className="adm-crumb-icon" aria-hidden="true"><House size={19} strokeWidth={2} /></span>
          <h2>Home page, {DEVICE_NAME[device]} version</h2>
          <p className="adm-muted">Banner slides, featured products, and the order, visibility, spacing, texts, pictures and videos of every section.</p>
          <p className="adm-small adm-where">
            {device === "mobile" ? <Smartphone size={14} aria-hidden="true" /> : <Monitor size={14} aria-hidden="true" />} {DEVICE_NAME[device]} only
          </p>
        </Link>
      </div>
      <h2 className="adm-shared-title">Shared by both versions</h2>
      <p className="adm-muted adm-card-sub">Facts and lists, such as your phone number and job openings. These are the same on every screen.</p>
      <div className="adm-grid">
        {SHARED_SECTIONS.map(s => (
          <Link key={s.href} href={s.href} className="adm-card adm-content-card">
            <span className="adm-crumb-icon" aria-hidden="true"><s.icon size={19} strokeWidth={2} /></span>
            <h2>{s.title}</h2>
            <p className="adm-muted">{s.text}</p>
            <p className="adm-small adm-where"><Monitor size={14} aria-hidden="true" /><Smartphone size={14} aria-hidden="true" /> Shows on: {s.where}</p>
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
  const [form, setForm] = useState({ phone: "", phoneIntl: "", whatsapp: "", email: "", address: "", alertTo: "", announcement: "", announcementMobile: "" });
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
        announcementMobile: q.data.announcementMobile || "",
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
      announcementMobile: form.announcementMobile.trim(),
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
        <p className="adm-muted adm-card-sub">A message across the top of every page, e.g. “Diwali holidays: dispatch resumes 10 Nov.” Visitors can close it. Leave one empty for no bar on those screens.</p>
        {([["announcement", "Desktop message"], ["announcementMobile", "Mobile message"]] as const).map(([key, label]) => (
          <div key={key} className="adm-announce">
            <Field label={label} hint={key === "announcementMobile" ? "Phones have little room: a short message is best." : undefined}>
              <input className="adm-input" value={form[key]} onChange={e => setForm({ ...form, [key]: e.target.value })} maxLength={300} disabled={!isAdmin} />
            </Field>
            {form[key].trim() && <div className="announcement-preview" aria-hidden="true">{form[key].trim()}</div>}
          </div>
        ))}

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
  id: number; title: string; location: string | null; points: string[]; requirements: string[] | null; active: boolean; onHold: boolean;
  position: number; createdAt: Date; updatedAt: Date;
};

type JobStatus = "open" | "hold" | "hidden";
const JOB_STATUS: Record<JobStatus, { label: string; hint: string; cls: string }> = {
  open: { label: "Open", hint: "on the Careers page, taking applications", cls: "s-closed" },
  hold: { label: "On hold", hint: "on the Careers page, but nobody can apply for now", cls: "s-new" },
  hidden: { label: "Hidden", hint: "not on the website", cls: "s-spam" },
};
const statusOf = (j: { active: boolean; onHold: boolean }): JobStatus => (!j.active ? "hidden" : j.onHold ? "hold" : "open");

/** Starting points for the requirements of common roles; meant to be edited. */
const ROLE_REQUIREMENTS: Record<string, string[]> = {
  "Sales executive": ["Any degree; life science preferred", "1 to 3 years in sales of lab products or equipment", "Good spoken English and Tamil", "Ready to travel to colleges and laboratories"],
  "Lab technician": ["Diploma or degree in lab technology or life science", "Hands-on work with electrophoresis, PCR or ELISA", "Careful record keeping", "Knows basic lab safety"],
  "Microbiologist / biotech scientist": ["M.Sc. in microbiology, biotechnology or biochemistry", "Lab experience with DNA, RNA or protein work", "Able to write protocols and reports", "Freshers with project experience can apply"],
  "Production / assembly": ["ITI, diploma or similar", "Experience assembling electrical or plastic products", "Able to read simple drawings", "Attention to quality checks"],
  "Service engineer": ["Diploma or degree in electronics or instrumentation", "Experience repairing lab or electronic equipment", "Two-wheeler and driving licence", "Ready to visit customers"],
  "Accounts / office": ["B.Com or similar", "Knows Tally, GST billing and Excel", "1 to 2 years of office experience", "Good written English"],
  "Digital marketing": ["Any degree", "Experience with social media and online listings", "Can write product descriptions", "Basic photo or video editing"],
};

const EMPTY_JOB = { title: "", location: "", points: "", requirements: "", status: "open" as JobStatus };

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
  const [form, setForm] = useState(EMPTY_JOB);
  const [newForm, setNewForm] = useState(EMPTY_JOB);
  const ids = useMemo(() => list.data?.map(j => j.id) ?? [], [list.data]);
  const { order, changed, move } = useOrder(ids);
  const byId = new Map((list.data ?? []).map(j => [j.id, j]));
  const rows = order.map(id => byId.get(id)).filter((j): j is Job => Boolean(j));

  function startEdit(j: Job) {
    setEditing(j.id);
    setForm({ title: j.title, location: j.location || "", points: (j.points || []).join("\n"), requirements: (j.requirements || []).join("\n"), status: statusOf(j) });
  }

  const toList = (text: string) => text.split("\n").map(s => s.trim()).filter(Boolean);
  const flags = (s: JobStatus) => ({ active: s !== "hidden", onHold: s === "hold" });
  function payload(f: typeof EMPTY_JOB) {
    return { title: f.title.trim(), location: f.location.trim(), points: toList(f.points), requirements: toList(f.requirements), ...flags(f.status) };
  }

  function setStatus(j: Job, status: JobStatus) {
    update.mutate({ id: j.id, ...flags(status) }, { onSuccess: () => { refresh(); toast(`“${j.title}” is now ${JOB_STATUS[status].label.toLowerCase()}. Publish changes to update the website.`); } });
  }

  function onNew(e: FormEvent) {
    e.preventDefault();
    create.mutate(payload(newForm), {
      onSuccess: () => {
        setNewForm(EMPTY_JOB);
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

  const jobForm = (f: typeof form, set: (v: typeof form) => void, onSubmit: (e: FormEvent) => void, submitLabel: string, pending: boolean, onCancel?: () => void) => (
    <form onSubmit={onSubmit}>
      <div className="adm-form-grid">
        <Field label="Job title">
          <input className="adm-input" value={f.title} onChange={e => set({ ...f, title: e.target.value })} required maxLength={200} />
        </Field>
        <Field label="Location (optional)">
          <input className="adm-input" value={f.location} onChange={e => set({ ...f, location: e.target.value })} maxLength={300} placeholder="e.g. Chennai & remote" />
        </Field>
      </div>
      <Field label="About the job" hint="One point per line, shown as a list on the job card.">
        <textarea className="adm-textarea" rows={4} value={f.points} onChange={e => set({ ...f, points: e.target.value })} />
      </Field>
      <Field label="Requirements" hint="What the applicant must have. One point per line, shown under “Requirements”. Leave empty to show none.">
        <textarea className="adm-textarea" rows={4} value={f.requirements} onChange={e => set({ ...f, requirements: e.target.value })} />
      </Field>
      <div className="adm-form-grid">
        <Field label="Add usual requirements for a role" hint="Adds them to the box above, where you can change them.">
          <select
            className="adm-select adm-input"
            value=""
            onChange={e => {
              const have = toList(f.requirements);
              const extra = (ROLE_REQUIREMENTS[e.target.value] ?? []).filter(r => !have.includes(r));
              if (extra.length) set({ ...f, requirements: [...have, ...extra].join("\n") });
            }}
          >
            <option value="">Choose a role…</option>
            {Object.keys(ROLE_REQUIREMENTS).map(r => <option key={r} value={r}>{r}</option>)}
          </select>
        </Field>
        <Field label="Status">
          <select className="adm-select adm-input" value={f.status} onChange={e => set({ ...f, status: e.target.value as JobStatus })}>
            {(Object.keys(JOB_STATUS) as JobStatus[]).map(s => <option key={s} value={s}>{JOB_STATUS[s].label}: {JOB_STATUS[s].hint}</option>)}
          </select>
        </Field>
      </div>
      <div className="adm-form-actions">
        <button className="adm-btn adm-btn-sm" type="submit" disabled={pending || !f.title.trim()}>{pending ? "Saving…" : submitLabel}</button>{" "}
        {onCancel && <button className="adm-btn adm-btn-ghost adm-btn-sm" type="button" onClick={onCancel}>Cancel</button>}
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
        {jobForm(newForm, setNewForm, onNew, "Add job", create.isPending)}
      </section>

      <div className="adm-card">
        <div className="adm-card-head">
          <h2>Openings ({rows.length})</h2>
          {changed && (
            <div className="adm-head-actions">
              <button className="adm-btn adm-btn-ghost adm-btn-sm" type="button" onClick={() => reorder.mutate({ ids: order }, { onSuccess: () => { refresh(); toast("Order saved."); } })} disabled={reorder.isPending}>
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
                      {editing === j.id ? "" : <OrderButtons i={i} n={rows.length} onMove={d => move(i, d)} />}
                    </td>
                    {editing === j.id ? (
                      <td colSpan={4}>{jobForm(form, setForm, onSave, "Save job", update.isPending, () => setEditing(null))}</td>
                    ) : (
                      <>
                        <td><b>{j.title}</b><div className="adm-muted adm-small">{j.points?.length ?? 0} points · {j.requirements?.length ?? 0} requirements</div></td>
                        <td>{j.location || <span className="adm-muted">—</span>}</td>
                        <td><span className={`adm-status ${JOB_STATUS[statusOf(j)].cls}`}>{JOB_STATUS[statusOf(j)].label}</span></td>
                        <td style={{ whiteSpace: "nowrap", textAlign: "right" }}>
                          <button className="adm-btn adm-btn-ghost adm-btn-sm" type="button" onClick={() => startEdit(j)}>Edit</button>{" "}
                          {j.active && (
                            <><button className="adm-btn adm-btn-ghost adm-btn-sm" type="button" disabled={update.isPending} onClick={() => setStatus(j, j.onHold ? "open" : "hold")}>{j.onHold ? "Reopen" : "Hold"}</button>{" "}</>
                          )}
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

  const [search, setSearch] = useState("");
  const [rating, setRating] = useState(0);
  const [show, setShow] = useState<"all" | "shown" | "hidden">("all");
  const needle = search.trim().toLowerCase();
  const narrowed = Boolean(needle || rating || show !== "all");
  const clear = () => { setSearch(""); setRating(0); setShow("all"); };
  const hiddenCount = rows.filter(r => !r.visible).length;
  const matching = rows.filter(r => {
    // The review being edited stays in view whatever the filters say.
    if (r.id === editing) return true;
    if (needle && ![r.name, r.place, r.product, r.comment, r.reply].join(" ").toLowerCase().includes(needle)) return false;
    if (rating && r.rating !== rating) return false;
    return show === "all" || r.visible === (show === "shown");
  });

  function setVisible(r: Review, visible: boolean) {
    update.mutate({ id: r.id, visible }, {
      onSuccess: () => {
        refresh();
        void utils.dashboard.overview.invalidate();
        toast(`The review by ${r.name} is ${visible ? "shown" : "hidden"}. Publish changes to update the website.`);
      },
    });
  }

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
      // Empty is sent as empty, so clearing a field really clears it.
      place: f.place.trim(),
      reviewDate: f.reviewDate.trim(),
      rating: f.rating,
      product: f.product.trim(),
      comment: f.comment.trim(),
      reply: f.reply.trim(),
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
          <h2>{narrowed ? `${matching.length} of ${rows.length} reviews` : `Reviews (${rows.length})`}</h2>
          {changed && (
            <div className="adm-head-actions">
              <button className="adm-btn adm-btn-ghost adm-btn-sm" type="button" onClick={() => reorder.mutate({ ids: order }, { onSuccess: () => { refresh(); toast("Order saved."); } })} disabled={reorder.isPending}>
                {reorder.isPending ? "Saving…" : "Save order"}
              </button>
            </div>
          )}
        </div>
        {rows.length > 0 && (
          <div className="adm-filters">
            <div className="adm-search">
              <input className="adm-input" type="search" placeholder="Search name, place, product or text" value={search} onChange={e => setSearch(e.target.value)} aria-label="Search reviews" />
            </div>
            <label className="adm-filter-label">
              <span>Rating</span>
              <select className="adm-select" value={rating} onChange={e => setRating(Number(e.target.value))}>
                <option value={0}>All ratings</option>
                {[5, 4, 3, 2, 1].map(n => <option key={n} value={n}>{n} star{n > 1 ? "s" : ""} ({rows.filter(r => r.rating === n).length})</option>)}
              </select>
            </label>
            <label className="adm-filter-label">
              <span>Show</span>
              <select className="adm-select" value={show} onChange={e => setShow(e.target.value as typeof show)}>
                <option value="all">All reviews</option>
                <option value="shown">On the website ({rows.length - hiddenCount})</option>
                <option value="hidden">Hidden ({hiddenCount})</option>
              </select>
            </label>
            {narrowed && <button className="adm-btn adm-btn-ghost" type="button" onClick={clear}>Clear filters</button>}
          </div>
        )}
        {narrowed && matching.length > 0 && <p className="adm-muted adm-small" style={{ margin: "10px 0" }}>Clear the filters to change the order.</p>}
        {rows.length === 0 ? (
          <p className="adm-muted">No reviews yet.</p>
        ) : matching.length === 0 ? (
          <div className="adm-empty">
            <h2>No reviews match these filters</h2>
            <button className="adm-btn" type="button" onClick={clear}>Clear filters</button>
          </div>
        ) : (
          <div className="adm-users-table-wrap">
            <table className="adm-table">
              <thead><tr><th>Order</th><th>Reviewer</th><th>Rating</th><th>Product</th><th>Shown</th><th></th></tr></thead>
              <tbody>
                {matching.map((r, i) => (
                  <tr key={r.id}>
                    <td style={{ whiteSpace: "nowrap" }}>
                      {editing === r.id ? "" : <OrderButtons i={i} n={rows.length} onMove={d => move(i, d)} disabled={narrowed} />}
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
                          <button className="adm-btn adm-btn-ghost adm-btn-sm" type="button" disabled={update.isPending} onClick={() => setVisible(r, !r.visible)}>{r.visible ? "Hide" : "Show"}</button>{" "}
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
