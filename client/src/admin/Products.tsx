import { useEffect, useRef, useState, type FormEvent } from "react";
import { Link, useLocation, useSearch } from "wouter";
import { trpc } from "@/lib/trpc";

type Visibility = "all" | "live" | "hidden";

/** Same filename → /images/*.webp mapping the public catalogue uses. */
const imgUrl = (name: string) =>
  name ? `/images/${name.replace(/\.[^.]+$/, "").trim()}.webp` : "";

const VIS_LABEL: Record<Visibility, string> = { all: "All", live: "On site", hidden: "Hidden" };
const VISITABS: Visibility[] = ["all", "live", "hidden"];

const dateFmt = new Intl.DateTimeFormat("en-IN", { day: "numeric", month: "short", year: "numeric" });

function useFilters() {
  const search = useSearch();
  const [, navigate] = useLocation();
  const p = new URLSearchParams(search);
  const visibility = (VISITABS as string[]).includes(p.get("vis") || "")
    ? (p.get("vis") as Visibility)
    : "all";
  const categoryId = Number(p.get("cat")) || undefined;
  const q = p.get("q") || "";
  const page = Math.max(1, Number(p.get("page")) || 1);
  function set(next: Partial<{ vis: Visibility; cat: number | undefined; q: string; page: number }>) {
    const merged = { vis: visibility, cat: categoryId, q, page: 1, ...next };
    const out = new URLSearchParams();
    if (merged.vis !== "all") out.set("vis", merged.vis);
    if (merged.cat) out.set("cat", String(merged.cat));
    if (merged.q) out.set("q", merged.q);
    if (merged.page > 1) out.set("page", String(merged.page));
    const qs = out.toString();
    navigate(`/admin/products${qs ? `?${qs}` : ""}`);
  }
  return { visibility, categoryId, q, page, set };
}

