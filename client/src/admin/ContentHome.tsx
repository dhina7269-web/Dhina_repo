import { useCallback, useEffect, useMemo, useRef, useState, type FormEvent } from "react";
import { Link } from "wouter";
import { Monitor, Pin, Smartphone } from "lucide-react";
import {
  cleanLayout,
  HIDEABLE,
  HOME_FIELDS,
  HOME_SECTIONS,
  homeText,
  MOVABLE,
  sectionOrder,
  SPACE_SIZES,
  SPACED,
  youtubeId,
  type Device,
  type Hideable,
  type HomeField,
  type HomeLayout,
  type HomeSection,
  type Spaced,
  type SpaceSize,
  type StoredSlide,
} from "@shared/homeContent";
import { DEVICE_NAME, DeviceSwitch, useEditDevice, withDevice } from "./DeviceSwitch";
import { trpc, type RouterOutputs } from "@/lib/trpc";
import { useLeaveGuard } from "./Products";
import { useUi } from "./ui";
import { Field, ImagePicker, OrderButtons, PageHead, useOrder } from "./Content";

type Slide = StoredSlide;

const slideEmpty = { image: "", tone: "dark" as "dark" | "light", position: "", title: "", em: "", subtitle: "", active: true };

function SlidesCard({ device, onDirty }: { device: Device; onDirty: (dirty: boolean) => void }) {
  const utils = trpc.useUtils();
  const { toast, confirm } = useUi();
  const list = trpc.content.hero.list.useQuery({ device });
  const onError = (e: { message: string }) => toast(e.message, "error");
  const create = trpc.content.hero.create.useMutation({ onError });
  const update = trpc.content.hero.update.useMutation({ onError });
  const remove = trpc.content.hero.remove.useMutation({ onError });
  const reorder = trpc.content.hero.reorder.useMutation({ onError });
  const refresh = () => {
    void utils.content.hero.list.invalidate();
    void utils.dashboard.overview.invalidate();
  };

  const [editing, setEditing] = useState<number | null>(null);
  const [form, setForm] = useState(slideEmpty);
  const [newForm, setNewForm] = useState(slideEmpty);
  const ids = useMemo(() => list.data?.map(s => s.id) ?? [], [list.data]);
  const { order, changed, move } = useOrder(ids);
  const byId = new Map((list.data ?? []).map(s => [s.id, s]));
  const rows = order.map(id => byId.get(id)).filter((s): s is Slide => Boolean(s));

  const unsaved = changed || editing !== null || Boolean(newForm.title || newForm.image || newForm.em || newForm.subtitle);
  useEffect(() => onDirty(unsaved), [unsaved, onDirty]);

  const payload = (f: typeof slideEmpty) => ({
    device,
    image: f.image || null,
    tone: f.tone,
    // Empty is sent as empty, so clearing a field really clears it.
    position: f.position.trim(),
    title: f.title.trim(),
    em: f.em.trim(),
    subtitle: f.subtitle.trim(),
    active: f.active,
  });

  const slideForm = (f: typeof slideEmpty, set: (v: typeof slideEmpty) => void, onSubmit: (e: FormEvent) => void, submitLabel: string, pending: boolean, onCancel?: () => void) => (
    <form onSubmit={onSubmit}>
      <div className="adm-form-grid cols-3">
        <Field label="Slide image">
          <ImagePicker value={f.image} onChange={name => set({ ...f, image: name })} />
        </Field>
        <Field label="Headline" hint="The italic ending goes in “em”.">
          <input className="adm-input" value={f.title} onChange={e => set({ ...f, title: e.target.value })} required maxLength={300} placeholder="Tools for the work behind every" />
        </Field>
        <Field label="Italic ending (em)">
          <input className="adm-input" value={f.em} onChange={e => set({ ...f, em: e.target.value })} maxLength={300} placeholder="discovery." />
        </Field>
        <Field label="Subtitle">
          <input className="adm-input" value={f.subtitle} onChange={e => set({ ...f, subtitle: e.target.value })} maxLength={500} />
        </Field>
        <Field label="Text tone" hint="dark = white text on the photo, light = navy text">
          <select className="adm-select adm-input" value={f.tone} onChange={e => set({ ...f, tone: e.target.value as "dark" | "light" })}>
            <option value="dark">Dark photo (white text)</option>
            <option value="light">Light photo (navy text)</option>
          </select>
        </Field>
        <Field label="Image focus" hint="CSS object-position, e.g. 50% 30%">
          <input className="adm-input" value={f.position} onChange={e => set({ ...f, position: e.target.value })} maxLength={60} placeholder="50% 50%" />
        </Field>
      </div>
      <label className="adm-check">
        <input type="checkbox" checked={f.active} onChange={e => set({ ...f, active: e.target.checked })} />
        Show this slide
      </label>
      <div className="adm-form-actions">
        <button className="adm-btn adm-btn-sm" type="submit" disabled={pending || !f.title.trim()}>{pending ? "Saving…" : submitLabel}</button>{" "}
        {onCancel && <button className="adm-btn adm-btn-ghost adm-btn-sm" type="button" onClick={onCancel}>Cancel</button>}
      </div>
    </form>
  );

  function onNew(e: FormEvent) {
    e.preventDefault();
    create.mutate(payload(newForm), { onSuccess: () => { setNewForm(slideEmpty); refresh(); toast("Slide added."); } });
  }
  function onSave(e: FormEvent) {
    e.preventDefault();
    if (editing === null) return;
    update.mutate({ id: editing, ...payload(form) }, { onSuccess: () => { setEditing(null); refresh(); toast("Slide saved."); } });
  }
  async function onDelete(s: Slide) {
    const ok = await confirm({ title: `Delete this slide from the ${DEVICE_NAME[device]} version?`, confirmLabel: "Delete", danger: true });
    if (ok) remove.mutate({ id: s.id, device }, { onSuccess: refresh });
  }

  if (list.isLoading) return <p className="adm-muted">Loading…</p>;
  if (list.error) return <p className="adm-error">{list.error.message}</p>;

  return (
    <div className="adm-card">
      <h2>{DEVICE_NAME[device]} banner slides ({rows.filter(s => s.active).length} shown)</h2>
      <p className="adm-muted adm-card-sub">{device === "mobile"
          ? "The rotating banner at the top of the page on phones. Tall pictures fit best (about 1080 × 1920); of a wide one only a part shows, and “Image focus” chooses which."
          : "The rotating banner at the top of the page on computers and tablets. Wide pictures fit best (about 1920 × 1080)."}</p>
      {slideForm(newForm, setNewForm, onNew, "Add slide", create.isPending)}
      {changed && (
        <p>
          <button className="adm-btn adm-btn-ghost adm-btn-sm" type="button" onClick={() => reorder.mutate({ ids: order, device }, { onSuccess: () => { refresh(); toast("Order saved."); } })} disabled={reorder.isPending}>
            {reorder.isPending ? "Saving…" : "Save slide order"}
          </button>
        </p>
      )}
      {rows.length === 0 ? (
        <p className="adm-muted">No slides. The banner shows its original first picture.</p>
      ) : (
        rows.map((s, i) => (
          <div key={s.id} className="adm-item">
            <div>
              {editing !== s.id && <OrderButtons i={i} n={rows.length} onMove={d => move(i, d)} />}
            </div>
            {s.image ? (
              <img src={`/images/${s.image}`} alt="" className={`adm-slide-thumb${device === "mobile" ? " is-phone" : ""}`} style={device === "mobile" ? { objectPosition: s.position || "50% 50%" } : undefined} />
            ) : (
              <span className="adm-imgpick-empty adm-slide-thumb">No image</span>
            )}
            <div className="adm-item-main">
              {editing === s.id ? (
                slideForm(form, setForm, onSave, "Save slide", update.isPending, () => setEditing(null))
              ) : (
                <>
                  <b>{s.title}{s.em ? <i> {s.em}</i> : null}</b>{" "}
                  {!s.active && <span className="adm-muted adm-small">(hidden)</span>}
                  <div className="adm-muted adm-small">{s.subtitle}</div>
                  <div className="adm-muted adm-small">{s.tone} text{s.position ? ` · focus ${s.position}` : ""}</div>
                  <div className="adm-form-actions">
                    <button className="adm-btn adm-btn-ghost adm-btn-sm" type="button" onClick={() => { setEditing(s.id); setForm({ image: s.image || "", tone: s.tone as "dark" | "light", position: s.position || "", title: s.title, em: s.em, subtitle: s.subtitle, active: s.active }); }}>Edit</button>{" "}
                    <button className="adm-btn adm-btn-danger adm-btn-sm" type="button" onClick={() => void onDelete(s)} disabled={remove.isPending}>Delete</button>
                  </div>
                </>
              )}
            </div>
          </div>
        ))
      )}
    </div>
  );
}

