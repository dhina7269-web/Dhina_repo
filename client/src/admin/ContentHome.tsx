import { useEffect, useMemo, useState, type FormEvent } from "react";
import { Link } from "wouter";
import { trpc } from "@/lib/trpc";
import { useUi } from "./ui";
import { Field, ImagePicker, OrderButtons, PageHead, useOrder } from "./Content";

type Slide = {
  id: number; image: string | null; tone: string; position: string | null;
  title: string; em: string; subtitle: string; active: boolean;
  sortOrder: number; createdAt: Date; updatedAt: Date;
};

const slideEmpty = { image: "", tone: "dark" as "dark" | "light", position: "", title: "", em: "", subtitle: "", active: true };

function SlidesCard() {
  const utils = trpc.useUtils();
  const { toast, confirm } = useUi();
  const list = trpc.content.hero.list.useQuery();
  const onError = (e: { message: string }) => toast(e.message, "error");
  const create = trpc.content.hero.create.useMutation({ onError });
  const update = trpc.content.hero.update.useMutation({ onError });
  const remove = trpc.content.hero.remove.useMutation({ onError });
  const reorder = trpc.content.hero.reorder.useMutation({ onError });
  const refresh = () => void utils.content.hero.list.invalidate();

  const [editing, setEditing] = useState<number | null>(null);
  const [form, setForm] = useState(slideEmpty);
  const [newForm, setNewForm] = useState(slideEmpty);
  const ids = useMemo(() => list.data?.map(s => s.id) ?? [], [list.data]);
  const { order, changed, move } = useOrder(ids);
  const byId = new Map((list.data ?? []).map(s => [s.id, s]));
  const rows = order.map(id => byId.get(id)).filter((s): s is Slide => Boolean(s));

  const payload = (f: typeof slideEmpty) => ({
    image: f.image || null,
    tone: f.tone,
    position: f.position.trim() || undefined,
    title: f.title.trim(),
    em: f.em.trim() || undefined,
    subtitle: f.subtitle.trim() || undefined,
    active: f.active,
  });

  const slideForm = (f: typeof slideEmpty, set: (v: typeof slideEmpty) => void, onSubmit: (e: FormEvent) => void, submitLabel: string, pending: boolean, onCancel?: () => void) => (
    <form onSubmit={onSubmit}>
      <div className="adm-form-grid">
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
      <div>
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
    const ok = await confirm({ title: "Delete this slide?", confirmLabel: "Delete", danger: true });
    if (ok) remove.mutate({ id: s.id }, { onSuccess: refresh });
  }

  if (list.isLoading) return <p className="adm-muted">Loading…</p>;
  if (list.error) return <p className="adm-error">{list.error.message}</p>;

  return (
    <div className="adm-card">
      <h2>Hero slides ({rows.filter(s => s.active).length} shown)</h2>
      <p className="adm-muted adm-card-sub">The rotating banner at the top of the home page.</p>
      <form onSubmit={onNew} style={{ marginBottom: 16 }}>
        {slideForm(newForm, setNewForm, onNew, "Add slide", create.isPending)}
      </form>
      {changed && (
        <p>
          <button className="adm-btn adm-btn-ghost adm-btn-sm" type="button" onClick={() => reorder.mutate({ ids }, { onSuccess: () => { refresh(); toast("Order saved."); } })} disabled={reorder.isPending}>
            {reorder.isPending ? "Saving…" : "Save slide order"}
          </button>
        </p>
      )}
      {rows.length === 0 ? (
        <p className="adm-muted">No slides — the hero shows its default image.</p>
      ) : (
        rows.map((s, i) => (
          <div key={s.id} className="adm-row" style={{ display: "flex", gap: 12, alignItems: "flex-start", padding: "10px 0", borderTop: "1px solid #eef1f5" }}>
            <div style={{ flex: "0 0 auto" }}>
              {editing !== s.id && <OrderButtons i={i} n={rows.length} onMove={d => move(i, d)} disabled={changed} />}
            </div>
            {s.image ? (
              <img src={`/images/${s.image}`} alt="" style={{ width: 96, height: 54, objectFit: "cover", borderRadius: 6, flex: "0 0 auto" }} />
            ) : (
              <span className="adm-imgpick-empty" style={{ width: 96, height: 54, display: "grid", placeItems: "center", borderRadius: 6, background: "#f2f4f7" }}>No image</span>
            )}
            <div style={{ flex: 1, minWidth: 0 }}>
              {editing === s.id ? (
                slideForm(form, setForm, onSave, "Save slide", update.isPending, () => setEditing(null))
              ) : (
                <>
                  <b>{s.title}{s.em ? <i> {s.em}</i> : null}</b>{" "}
                  {!s.active && <span className="adm-muted adm-small">(hidden)</span>}
                  <div className="adm-muted adm-small">{s.subtitle}</div>
                  <div className="adm-muted adm-small">{s.tone} text{s.position ? ` · focus ${s.position}` : ""}</div>
                  <div style={{ marginTop: 6 }}>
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

function FeaturedCard() {
  const utils = trpc.useUtils();
  const { toast } = useUi();
  const list = trpc.content.home.featured.useQuery();
  const options = trpc.content.productOptions.useQuery();
  const setFeatured = trpc.content.home.setFeatured.useMutation({
    onSuccess: () => { void utils.content.home.featured.invalidate(); toast("Featured products saved."); },
    onError: e => toast(e.message, "error"),
  });

  const [ids, setIds] = useState<number[]>([]);
  const [pick, setPick] = useState(0);
  const saved = useMemo(() => (list.data ?? []).map(r => r.productId), [list.data]);
  useEffect(() => setIds(saved), [saved.join(",")]); // eslint-disable-line react-hooks/exhaustive-deps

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
      <h2>Featured products on the home page</h2>
      <p className="adm-muted adm-card-sub">The shelf under the hero. Order matters; each item links to its product page.</p>
      {ids.length === 0 ? <p className="adm-muted">No products featured.</p> : (
        <ol style={{ margin: "8px 0", paddingLeft: 22 }}>
          {ids.map((id, i) => (
            <li key={id} style={{ display: "flex", gap: 8, alignItems: "center", padding: "3px 0" }}>
              <OrderButtons i={i} n={ids.length} onMove={d => move(i, d)} />
              <span style={{ flex: 1 }}>{name(id)}</span>
              <button type="button" className="adm-btn adm-btn-ghost adm-btn-sm" onClick={() => setIds(ids.filter(x => x !== id))}>Remove</button>
            </li>
          ))}
        </ol>
      )}
      <div style={{ display: "flex", gap: 8, alignItems: "center", flexWrap: "wrap" }}>
        <select className="adm-select adm-input" style={{ maxWidth: 420 }} value={pick} onChange={e => setPick(Number(e.target.value))}>
          <option value={0}>Choose a product…</option>
          {available.map(p => (
            <option key={p.id} value={p.id}>{p.name}{p.hidden ? " (hidden)" : ""}</option>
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
        {ids.join(",") !== saved.join(",") && (
          <button
            type="button"
            className="adm-btn adm-btn-sm"
            disabled={setFeatured.isPending}
            onClick={() => setFeatured.mutate({ productIds: ids })}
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

// ------------------------------------------------------------ image slots

function SlotsCard() {
  const utils = trpc.useUtils();
  const { toast } = useUi();
  const list = trpc.content.home.slots.useQuery();
  const setSlot = trpc.content.home.setSlotImage.useMutation({
    onSuccess: () => { void utils.content.home.slots.invalidate(); toast("Image saved."); },
    onError: e => toast(e.message, "error"),
  });
  const [local, setLocal] = useState<Record<string, string>>({});
  useEffect(() => {
    if (!list.data) return;
    setLocal(Object.fromEntries(list.data.map(s => [s.key, s.image || ""])));
  }, [list.data]);

  if (list.isLoading) return <p className="adm-muted">Loading…</p>;
  if (list.error) return <p className="adm-error">{list.error.message}</p>;

  return (
    <div className="adm-card">
      <h2>Home page images</h2>
      <p className="adm-muted adm-card-sub">The photo slots inside the home page sections. Wide photos work best.</p>
      <div style={{ display: "grid", gap: 16 }}>
        {(list.data ?? []).map(({ key, slot }) => {
          const meta = slot as { title?: string; badge?: string; recommendedSize?: string };
          const value = local[key] ?? "";
          const dirty = value !== ((list.data ?? []).find(s => s.key === key)?.image || "");
          return (
            <div key={key} style={{ display: "flex", gap: 16, alignItems: "flex-start", flexWrap: "wrap" }}>
              <div style={{ flex: "1 1 260px", minWidth: 0 }}>
                <b>{meta.title || key}</b>
                {meta.badge && <div className="adm-muted adm-small">{meta.badge}</div>}
                {meta.recommendedSize && <div className="adm-muted adm-small">Recommended: {meta.recommendedSize}</div>}
                <div style={{ marginTop: 8 }}>
                  <ImagePicker value={value} onChange={name => setLocal(l => ({ ...l, [key]: name }))} />
                </div>
              </div>
              {dirty && (
                <button
                  type="button"
                  className="adm-btn adm-btn-sm"
                  disabled={setSlot.isPending}
                  onClick={() => setSlot.mutate({ key, image: value || null })}
                >
                  {setSlot.isPending ? "Saving…" : "Save"}
                </button>
              )}
            </div>
          );
        })}
      </div>
    </div>
  );
}

export function ContentHome() {
  return (
    <>
      <Link href="/admin/content" className="adm-back">← Site content</Link>
      <PageHead title="Home page" />
      <SlidesCard />
      <FeaturedCard />
      <SlotsCard />
    </>
  );
}

// ---------------------------------------------------------------- gallery

type GalleryRow = {
  id: number; productId: number; image: string; priceText: string | null; visible: boolean;
  position: number; createdAt: Date; updatedAt: Date;
  product: {
    id: number; name: string; price: string | null; unit: string | null;
    images: string[]; mainImage: string | null; hidden: boolean;
  } | null;
};

export function ContentGallery() {
  const utils = trpc.useUtils();
  const { toast } = useUi();
  const list = trpc.content.gallery.list.useQuery();
  const options = trpc.content.productOptions.useQuery();
  const setAll = trpc.content.gallery.set.useMutation({
    onSuccess: () => { void utils.content.gallery.list.invalidate(); setDirty(false); toast("Gallery saved."); },
    onError: e => toast(e.message, "error"),
  });

  type Row = { productId: number; image: string; priceText: string; visible: boolean; key: number };
  const [rows, setRows] = useState<Row[]>([]);
  const [dirty, setDirty] = useState(false);
  const nextKey = useMemo(() => ({ v: 0 }), []);
  const byId = new Map((options.data ?? []).map(p => [p.id, p]));
  const savedRows = useMemo(
    () => (list.data ?? []).map(g => ({ productId: g.productId, image: g.image, priceText: g.priceText || "", visible: g.visible })),
    [list.data]
  );
  const savedKey = JSON.stringify(savedRows);

  useEffect(() => {
    if (!list.data) return;
    setRows(list.data.map(g => ({ productId: g.productId, image: g.image, priceText: g.priceText || "", visible: g.visible, key: g.id })));
    setDirty(false);
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [list.data, savedKey]);

  const [filter, setFilter] = useState("");
  const productChoices = useMemo(() => {
    const f = filter.trim().toLowerCase();
    return (options.data ?? []).filter(p => !f || p.name.toLowerCase().includes(f));
  }, [options.data, filter]);

  function patch(i: number, part: Partial<Row>) {
    setRows(rs => rs.map((r, j) => (j === i ? { ...r, ...part } : r)));
    setDirty(true);
  }

  function productImages(productId: number) {
    const p = byId.get(productId);
    return p?.images?.length ? p.images : p?.mainImage ? [p.mainImage] : [];
  }

  if (list.isLoading || options.isLoading) return <p className="adm-muted">Loading…</p>;
  if (list.error) return <p className="adm-error">{list.error.message}</p>;

  const suggestedPrice = (productId: number) => {
    const p = byId.get(productId);
    if (!p?.price) return "";
    return `Rs ${p.price}${p.unit ? ` / ${p.unit}` : ""}`;
  };

  return (
    <>
      <Link href="/admin/content" className="adm-back">← Site content</Link>
      <PageHead title="Photo gallery">
        {dirty && (
          <button
            className="adm-btn adm-btn-sm"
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
            {setAll.isPending ? "Saving…" : `Save gallery (${rows.length} photos)`}
          </button>
        )}
      </PageHead>
      <div className="adm-card">
        <p className="adm-muted adm-card-sub">
          Photos shown on the site’s Photos page, grouped by product. Pick a product, then one of its pictures; the price text is optional (leave empty to hide it).
        </p>
        <input className="adm-input" style={{ maxWidth: 320, marginBottom: 10 }} placeholder="Filter products…" value={filter} onChange={e => setFilter(e.target.value)} />
        {rows.length === 0 && <p className="adm-muted">No photos yet — the page will be empty after publish.</p>}
        <div style={{ display: "grid", gap: 10 }}>
          {rows.map((r, i) => {
            const images = productImages(r.productId);
            const img = images.find(im => im === r.image) ? r.image : images[0] || r.image;
            return (
              <div key={r.key} style={{ display: "flex", gap: 10, alignItems: "center", flexWrap: "wrap", padding: "8px 0", borderTop: "1px solid #eef1f5" }}>
                {img ? (
                  <img src={`/images/${img.replace(/\.[^.]+$/, "")}.webp`} alt="" style={{ width: 72, height: 72, objectFit: "cover", borderRadius: 6, flex: "0 0 auto" }} />
                ) : (
                  <span className="adm-imgpick-empty" style={{ width: 72, height: 72, display: "grid", placeItems: "center", borderRadius: 6, background: "#f2f4f7", flex: "0 0 auto" }}>—</span>
                )}
                <div style={{ flex: "1 1 220px", minWidth: 0, display: "grid", gap: 6 }}>
                  <select
                    className="adm-select adm-input"
                    value={r.productId}
                    onChange={e => {
                      const productId = Number(e.target.value);
                      const imgs = productImages(productId);
                      patch(i, { productId, image: imgs[0] || "", priceText: r.priceText || suggestedPrice(productId) });
                    }}
                  >
                    <option value={0}>Choose product…</option>
                    {productChoices.map(p => (
                      <option key={p.id} value={p.id}>{p.name}{p.hidden ? " (hidden)" : ""}</option>
                    ))}
                  </select>
                  {images.length > 0 && (
                    <select className="adm-select adm-input" value={img} onChange={e => patch(i, { image: e.target.value })}>
                      {images.map(im => <option key={im} value={im}>{im}</option>)}
                    </select>
                  )}
                </div>
                <input
                  className="adm-input"
                  style={{ maxWidth: 160 }}
                  placeholder="Price text"
                  value={r.priceText}
                  onChange={e => patch(i, { priceText: e.target.value })}
                  maxLength={120}
                />
                <label className="adm-check" title="Show on the site">
                  <input type="checkbox" checked={r.visible} onChange={e => patch(i, { visible: e.target.checked })} />
                  Show
                </label>
                <button type="button" className="adm-btn adm-btn-danger adm-btn-sm" onClick={() => { setRows(rs => rs.filter((_, j) => j !== i)); setDirty(true); }}>✕</button>
              </div>
            );
          })}
        </div>
        <div style={{ marginTop: 12 }}>
          <button
            type="button"
            className="adm-btn adm-btn-ghost adm-btn-sm"
            onClick={() => {
              setRows(rs => [...rs, { productId: 0, image: "", priceText: "", visible: true, key: ++nextKey.v }]);
              setDirty(true);
            }}
          >
            + Add photo
          </button>
        </div>
      </div>
    </>
  );
}