export function ProductList() {
  const { visibility, categoryId, q, page, set } = useFilters();
  const [text, setText] = useState(q);
  useEffect(() => setText(q), [q]);
  const me = trpc.auth.me.useQuery();
  const isAdmin = me.data?.role === "admin";
  const cats = trpc.products.categories.useQuery();
  const counts = trpc.products.counts.useQuery();
  const list = trpc.products.list.useQuery(
    { visibility, categoryId, q: q || undefined, page },
    { placeholderData: prev => prev }
  );
  const publish = trpc.products.publish.useMutation();
  const create = trpc.products.create.useMutation();
  const [, navigate] = useLocation();
  const [notice, setNotice] = useState("");
  const data = list.data;
  const pages = data ? Math.max(1, Math.ceil(data.total / data.pageSize)) : 1;
  const c = counts.data;

  function onSearch(e: FormEvent) {
    e.preventDefault();
    set({ q: text.trim() });
  }

  function newProduct() {
    const first = cats.data?.[0];
    if (!first) return;
    create.mutate(
      {
        name: "New product",
        categoryId: first.id,
        price: "",
        unit: "",
        url: "",
        brochure: "",
        mainImage: "",
        specs: [],
        description: [],
        additional: [],
        images: [],
        youtube: [],
        extraTables: [],
        hidden: false,
      },
      { onSuccess: d => navigate(`/admin/products/${d.id}`) }
    );
  }

  return (
    <>
      <div className="adm-head">
        <div>
          <h1>Products</h1>
          <p className="adm-muted">
            {data ? `${data.total} product${data.total === 1 ? "" : "s"}` : "Loading…"}
            {notice && <span className="adm-ok adm-inline">{notice}</span>}
          </p>
        </div>
        <div className="adm-head-actions">
          {isAdmin && (
            <button
              className="adm-btn"
              type="button"
              disabled={publish.isPending}
              onClick={() =>
                publish.mutate(undefined, {
                  onSuccess: d => setNotice(`Published ${d.products} products — the site has been rebuilt.`),
                })
              }
            >
              {publish.isPending ? "Publishing…" : "Publish changes"}
            </button>
          )}
          <button className="adm-btn adm-btn-ghost" type="button" disabled={create.isPending || !cats.data?.length} onClick={newProduct}>
            {create.isPending ? "Creating…" : "New product"}
          </button>
        </div>
      </div>
      {publish.error && <p className="adm-error">{publish.error.message}</p>}
      {create.error && <p className="adm-error">{create.error.message}</p>}
      {publish.isPending && (
        <p className="adm-muted">Rebuilding the catalogue files and static pages — this can take a minute.</p>
      )}

      <div className="adm-tabs" role="tablist">
        {VISITABS.map(v => (
          <button key={v} type="button" role="tab" aria-selected={visibility === v} className={visibility === v ? "on" : ""} onClick={() => set({ vis: v })}>
            {VIS_LABEL[v]}
            {c && <span>{c[v]}</span>}
          </button>
        ))}
      </div>

      <div className="adm-filters">
        <form onSubmit={onSearch} className="adm-search">
          <input className="adm-input" type="search" placeholder="Search product name" value={text} onChange={e => setText(e.target.value)} />
          <button className="adm-btn" type="submit">Search</button>
        </form>
        <select
          className="adm-select"
          value={categoryId ?? ""}
          onChange={e => set({ cat: Number(e.target.value) || undefined })}
          aria-label="Category"
        >
          <option value="">All categories</option>
          {cats.data?.map(cat => (
            <option key={cat.id} value={cat.id}>{cat.name}</option>
          ))}
        </select>
      </div>

      {list.isError && <p className="adm-error">{list.error.message}</p>}
      {data && data.rows.length === 0 && (
        <div className="adm-card adm-empty">
          <h2>No products match these filters</h2>
          <p>Try a different search or category.</p>
        </div>
      )}

      {data && data.rows.length > 0 && (
        <div className="adm-list adm-prod-list" aria-busy={list.isFetching}>
          {data.rows.map(p => {
            const thumb = p.mainImage || p.images?.[0] || "";
            return (
              <Link key={p.id} href={`/admin/products/${p.id}`} className={`adm-row adm-prod-row${p.hidden ? " is-hidden" : ""}`}>
                <div className="adm-prod-thumb">
                  {thumb ? <img src={imgUrl(thumb)} alt="" loading="lazy" onError={e => ((e.target as HTMLImageElement).style.display = "none")} /> : <span />}
                </div>
                <div className="adm-row-main">
                  <div className="adm-row-top">
                    <b>{p.name}</b>
                    {p.hidden && <span className="adm-badge k-hidden">Hidden</span>}
                  </div>
                  <div className="adm-row-about">{p.categoryName}</div>
                  <div className="adm-row-contact">
                    {[p.price ? `Rs ${p.price}${p.unit ? ` / ${p.unit}` : ""}` : "No price", `#${p.id}`].join(" · ")}
                  </div>
                </div>
                <div className="adm-row-side">
                  <time>{dateFmt.format(new Date(p.updatedAt))}</time>
                </div>
              </Link>
            );
          })}
        </div>
      )}

      {data && pages > 1 && (
        <div className="adm-pager">
          <button className="adm-btn adm-btn-ghost" type="button" disabled={page <= 1} onClick={() => set({ page: page - 1 })}>Previous</button>
          <span>Page {page} of {pages} · {data.total} products</span>
          <button className="adm-btn adm-btn-ghost" type="button" disabled={page >= pages} onClick={() => set({ page: page + 1 })}>Next</button>
        </div>
      )}
    </>
  );
}

// --- Edit page ---

type Spec = [string, string];
type Form = {
  name: string;
  categoryId: number;
  price: string;
  unit: string;
  url: string;
  brochure: string;
  mainImage: string;
  hidden: boolean;
  specs: Spec[];
  description: string[];
  additional: string[];
  images: string[];
  youtube: string[];
  extraTables: string[][][];
};

const EMPTY_FORM: Form = {
  name: "",
  categoryId: 0,
  price: "",
  unit: "",
  url: "",
  brochure: "",
  mainImage: "",
  hidden: false,
  specs: [],
  description: [],
  additional: [],
  images: [],
  youtube: [],
  extraTables: [],
};