// ------------------------------------------------------- featured products

function FeaturedCard({ device, onDirty }: { device: Device; onDirty: (dirty: boolean) => void }) {
  const utils = trpc.useUtils();
  const { toast } = useUi();
  const list = trpc.content.home.featured.useQuery({ device });
  const options = trpc.content.productOptions.useQuery();
  const setFeatured = trpc.content.home.setFeatured.useMutation({
    onSuccess: () => {
      void utils.content.home.featured.invalidate();
      void utils.dashboard.overview.invalidate();
      toast(`Featured products of the ${DEVICE_NAME[device]} version saved.`);
    },
    onError: e => toast(e.message, "error"),
  });

  const [ids, setIds] = useState<number[]>([]);
  const [pick, setPick] = useState(0);
  const saved = useMemo(() => list.data ?? [], [list.data]);
  useEffect(() => setIds(saved), [saved.join(",")]); // eslint-disable-line react-hooks/exhaustive-deps

  const unsaved = ids.join(",") !== saved.join(",");
  useEffect(() => onDirty(unsaved), [unsaved, onDirty]);

  const byId = new Map((options.data ?? []).map(p => [p.id, p]));
  const chosen = new Set(ids);
  const available = (options.data ?? []).filter(p => !chosen.has(p.id));
  const name = (id: number) => byId.get(id)?.name || `#${id}`;

  const move = (i: number, dir: -1 | 1) => {
    const j = i + dir;
    if (j < 0 || j >= ids.length) return;
    const next = [...ids];
    [next[i], next[j]] = [next[j], next[i]];
    setIds(next);
  };

  if (list.isLoading || options.isLoading) return <p className="adm-muted">Loading…</p>;

  return (
    <div className="adm-card">
      <h2>{DEVICE_NAME[device]} featured products</h2>
      <p className="adm-muted adm-card-sub">The product shelf after “A clearer way to source”. Disabled products are left out.</p>
      {ids.length === 0 ? <p className="adm-muted">No products featured.</p> : (
        <ol className="adm-featured">
          {ids.map((id, i) => (
            <li key={id} className="adm-item">
              <OrderButtons i={i} n={ids.length} onMove={d => move(i, d)} />
              <span className="adm-item-main">{name(id)}</span>
              <button type="button" className="adm-btn adm-btn-ghost adm-btn-sm" onClick={() => setIds(ids.filter(x => x !== id))}>Remove</button>
            </li>
          ))}
        </ol>
      )}
      <div className="adm-form-actions">
        <select className="adm-select adm-input" style={{ maxWidth: 420 }} value={pick} onChange={e => setPick(Number(e.target.value))}>
          <option value={0}>Choose a product…</option>
          {available.map(p => (
            <option key={p.id} value={p.id}>{p.name}{p.hidden ? " (disabled)" : ""}</option>
          ))}
        </select>
        <button
          type="button"
          className="adm-btn adm-btn-ghost adm-btn-sm"
          disabled={!pick}
          onClick={() => { setIds([...ids, pick]); setPick(0); }}
        >
          Add
        </button>
        {unsaved && (
          <button
            type="button"
            className="adm-btn adm-btn-sm"
            disabled={setFeatured.isPending}
            onClick={() => setFeatured.mutate({ device, productIds: ids })}
          >
            {setFeatured.isPending ? "Saving…" : "Save featured"}
          </button>
        )}
      </div>
      {available.length === 0 && options.data && options.data.length > 0 && (
        <p className="adm-muted adm-small">Every product is already featured.</p>
      )}
    </div>
  );
}

