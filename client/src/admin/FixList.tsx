import { useMemo, useState, type FormEvent } from "react";
import { Link, useLocation, useSearch } from "wouter";
import { trpc, type RouterOutputs } from "@/lib/trpc";
import { GAPS, type Gap } from "@shared/gaps";
import { AVAILABILITY_LABEL, STOCKS, imgUrl, type Stock } from "./Products";
import { useUi } from "./ui";

const GAP_LABEL: Record<Gap, string> = {
  images: "Picture",
  price: "Price",
  description: "Description",
  stock: "Stock",
  hsn: "HSN code",
  brochure: "Brochure",
  seo: "Search text",
};

type Item = RouterOutputs["products"]["gapQueue"][number];
type Patch = Parameters<ReturnType<typeof trpc.products.fill.useMutation>["mutate"]>[0]["patch"];

/** The one field this product lacks. Mounted afresh for each product, so it starts empty. */
function GapField({ gap, item, busy, onSave }: { gap: Gap; item: Item; busy: boolean; onSave: (patch: Patch) => void }) {
  const [value, setValue] = useState("");
  const [unit, setUnit] = useState(item.unit ?? "");
  if (gap === "images") {
    return <Link href={`/admin/products/${item.id}`} className="adm-btn">Open the product to add a picture</Link>;
  }
  if (gap === "stock") {
    return (
      <div className="adm-fix-choices">
        {STOCKS.map(s => (
          <button key={s} type="button" className="adm-btn adm-btn-ghost" disabled={busy} onClick={() => onSave({ availability: s })}>{AVAILABILITY_LABEL[s]}</button>
        ))}
      </div>
    );
  }
  const text = value.trim();
  const submit = (e: FormEvent) => {
    e.preventDefault();
    if (!text) return;
    if (gap === "price") onSave({ price: text, unit: unit.trim() });
    else if (gap === "description") onSave({ description: text.split("\n").map(s => s.trim()).filter(Boolean) });
    else if (gap === "seo") onSave({ seoDescription: text });
    else if (gap === "hsn") onSave({ hsn: text });
    else onSave({ brochure: text });
  };
  const input = { className: "adm-input", autoFocus: true, required: true, value };
  return (
    <form onSubmit={submit}>
      {gap === "price" && (
        <div className="adm-form-grid">
          <label className="adm-field"><span>Price in rupees, e.g. 4,850</span><input {...input} maxLength={40} inputMode="decimal" pattern=".*\d.*" title="Enter a number" onChange={e => setValue(e.target.value)} /></label>
          <label className="adm-field"><span>Unit, e.g. Kit</span><input className="adm-input" maxLength={40} value={unit} onChange={e => setUnit(e.target.value)} /></label>
        </div>
      )}
      {gap === "description" && (
        <label className="adm-field"><span>Description, one paragraph per line</span><textarea {...input} className="adm-textarea" rows={6} onChange={e => setValue(e.target.value)} /></label>
      )}
      {gap === "seo" && (
        <label className="adm-field"><span>One or two sentences shown under the product in Google</span><textarea {...input} className="adm-textarea" rows={3} maxLength={500} onChange={e => setValue(e.target.value)} /></label>
      )}
      {gap === "hsn" && (
        <label className="adm-field"><span>HSN code, 4 to 8 digits</span><input {...input} maxLength={8} inputMode="numeric" pattern="\d{4,8}" title="4 to 8 digits" onChange={e => setValue(e.target.value.replace(/\D/g, ""))} /></label>
      )}
      {gap === "brochure" && (
        <label className="adm-field"><span>Link to the brochure PDF</span><input {...input} type="url" maxLength={500} placeholder="https://" onChange={e => setValue(e.target.value)} /></label>
      )}
      <button className="adm-btn" type="submit" disabled={busy || !text}>{busy ? "Saving…" : "Save and next"}</button>
    </form>
  );
}

/** One value for every product of a category that has none: quick for stock and HSN codes. */
function FillCategory({ gap, items, onDone }: { gap: "stock" | "hsn"; items: Item[]; onDone: () => void }) {
  const { toast, confirm } = useUi();
  const [category, setCategory] = useState("");
  const [value, setValue] = useState("");
  const categories = useMemo(() => {
    const m = new Map<number, { name: string; n: number }>();
    for (const it of items) m.set(it.categoryId, { name: it.categoryName, n: (m.get(it.categoryId)?.n ?? 0) + 1 });
    return [...m].sort((a, b) => a[1].name.localeCompare(b[1].name));
  }, [items]);
  const fill = trpc.products.fillCategory.useMutation({
    onSuccess: r => {
      setCategory("");
      onDone();
      toast(`${r.count} product${r.count === 1 ? "" : "s"} filled in.`);
    },
    onError: e => toast(e.message, "error"),
  });
  const chosen = categories.find(([id]) => id === Number(category))?.[1];
  const shown = gap === "stock" ? AVAILABILITY_LABEL[value as Stock] : value;
  return (
    <form
      className="adm-fix-category"
      onSubmit={async e => {
        e.preventDefault();
        if (!chosen || !value) return;
        const ok = await confirm({
          title: `Fill in ${chosen.n} product${chosen.n === 1 ? "" : "s"}?`,
          body: `Every product in “${chosen.name}” without ${gap === "stock" ? "a stock status" : "an HSN code"} gets “${shown}”. Products that already have one stay as they are.`,
          confirmLabel: "Fill in",
        });
        if (ok) fill.mutate(gap === "stock" ? { categoryId: Number(category), availability: value as Stock } : { categoryId: Number(category), hsn: value });
      }}
    >
      <select className="adm-select" required value={category} onChange={e => setCategory(e.target.value)} aria-label="Category">
        <option value="">Choose a category…</option>
        {categories.map(([id, c]) => <option key={id} value={id}>{c.name} ({c.n})</option>)}
      </select>
      {gap === "stock" ? (
        <select className="adm-select" required value={value} onChange={e => setValue(e.target.value)} aria-label="Stock">
          <option value="">Choose the stock…</option>
          {STOCKS.map(s => <option key={s} value={s}>{AVAILABILITY_LABEL[s]}</option>)}
        </select>
      ) : (
        <input className="adm-input" required value={value} maxLength={8} inputMode="numeric" pattern="\d{4,8}" title="4 to 8 digits" placeholder="HSN code" aria-label="HSN code" onChange={e => setValue(e.target.value.replace(/\D/g, ""))} />
      )}
      <button className="adm-btn" type="submit" disabled={fill.isPending}>{fill.isPending ? "Filling in…" : "Fill in"}</button>
    </form>
  );
}