const toForm = (p: {
  name: string;
  categoryId: number;
  price: string | null;
  unit: string | null;
  url: string | null;
  brochure: string | null;
  mainImage: string | null;
  hidden: boolean;
  specs: Spec[];
  description: string[];
  additional: string[];
  images: string[];
  youtube: string[];
  extraTables: string[][][];
}): Form => ({
  name: p.name,
  categoryId: p.categoryId,
  price: p.price ?? "",
  unit: p.unit ?? "",
  url: p.url ?? "",
  brochure: p.brochure ?? "",
  mainImage: p.mainImage ?? "",
  hidden: p.hidden,
  specs: p.specs ?? [],
  description: p.description ?? [],
  additional: p.additional ?? [],
  images: p.images ?? [],
  youtube: p.youtube ?? [],
  extraTables: p.extraTables ?? [],
});

const lines = (arr: string[]) => arr.join("\n");
const toLines = (text: string) => text.split("\n").map(s => s.trim()).filter(Boolean);

function Field({ label, children, hint }: { label: string; children: React.ReactNode; hint?: string }) {
  return (
    <label className="adm-field">
      <span>{label}</span>
      {children}
      {hint && <small className="adm-hint">{hint}</small>}
    </label>
  );
}

export function ProductEdit({ id }: { id: string }) {
  const isNew = id === "new";
  const dbId = Number(id);
  const [, navigate] = useLocation();
  const me = trpc.auth.me.useQuery();
  const isAdmin = me.data?.role === "admin";
  const cats = trpc.products.categories.useQuery();
  const q = trpc.products.get.useQuery({ id: dbId }, { enabled: !isNew && Number.isInteger(dbId) && dbId > 0, retry: false });
  const utils = trpc.useUtils();

  const [form, setForm] = useState<Form>(EMPTY_FORM);
  const [descText, setDescText] = useState("");
  const [addText, setAddText] = useState("");
  const [ytText, setYtText] = useState("");
  const [saved, setSaved] = useState(false);
  const [uploading, setUploading] = useState(false);
  const fileRef = useRef<HTMLInputElement>(null);
  const loadedKey = useRef<string | null>(null);

  useEffect(() => {
    if (!q.data) return;
    const key = `${q.data.id}:${String(q.data.updatedAt)}`;
    if (loadedKey.current === key) return;
    loadedKey.current = key;
    const f = toForm(q.data);
    setForm(f);
    setDescText(lines(f.description));
    setAddText(lines(f.additional));
    setYtText(lines(f.youtube));
  }, [q.data]);

  const update = trpc.products.update.useMutation({
    onSuccess: () => {
      utils.products.list.invalidate();
      utils.products.counts.invalidate();
      setSaved(true);
    },
  });
  const create = trpc.products.create.useMutation({
    onSuccess: d => navigate(`/admin/products/${d.id}`, { replace: true }),
  });
  const remove = trpc.products.remove.useMutation({
    onSuccess: () => {
      utils.products.list.invalidate();
      utils.products.counts.invalidate();
      navigate("/admin/products");
    },
  });

  if (!isNew && q.isLoading) return <p className="adm-muted">Loading…</p>;
  if (!isNew && !q.data) {
    return (
      <>
        <p className="adm-error">{q.error?.message || "Product not found."}</p>
        <Link href="/admin/products">Back to products</Link>
      </>
    );
  }

  const set = <K extends keyof Form>(k: K, v: Form[K]) => {
    setSaved(false);
    setForm(f => ({ ...f, [k]: v }));
  };

  function payload() {
    return {
      name: form.name.trim(),
      categoryId: form.categoryId,
      price: form.price.trim(),
      unit: form.unit.trim(),
      url: form.url.trim(),
      brochure: form.brochure.trim(),
      mainImage: form.mainImage,
      hidden: form.hidden,
      specs: form.specs.filter(([k, v]) => k.trim() && v.trim()) as Spec[],
      description: toLines(descText),
      additional: toLines(addText),
      images: form.images,
      youtube: toLines(ytText),
      extraTables: form.extraTables,
    };
  }

  function onSave(e: FormEvent) {
    e.preventDefault();
    const data = payload();
    if (!data.name || !data.categoryId) return;
    if (isNew) create.mutate(data);
    else update.mutate({ id: dbId, ...data });
  }

  function onDelete() {
    if (window.confirm(`Delete "${form.name}"? This cannot be undone.`)) remove.mutate({ id: dbId });
  }

  async function onUpload(file: File) {
    if (isNew) return;
    setUploading(true);
    try {
      const fd = new FormData();
      fd.append("image", file);
      const r = await fetch(`/api/admin/products/${dbId}/images`, { method: "POST", body: fd, credentials: "include" });
      const data = await r.json().catch(() => ({}));
      if (r.ok && data.ok) {
        setSaved(false);
        setForm(f => ({
          ...f,
          images: [...f.images, data.name],
          mainImage: f.mainImage || data.name,
        }));
      } else {
        window.alert(data.message || "The image could not be uploaded.");
      }
    } catch {
      window.alert("The image could not be uploaded. Try again.");
    } finally {
      setUploading(false);
      if (fileRef.current) fileRef.current.value = "";
    }
  }

  const move = (i: number, dir: -1 | 1) => {
    const j = i + dir;
    if (j < 0 || j >= form.images.length) return;
    const images = [...form.images];
    [images[i], images[j]] = [images[j], images[i]];
    set("images", images);
  };

  const busy = update.isPending || create.isPending;
  const err = update.error || create.error || remove.error;

  return (
    <>
      <Link href="/admin/products" className="adm-back">← All products</Link>
      <div className="adm-head">
        <div>
          <h1>{isNew ? "New product" : form.name || "Product"}</h1>
          <p className="adm-muted">
            {isNew ? "Fill in the details and save to continue." : `#${dbId} · changes go live after Publish changes`}
            {saved && <span className="adm-ok adm-inline">Saved.</span>}
          </p>
        </div>
      </div>
      {err && <p className="adm-error">{err.message}</p>}
      {remove.isPending && <p className="adm-muted">Deleting…</p>}

      <form onSubmit={onSave} className="adm-prod-form">
        <section className="adm-card">
          <h2>Basics</h2>
          <div className="adm-form-grid">
            <Field label="Product name">
              <input className="adm-input" value={form.name} onChange={e => set("name", e.target.value)} required maxLength={300} />
            </Field>
            <Field label="Category">
              <select className="adm-select adm-input" value={form.categoryId || ""} onChange={e => set("categoryId", Number(e.target.value))} required>
                <option value="" disabled>Choose a category</option>
                {cats.data?.map(c => (
                  <option key={c.id} value={c.id}>{c.name}</option>
                ))}
              </select>
            </Field>
            <Field label="Price (as shown, e.g. 4,850)" hint="Leave empty for “Ask for Price”">
              <input className="adm-input" value={form.price} onChange={e => set("price", e.target.value)} maxLength={40} />
            </Field>
            <Field label="Unit (e.g. Kit, Piece)">
              <input className="adm-input" value={form.unit} onChange={e => set("unit", e.target.value)} maxLength={40} />
            </Field>
            <Field label="Brochure link" hint="External PDF URL">
              <input className="adm-input" value={form.brochure} onChange={e => set("brochure", e.target.value)} maxLength={500} />
            </Field>
            <Field label="Source URL" hint="Original catalogue page">
              <input className="adm-input" value={form.url} onChange={e => set("url", e.target.value)} maxLength={500} />
            </Field>
          </div>
          <label className="adm-check">
            <input type="checkbox" checked={form.hidden} onChange={e => set("hidden", e.target.checked)} />
            Hide this product from the site (kept in the database)
          </label>
        </section>

        <section className="adm-card">
          <h2>Pictures</h2>
          <p className="adm-muted adm-card-sub">
            The first picture is not special — mark one as main. New uploads are resized to WebP automatically.
          </p>
          {isNew && <p className="adm-hint">Save the product first, then come back to upload pictures.</p>}
          <div className="adm-img-grid">
            {form.images.map((img, i) => (
              <div key={img + i} className={`adm-img-cell${form.mainImage === img ? " is-main" : ""}`}>
                <div className="adm-img-view">
                  <img src={imgUrl(img)} alt="" loading="lazy" onError={e => ((e.target as HTMLImageElement).style.display = "none")} />
                  {form.mainImage === img && <span className="adm-img-main">Main</span>}
                </div>
                <div className="adm-img-name" title={img}>{img}</div>
                <div className="adm-img-btns">
                  <button type="button" onClick={() => move(i, -1)} disabled={i === 0} aria-label="Move earlier">↑</button>
                  <button type="button" onClick={() => move(i, 1)} disabled={i === form.images.length - 1} aria-label="Move later">↓</button>
                  <button
                    type="button"
                    onClick={() => set("mainImage", form.mainImage === img ? "" : img)}
                    aria-label="Set as main image"
                  >
                    {form.mainImage === img ? "★" : "☆"}
                  </button>
                  <button
                    type="button"
                    onClick={() => {
                      const images = form.images.filter((_, j) => j !== i);
                      set("images", images);
                      if (form.mainImage === img) set("mainImage", images[0] || "");
                    }}
                    aria-label="Remove image"
                  >
                    ✕
                  </button>
                </div>
              </div>
            ))}
            {!isNew && (
              <>
                <button type="button" className="adm-img-add" onClick={() => fileRef.current?.click()} disabled={uploading}>
                  {uploading ? "Uploading…" : "+ Upload image"}
                </button>
                <input
                  ref={fileRef}
                  type="file"
                  accept=".jpg,.jpeg,.png,.webp,.gif,.bmp,.tif,.tiff"
                  hidden
                  onChange={e => {
                    const f = e.target.files?.[0];
                    if (f) void onUpload(f);
                  }}
                />
              </>
            )}
          </div>
        </section>

        <section className="adm-card">
          <h2>Specifications</h2>
          <div className="adm-spec-rows">
            {form.specs.map(([k, v], i) => (
              <div className="adm-spec-row" key={i}>
                <input className="adm-input" placeholder="Specification" value={k} maxLength={300}
                  onChange={e => set("specs", form.specs.map((s, j) => (j === i ? [e.target.value, s[1]] : s)))} />
                <input className="adm-input" placeholder="Value" value={v} maxLength={2000}
                  onChange={e => set("specs", form.specs.map((s, j) => (j === i ? [s[0], e.target.value] : s)))} />
                <button type="button" className="adm-icon-btn" onClick={() => set("specs", form.specs.filter((_, j) => j !== i))} aria-label="Remove row">✕</button>
              </div>
            ))}
          </div>
          <button type="button" className="adm-btn adm-btn-ghost adm-btn-sm" onClick={() => set("specs", [...form.specs, ["", ""]])}>
            + Add specification
          </button>
        </section>

        <section className="adm-card">
          <h2>Description &amp; details</h2>
          <Field label="Description" hint="One paragraph per line">
            <textarea className="adm-textarea" rows={5} value={descText} onChange={e => setDescText(e.target.value)} />
          </Field>
          <Field label="Additional information" hint="One line per item">
            <textarea className="adm-textarea" rows={4} value={addText} onChange={e => setAddText(e.target.value)} />
          </Field>
          <Field label="YouTube videos" hint="One video ID per line (e.g. MgNicWbANkA)">
            <textarea className="adm-textarea" rows={3} value={ytText} onChange={e => setYtText(e.target.value)} />
          </Field>
          {form.extraTables.length > 0 && (
            <p className="adm-hint">This product also has {form.extraTables.length} extra table{form.extraTables.length === 1 ? "" : "s"} from the original catalogue. They are kept as imported and are not editable here.</p>
          )}
        </section>

        <div className="adm-form-actions">
          <button className="adm-btn" type="submit" disabled={busy || !form.name.trim() || !form.categoryId}>
            {busy ? "Saving…" : isNew ? "Create product" : "Save changes"}
          </button>
          <Link className="adm-btn adm-btn-ghost" href="/admin/products">Cancel</Link>
          {!isNew && isAdmin && (
            <button className="adm-btn adm-btn-danger" type="button" disabled={remove.isPending} onClick={onDelete}>
              Delete product
            </button>
          )}
        </div>
      </form>
    </>
  );
}