// ------------------------------------------------- sections: layout, texts and pictures

/** Opens the published website in a window the size of the version being edited. */
function ViewButton({ device }: { device: Device }) {
  const Icon = device === "mobile" ? Smartphone : Monitor;
  const [w, h] = device === "mobile" ? [390, 844] : [1440, 900];
  const open = () =>
    window.open("/", `oprl-${device}`, `popup,width=${Math.min(w, window.screen.availWidth)},height=${Math.min(h, window.screen.availHeight)}`);
  return (
    <div className="adm-head-actions">
      <button type="button" className="adm-btn adm-btn-ghost" onClick={open} title="Shows the website as last published">
        <Icon size={16} aria-hidden="true" /> See the {DEVICE_NAME[device].toLowerCase()} website
      </button>
    </div>
  );
}

function HomeFieldInput({ field, value, onChange }: { field: HomeField; value: string; onChange: (v: string) => void }) {
  const label = (
    <span className="adm-field-top">
      {field.label}
      {value !== field.value && (
        <button type="button" className="adm-linklike adm-small" onClick={e => { e.preventDefault(); onChange(field.value); }}>
          Use the original
        </button>
      )}
    </span>
  );
  if (field.kind === "image") {
    return (
      <div className="adm-field is-wide">
        {label}
        <ImagePicker value={value.replace(/^\/images\//, "")} onChange={name => onChange(name ? `/images/${name}` : field.value)} noRemove />
        {field.hint && <small className="adm-hint">{field.hint}</small>}
      </div>
    );
  }
  const shared = { className: field.kind === "long" ? "adm-textarea" : "adm-input", value, "aria-label": field.label, onChange: (e: { target: { value: string } }) => onChange(e.target.value) };
  return (
    <div className={`adm-field${field.wide ? " is-wide" : ""}`}>
      {label}
      {field.kind === "long" ? <textarea {...shared} rows={2} maxLength={field.max} /> : <input {...shared} maxLength={field.kind === "youtube" ? 300 : field.max} />}
      {field.hint && <small className="adm-hint">{field.hint}</small>}
      {field.kind === "youtube" && value && !youtubeId(value) && <small className="adm-error">This is not a YouTube video link.</small>}
    </div>
  );
}

function SpaceSelect({ label, device, value, onChange }: { label: string; device: Device; value?: SpaceSize; onChange: (v?: SpaceSize) => void }) {
  return (
    <label className="adm-field">
      <span>{label}</span>
      <select className="adm-select adm-input" value={value ?? ""} onChange={e => onChange((e.target.value || undefined) as SpaceSize | undefined)}>
        <option value="">As designed</option>
        {(Object.keys(SPACE_SIZES) as SpaceSize[]).map(s => (
          <option key={s} value={s}>{SPACE_SIZES[s].label} ({SPACE_SIZES[s][device]} px)</option>
        ))}
      </select>
    </label>
  );
}

type Draft = { texts: Record<string, string>; layout: HomeLayout };
const has = <T extends string>(list: readonly T[], id: string): id is T => (list as readonly string[]).includes(id);
/** Fields this version has: a few pictures exist on one kind of screen only. */
const fieldsFor = (s: HomeSection, device: Device) => s.fields.filter(f => !f.on || (f.on === "phone") === (device === "mobile"));
const allTexts = (texts: Record<string, string>) => Object.fromEntries([...HOME_FIELDS.keys()].map(k => [k, homeText(texts, k)]));

/** Every section of one version in page order: its place, whether it shows, its spacing, texts and pictures. */
function SectionsCard({ device, onDirty }: { device: Device; onDirty: (dirty: boolean) => void }) {
  const utils = trpc.useUtils();
  const { toast, confirm } = useUi();
  const q = trpc.content.home.content.useQuery();
  const other: Device = device === "desktop" ? "mobile" : "desktop";
  const saved = useMemo<Draft>(() => ({ texts: allTexts(q.data?.[device].texts ?? {}), layout: cleanLayout(q.data?.[device].layout ?? {}) }), [q.data, device]);
  const [draft, setDraft] = useState<Draft>(saved);
  useEffect(() => setDraft(saved), [saved]);
  const save = trpc.content.home.save.useMutation({
    onSuccess: () => {
      void utils.content.home.content.invalidate();
      void utils.dashboard.overview.invalidate();
      toast(`${DEVICE_NAME[device]} home page saved. Publish changes to update the website.`);
    },
    onError: e => toast(e.message, "error"),
  });

  const { texts, layout } = draft;
  const order = sectionOrder(layout);
  const isDirty = (key: string) => texts[key] !== saved.texts[key];
  const layoutDirty = JSON.stringify(cleanLayout(layout)) !== JSON.stringify(saved.layout);
  const dirty = layoutDirty || [...HOME_FIELDS.keys()].some(isDirty);
  useEffect(() => onDirty(dirty), [dirty, onDirty]);

  const setLayout = (part: HomeLayout) => setDraft(d => ({ ...d, layout: { ...d.layout, ...part } }));
  const shown = (id: Hideable) => !layout.hidden?.includes(id);
  const toggle = (id: Hideable) => setLayout({ hidden: shown(id) ? [...(layout.hidden ?? []), id] : layout.hidden!.filter(x => x !== id) });
  const move = (i: number, dir: -1 | 1) => {
    const next = [...order];
    [next[i], next[i + dir]] = [next[i + dir], next[i]];
    setLayout({ order: next });
  };
  const setSpace = (id: Spaced, side: "top" | "bottom", v?: SpaceSize) =>
    setLayout({ space: { ...layout.space, [id]: { ...layout.space?.[id], [side]: v } } });

  async function copyFromOther() {
    const ok = await confirm({
      title: `Copy from ${DEVICE_NAME[other]}?`,
      body: `Fills this form with the ${DEVICE_NAME[other]} texts, pictures and layout. Nothing is saved until you press Save. Banner slides and featured products are not copied.`,
      confirmLabel: "Copy",
    });
    if (ok) setDraft({ texts: allTexts(q.data?.[other].texts ?? {}), layout: q.data?.[other].layout ?? {} });
  }

  if (q.isLoading) return <p className="adm-muted">Loading…</p>;
  if (q.error) return <p className="adm-error">{q.error.message}</p>;

  const byId = new Map(HOME_SECTIONS.map(s => [s.id, s]));
  // Featured products travel with the four steps: they share one background.
  const rows = ["hero", "why", ...order.flatMap(id => (id === "steps" ? ["steps", "featured"] : [id]))].map(id => byId.get(id)!);

  return (
    <div className="adm-card" id="sections">
      <div className="adm-card-head">
        <h2>Sections of the {DEVICE_NAME[device].toLowerCase()} page</h2>
        <button type="button" className="adm-btn adm-btn-ghost adm-btn-sm" onClick={() => void copyFromOther()}>Copy from {DEVICE_NAME[other]}</button>
      </div>
      <p className="adm-muted adm-card-sub">
        From top to bottom, as on the page. The arrows move a section, the tick shows or hides it, and opening it lets you change its texts, pictures and spacing.
      </p>
      <div className="adm-home-sections">
        {rows.map(s => {
          const fields = fieldsFor(s, device);
          const edited = fields.filter(f => texts[f.key] !== f.value).length;
          const unsaved = fields.some(f => isDirty(f.key));
          const place = has(MOVABLE, s.id) ? order.indexOf(s.id) : -1;
          const visible = !has(HIDEABLE, s.id) || shown(s.id);
          return (
            <div key={s.id} className={`adm-section-row${visible ? "" : " is-off"}`}>
              {has(MOVABLE, s.id) ? (
                <OrderButtons i={place} n={order.length} onMove={d => move(place, d)} />
              ) : (
                <span className="adm-order-fixed" title={s.id === "featured" ? "Moves together with “A clearer way to source”" : "Always at the top of the page"}>
                  <Pin size={14} aria-hidden="true" />
                </span>
              )}
              <details className="adm-media-group">
                <summary>
                  <span className="adm-media-group-label"><span className="adm-media-group-title">{s.title}</span></span>
                  {!visible && <span className="adm-badge k-hidden">Hidden</span>}
                  {unsaved ? <span className="adm-badge k-overdue">Not saved</span> : edited > 0 && <span className="adm-badge k-quote">{edited} changed</span>}
                </summary>
                <div className="adm-home-fields">
                  <p className="adm-muted adm-small">{s.note}</p>
                  {s.id === "hero" && (
                    <label className="adm-check">
                      <input type="checkbox" checked={shown("facts")} onChange={() => toggle("facts")} />
                      Show the four facts
                    </label>
                  )}
                  <div className="adm-form-grid">
                    {fields.map(f => (
                      <HomeFieldInput key={f.key} field={f} value={texts[f.key]} onChange={v => setDraft(d => ({ ...d, texts: { ...d.texts, [f.key]: v } }))} />
                    ))}
                    {has(SPACED, s.id) && (
                      <>
                        <SpaceSelect label="Space above" device={device} value={layout.space?.[s.id]?.top} onChange={v => setSpace(s.id as Spaced, "top", v)} />
                        <SpaceSelect label="Space below" device={device} value={layout.space?.[s.id]?.bottom} onChange={v => setSpace(s.id as Spaced, "bottom", v)} />
                      </>
                    )}
                  </div>
                </div>
              </details>
              {has(HIDEABLE, s.id) ? (
                <label className="adm-check">
                  <input type="checkbox" checked={visible} onChange={() => toggle(s.id as Hideable)} aria-label={`Show ${s.title}`} />
                  Show
                </label>
              ) : (
                <span className="adm-muted adm-small">Always shown</span>
              )}
            </div>
          );
        })}
      </div>
      <div className="adm-form-actions adm-savebar">
        <button type="button" className="adm-btn" disabled={!dirty || save.isPending} onClick={() => save.mutate({ device, texts, layout: cleanLayout(layout) })}>
          {save.isPending ? "Saving…" : dirty ? `Save ${DEVICE_NAME[device].toLowerCase()} page` : "Saved"}
        </button>
        {dirty && <button type="button" className="adm-btn adm-btn-ghost" onClick={() => setDraft(saved)}>Undo my changes</button>}
      </div>
    </div>
  );
}

function HomeEditor({ device }: { device: Device }) {
  const [dirty, setDirty] = useState<Record<string, boolean>>({});
  const mark = useCallback((part: string, value: boolean) => setDirty(d => (Boolean(d[part]) === value ? d : { ...d, [part]: value })), []);
  const onSlides = useCallback((v: boolean) => mark("slides", v), [mark]);
  const onFeatured = useCallback((v: boolean) => mark("featured", v), [mark]);
  const onSections = useCallback((v: boolean) => mark("sections", v), [mark]);
  useLeaveGuard(Object.values(dirty).some(Boolean));
  return (
    <>
      <SlidesCard device={device} onDirty={onSlides} />
      <FeaturedCard device={device} onDirty={onFeatured} />
      <SectionsCard device={device} onDirty={onSections} />
    </>
  );
}

export function ContentHome() {
  const device = useEditDevice();
  return (
    <>
      <Link href={withDevice("/admin/content", device)} className="adm-back">← Site content</Link>
      <PageHead title="Home page"><ViewButton device={device} /></PageHead>
      <DeviceSwitch href="/admin/content/home" />
      <HomeEditor key={device} device={device} />
    </>
  );
}

// ---------------------------------------------------------------- gallery

type ProductOption = RouterOutputs["content"]["productOptions"][number];
type GalleryRow = { productId: number; image: string; priceText: string; visible: boolean; key: number };
type GalleryStatus = "all" | "shown" | "hidden" | "off";

/** Rows drawn at a time: every row holds pictures and menus, and there are hundreds. */
const GALLERY_STEP = 30;
const webp = (name: string) => `/images/${name.replace(/^\/images\//, "").replace(/\.(jpe?g|png|webp|gif|bmp|tiff?|avif)$/i, "")}.webp`;

export function ContentGallery() {
  const utils = trpc.useUtils();
  const { toast } = useUi();
  const list = trpc.content.gallery.list.useQuery();
  const options = trpc.content.productOptions.useQuery();
  const setAll = trpc.content.gallery.set.useMutation({
    onSuccess: () => { void utils.content.gallery.list.invalidate(); setDirty(false); toast("Gallery saved. Publish changes to update the website."); },
    onError: e => toast(e.message, "error"),
  });

  const [rows, setRows] = useState<GalleryRow[]>([]);
  const [dirty, setDirty] = useState(false);
  useLeaveGuard(dirty);
  // Unsaved rows get negative keys, so they never clash with saved ids.
  const nextKey = useRef(0);
  const byId = useMemo(() => new Map((options.data ?? []).map(p => [p.id, p])), [options.data]);
  const savedKey = JSON.stringify((list.data ?? []).map(g => [g.id, g.productId, g.image, g.priceText, g.visible]));

  useEffect(() => {
    if (!list.data) return;
    setRows(list.data.map(g => ({ productId: g.productId, image: g.image, priceText: g.priceText || "", visible: g.visible, key: g.id })));
    setDirty(false);
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [savedKey]);

  const [q, setQ] = useState("");
  const [category, setCategory] = useState("");
  const [status, setStatus] = useState<GalleryStatus>("all");
  const [limit, setLimit] = useState(GALLERY_STEP);
  const [picking, setPicking] = useState<number | null>(null);
  useEffect(() => setLimit(GALLERY_STEP), [q, category, status]);

  const inCategory = useMemo(() => {
    const n = new Map<string, number>();
    for (const r of rows) {
      const name = byId.get(r.productId)?.category;
      if (name) n.set(name, (n.get(name) ?? 0) + 1);
    }
    return [...n].sort(([a], [b]) => a.localeCompare(b));
  }, [rows, byId]);
  /** Every product under its category, for the product menu. */
  const grouped = useMemo(() => {
    const by = new Map<string, ProductOption[]>();
    for (const p of options.data ?? []) (by.get(p.category) ?? by.set(p.category, []).get(p.category)!).push(p);
    return [...by].sort(([a], [b]) => a.localeCompare(b));
  }, [options.data]);

  const narrowed = Boolean(q.trim() || category || status !== "all");
  const clear = () => { setQ(""); setCategory(""); setStatus("all"); };
  const needle = q.trim().toLowerCase();
  const matching = rows.filter(r => {
    // A photo being added stays in view whatever the filters say.
    if (r.key === picking || !r.productId) return true;
    const p = byId.get(r.productId);
    if (needle && !`${p?.name ?? ""} ${r.priceText}`.toLowerCase().includes(needle)) return false;
    if (category && p?.category !== category) return false;
    if (status === "shown") return r.visible && !p?.hidden;
    if (status === "hidden") return !r.visible;
    if (status === "off") return !p || p.hidden;
    return true;
  });

  function patch(key: number, part: Partial<GalleryRow>) {
    setRows(rs => rs.map(r => (r.key === key ? { ...r, ...part } : r)));
    setDirty(true);
  }
  function productImages(productId: number) {
    const p = byId.get(productId);
    return p?.images?.length ? p.images : p?.mainImage ? [p.mainImage] : [];
  }
  const suggestedPrice = (productId: number) => {
    const p = byId.get(productId);
    return p?.price ? `Rs ${p.price}${p.unit ? ` / ${p.unit}` : ""}` : "";
  };
  function addPhoto() {
    const key = --nextKey.current;
    setRows(rs => [{ productId: 0, image: "", priceText: "", visible: true, key }, ...rs]);
    setPicking(key);
    setDirty(true);
  }

  if (list.isLoading || options.isLoading) return <p className="adm-muted">Loading…</p>;
  if (list.error) return <p className="adm-error">{list.error.message}</p>;

  return (
    <>
      <Link href="/admin/content" className="adm-back">← Site content</Link>
      <PageHead title="Photo gallery">
        <div className="adm-head-actions">
          <button type="button" className="adm-btn adm-btn-ghost" onClick={addPhoto}>+ Add photo</button>
          {dirty && (
            <button
              className="adm-btn"
              type="button"
              disabled={setAll.isPending}
              onClick={() =>
                setAll.mutate({
                  rows: rows
                    .filter(r => r.productId > 0 && r.image)
                    .map(({ productId, image, priceText, visible }) => ({ productId, image, priceText: priceText || undefined, visible })),
                })
              }
            >
              {setAll.isPending ? "Saving…" : "Save gallery"}
            </button>
          )}
        </div>
      </PageHead>

      <div className="adm-filters">
        <div className="adm-search">
          <input className="adm-input" type="search" placeholder="Search product name or price" value={q} onChange={e => setQ(e.target.value)} aria-label="Search the gallery" />
        </div>
        <label className="adm-filter-label">
          <span>Category</span>
          <select className="adm-select" value={category} onChange={e => setCategory(e.target.value)}>
            <option value="">All categories ({rows.length})</option>
            {inCategory.map(([name, n]) => <option key={name} value={name}>{name} ({n})</option>)}
          </select>
        </label>
        <label className="adm-filter-label">
          <span>Show</span>
          <select className="adm-select" value={status} onChange={e => setStatus(e.target.value as GalleryStatus)}>
            <option value="all">All photos</option>
            <option value="shown">On the website</option>
            <option value="hidden">Hidden photos</option>
            <option value="off">Product disabled or deleted</option>
          </select>
        </label>
        {narrowed && <button className="adm-btn adm-btn-ghost" type="button" onClick={clear}>Clear filters</button>}
      </div>

      <div className="adm-card">
        <div className="adm-card-head">
          <h2>{narrowed ? `${matching.length} of ${rows.length} photos` : `${rows.length} photos`}</h2>
        </div>
        <p className="adm-muted adm-card-sub">Shown on the website's Photos page. The price text is optional; leave it empty to show no price.</p>
        {rows.length === 0 && <p className="adm-muted">No photos yet. The Photos page will be empty after you publish.</p>}
        {rows.length > 0 && matching.length === 0 && (
          <div className="adm-empty">
            <h2>No photos match these filters</h2>
            <button className="adm-btn" type="button" onClick={clear}>Clear filters</button>
          </div>
        )}
        {matching.slice(0, limit).map(r => {
          const product = byId.get(r.productId);
          const images = productImages(r.productId);
          // The gallery keeps names without their extension.
          const img = images.find(im => webp(im) === webp(r.image)) ?? (r.image || images[0]);
          return (
            <div key={r.key} className="adm-item adm-gallery-row">
              {img ? <img src={webp(img)} alt="" loading="lazy" className="adm-imgpick-thumb" /> : <span className="adm-imgpick-empty">—</span>}
              <div className="adm-gallery-picks">
                {picking === r.key || !r.productId ? (
                  <select
                    className="adm-select adm-input"
                    aria-label="Product"
                    value={r.productId}
                    onChange={e => {
                      const productId = Number(e.target.value);
                      patch(r.key, { productId, image: productImages(productId)[0] || "", priceText: suggestedPrice(productId) });
                      setPicking(null);
                    }}
                  >
                    <option value={0}>Choose a product…</option>
                    {grouped.map(([name, products]) => (
                      <optgroup key={name} label={name}>
                        {products.map(p => <option key={p.id} value={p.id}>{p.name}{p.hidden ? " (disabled)" : ""}</option>)}
                      </optgroup>
                    ))}
                  </select>
                ) : (
                  <div>
                    <b>{product?.name ?? "This product was deleted"}</b>
                    <div className="adm-muted adm-small">
                      {product?.category}
                      {product?.hidden && <> · <span className="is-warn">product disabled, so not on the website</span></>}
                      {" · "}
                      <button type="button" className="adm-linklike" onClick={() => setPicking(r.key)}>Change product</button>
                    </div>
                  </div>
                )}
                {images.length > 1 && (
                  <div className="adm-pic-choice" role="group" aria-label="Which picture">
                    {images.map((im, i) => (
                      <button key={im} type="button" className={im === img ? "on" : ""} aria-pressed={im === img} aria-label={`Picture ${i + 1}`} onClick={() => patch(r.key, { image: im })}>
                        <img src={webp(im)} alt="" loading="lazy" />
                      </button>
                    ))}
                  </div>
                )}
              </div>
              <input className="adm-input" placeholder="Price text" aria-label="Price text" value={r.priceText} onChange={e => patch(r.key, { priceText: e.target.value })} maxLength={120} />
              <label className="adm-check" title="Show on the website">
                <input type="checkbox" checked={r.visible} onChange={e => patch(r.key, { visible: e.target.checked })} />
                Show
              </label>
              <button type="button" className="adm-btn adm-btn-danger adm-btn-sm" aria-label="Remove photo" title="Remove from the gallery" onClick={() => { setRows(rs => rs.filter(x => x.key !== r.key)); setDirty(true); }}>✕</button>
            </div>
          );
        })}
        {matching.length > limit && (
          <p className="adm-more">
            <button type="button" className="adm-btn adm-btn-ghost" onClick={() => setLimit(n => n + GALLERY_STEP)}>
              Show more ({matching.length - limit} left)
            </button>
          </p>
        )}
      </div>
    </>
  );
}