/** Products on the site with something missing, filled in one after another. */
export function FixList() {
  const { toast } = useUi();
  const utils = trpc.useUtils();
  const [, navigate] = useLocation();
  const counts = trpc.products.gapCounts.useQuery();
  const asked = new URLSearchParams(useSearch()).get("gap");
  const gap: Gap = GAPS.find(g => g === asked) ?? GAPS.find(g => counts.data?.[g]) ?? GAPS[0];
  const queue = trpc.products.gapQueue.useQuery({ gap }, { enabled: Boolean(asked || counts.data) });
  // Skipped for now; they come back when the page is opened again.
  const [skipped, setSkipped] = useState<ReadonlySet<string>>(new Set());

  const items = queue.data ?? [];
  const left = items.filter(it => !skipped.has(`${gap}-${it.id}`));
  const item = left[0];

  const refresh = () => {
    void utils.products.invalidate();
    void utils.dashboard.overview.invalidate();
  };
  const fill = trpc.products.fill.useMutation({
    onSuccess: (_r, { id }) => {
      // Straight on to the next one; the fresh list follows.
      utils.products.gapQueue.setData({ gap }, list => list?.filter(it => it.id !== id));
      refresh();
    },
    onError: e => toast(e.message, "error"),
  });

  return (
    <>
      <Link href="/admin/products" className="adm-back">← All products</Link>
      <div className="adm-head">
        <div>
          <h1>Fix list</h1>
          <p className="adm-muted">Products on the website with details missing. Changes go live after Publish changes.</p>
        </div>
      </div>
      <div className="adm-tabs" role="tablist">
        {GAPS.map(g => (
          <button key={g} type="button" role="tab" aria-selected={g === gap} className={g === gap ? "on" : ""} onClick={() => navigate(`/admin/products/fix?gap=${g}`, { replace: true })}>
            {GAP_LABEL[g]}
            {counts.data && <span>{counts.data[g]}</span>}
          </button>
        ))}
      </div>
      {(queue.error || counts.error) && <p className="adm-error">{(queue.error || counts.error)!.message}</p>}
      {queue.isLoading && <p className="adm-muted">Loading…</p>}

      {(gap === "stock" || gap === "hsn") && items.length > 1 && (
        <section className="adm-card">
          <h2>A whole category at once</h2>
          <FillCategory key={gap} gap={gap} items={items} onDone={refresh} />
        </section>
      )}

      {item && (
        <section className="adm-card">
          <div className="adm-fix-head">
            <div className="adm-prod-thumb">
              {item.mainImage || item.images[0] ? <img src={imgUrl(item.mainImage || item.images[0])} alt="" /> : <span />}
            </div>
            <div>
              <h2>{item.name}</h2>
              <p className="adm-muted adm-small">
                {item.categoryName} · <Link href={`/admin/products/${item.id}`}>Open the product</Link>
                {/^https?:\/\//i.test(item.url ?? "") && <> · <a href={item.url!} target="_blank" rel="noopener noreferrer">Original page</a></>}
              </p>
            </div>
          </div>
          {item.specs.length > 0 && gap !== "stock" && gap !== "images" && (
            <details className="adm-fix-specs">
              <summary>Specifications</summary>
              <dl className="adm-dl">{item.specs.map(([k, v], i) => <div key={i} style={{ display: "contents" }}><dt>{k}</dt><dd>{v}</dd></div>)}</dl>
            </details>
          )}
          <GapField key={`${gap}-${item.id}`} gap={gap} item={item} busy={fill.isPending} onSave={patch => fill.mutate({ id: item.id, patch })} />
          <div className="adm-fix-foot">
            <span className="adm-muted adm-small">{left.length} left{items.length > left.length ? `, ${items.length - left.length} skipped` : ""}</span>
            <button type="button" className="adm-linklike" onClick={() => setSkipped(s => new Set(s).add(`${gap}-${item.id}`))}>Skip for now</button>
          </div>
        </section>
      )}
      {queue.data && !item && (
        <section className="adm-card adm-empty">
          <h2>{items.length ? "The rest are skipped" : "Nothing to fix here"}</h2>
          <p className="adm-muted">
            {items.length ? <button type="button" className="adm-linklike" onClick={() => setSkipped(new Set())}>Go through the {items.length} skipped again</button> : "Every product on the website has this."}
          </p>
        </section>
      )}
    </>
  );
}
