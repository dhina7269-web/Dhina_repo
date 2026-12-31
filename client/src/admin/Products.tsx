import { useEffect, useRef, useState, type FormEvent, type ReactNode } from "react";
import { Link, useLocation, useSearch } from "wouter";
import { trpc } from "@/lib/trpc";
import { PublishProgress, usePublishJob } from "./publishing";
import { useUi } from "./ui";
import { youtubeId } from "@shared/homeContent";
import { GAPS, type Gap as Missing } from "@shared/gaps";

type Visibility = "all" | "live" | "hidden";
type Sort = "site" | "updated" | "name" | "price";
type Availability = "" | "in_stock" | "out_of_stock" | "made_to_order" | "discontinued";
export const AVAILABILITY_LABEL: Record<Availability, string> = {
  "": "Not shown",
  in_stock: "In stock",
  out_of_stock: "Out of stock",
  made_to_order: "Made to order",
  discontinued: "Discontinued",
};
export type Stock = Exclude<Availability, "">;
export const STOCKS = (Object.keys(AVAILABILITY_LABEL) as Availability[]).filter((a): a is Stock => a !== "");
const SOURCE_LABEL: Record<string, string> = { edit: "edited", bulk: "bulk price change", import: "spreadsheet import" };

/** Same filename → /images/*.webp mapping the public catalogue uses. */
export const imgUrl = (name: string) =>
  name ? `/images/${name.replace(/\.[^.]+$/, "").trim()}.webp` : "";

const VIS_LABEL: Record<Visibility, string> = { all: "All", live: "On site", hidden: "Disabled" };
const VISITABS: Visibility[] = ["all", "live", "hidden"];
const SORT_LABEL: Record<Sort, string> = { site: "Site order", updated: "Recently edited", name: "Name A–Z", price: "Price, low to high" };
const MISSING_LABEL: Record<Missing, string> = { images: "Without a picture", price: "Without a price", description: "Without a description", stock: "Without a stock status", hsn: "Without an HSN code", seo: "Weak search text" };

const dateFmt = new Intl.DateTimeFormat("en-IN", { day: "numeric", month: "short", year: "numeric" });

function useFilters() {
  const search = useSearch();
  const [, navigate] = useLocation();
  const p = new URLSearchParams(search);
  const visibility = (VISITABS as string[]).includes(p.get("vis") || "") ? (p.get("vis") as Visibility) : "all";
  const categoryId = Number(p.get("cat")) || undefined;
  const q = p.get("q") || "";
  const sort = (Object.keys(SORT_LABEL) as string[]).includes(p.get("sort") || "") ? (p.get("sort") as Sort) : "site";
  const missing = (Object.keys(MISSING_LABEL) as string[]).includes(p.get("missing") ?? "") ? (p.get("missing") as Missing) : undefined;
  const stock = STOCKS.find(s => s === p.get("stock"));
  const page = Math.max(1, Number(p.get("page")) || 1);
  type F = { stock: Stock | undefined; vis: Visibility; cat: number | undefined; q: string; sort: Sort; missing: Missing | undefined; page: number };
  function set(next: Partial<F>) {
    const merged: F = { stock, vis: visibility, cat: categoryId, q, sort, missing, page: 1, ...next };
    const out = new URLSearchParams();
    if (merged.vis !== "all") out.set("vis", merged.vis);
    if (merged.cat) out.set("cat", String(merged.cat));
    if (merged.q) out.set("q", merged.q);
    if (merged.sort !== "site") out.set("sort", merged.sort);
    if (merged.missing) out.set("missing", merged.missing);
    if (merged.stock) out.set("stock", merged.stock);
    if (merged.page > 1) out.set("page", String(merged.page));
    const qs = out.toString();
    navigate(`/admin/products${qs ? `?${qs}` : ""}`);
  }
  return { visibility, categoryId, q, sort, missing, stock, page, set };
}

export function ProductList() {
  const { visibility, categoryId, q, sort, missing, stock, page, set } = useFilters();
  const { toast, confirm } = useUi();
  const utils = trpc.useUtils();
  const [text, setText] = useState(q);
  const [showSuggestions, setShowSuggestions] = useState(false);
  const [selectedIndex, setSelectedIndex] = useState(-1);
  const suggestions = trpc.products.searchSuggestions.useQuery({ q: text }, { enabled: text.trim().length >= 2 && showSuggestions });
  useEffect(() => setText(q), [q]);
  const me = trpc.auth.me.useQuery();
  const isAdmin = me.data?.role === "admin";
  const cats = trpc.products.categories.useQuery();
  const counts = trpc.products.counts.useQuery();
  const list = trpc.products.list.useQuery(
    { visibility, categoryId, q: q || undefined, sort, missing, stock, page },
    { placeholderData: prev => prev }
  );
  const job = usePublishJob();
  const [, navigate] = useLocation();
  const data = list.data;
  const [importResult, setImportResult] = useState<{ updated: number; skipped: { row: number; reason: string }[] } | null>(null);
  const [importing, setImporting] = useState(false);
  const importRef = useRef<HTMLInputElement>(null);
  const pages = data ? Math.max(1, Math.ceil(data.total / data.pageSize)) : 1;
  const c = counts.data;

  // Bulk selection (rows on this page only).
  const [selected, setSelected] = useState<Set<number>>(new Set());
  const viewKey = `${visibility}|${categoryId}|${q}|${sort}|${missing}|${stock}|${page}`;
  useEffect(() => setSelected(new Set()), [viewKey]);
  const [moveTo, setMoveTo] = useState("");
  const [pricePct, setPricePct] = useState("");
  const bulk = trpc.products.bulkUpdate.useMutation({
    onSuccess: (r, vars) => {
      setSelected(new Set());
      setMoveTo("");
      void utils.products.list.invalidate();
      void utils.products.counts.invalidate();
      void utils.products.get.invalidate();
      void utils.dashboard.overview.invalidate();
      const what =
        vars.categoryId !== undefined ? "moved"
        : vars.availability !== undefined ? (vars.availability ? `marked “${AVAILABILITY_LABEL[vars.availability]}”` : "shown without a stock badge")
        : vars.hidden ? "disabled" : "enabled";
      toast(`${r.count} product${r.count === 1 ? "" : "s"} ${what}. Publish to update the site.`);
    },
    onError: e => toast(e.message, "error"),
  });
  const bulkPrice = trpc.products.bulkPrice.useMutation({
    onSuccess: r => {
      setSelected(new Set());
      setPricePct("");
      void utils.products.list.invalidate();
      void utils.products.counts.invalidate();
      toast(`${r.updated} price${r.updated === 1 ? "" : "s"} changed${r.skipped ? `, ${r.skipped} skipped (no price)` : ""}. Publish to update the site.`);
    },
    onError: e => toast(e.message, "error"),
  });
  const toggle = (id: number) =>
    setSelected(prev => {
      const next = new Set(prev);
      if (next.has(id)) next.delete(id);
      else next.add(id);
      return next;
    });

  function onSearch(e: FormEvent) {
    e.preventDefault();
    set({ q: text.trim() });
    setShowSuggestions(false);
  }

  function onSelectSuggestion(s: { id: number }) {
    setShowSuggestions(false);
    navigate(`/admin/products/${s.id}`);
  }

  function onKeyDown(e: React.KeyboardEvent<HTMLInputElement>) {
    const sugs = suggestions.data ?? [];
    if (e.key === "ArrowDown") {
      e.preventDefault();
      setSelectedIndex(i => Math.min(i + 1, sugs.length - 1));
    } else if (e.key === "ArrowUp") {
      e.preventDefault();
      setSelectedIndex(i => Math.max(i - 1, 0));
    } else if (e.key === "Enter" && selectedIndex >= 0 && sugs[selectedIndex]) {
      e.preventDefault();
      onSelectSuggestion(sugs[selectedIndex]);
    } else if (e.key === "Escape") {
      setShowSuggestions(false);
    }
  }

  async function onPublish() {
    const ok = await confirm({
      title: "Publish changes?",
      body: "The site is rebuilt from the products here. It takes about a minute; the live site keeps working meanwhile.",
      confirmLabel: "Publish",
    });
    if (ok) job.publish();
  }

  async function onImportFile(file: File) {
    setImporting(true);
    setImportResult(null);
    try {
      const fd = new FormData();
      fd.append("file", file);
      const r = await fetch("/api/admin/products/import", { method: "POST", body: fd, credentials: "include" });
      const res = await r.json().catch(() => ({}));
      if (!r.ok || !res.ok) {
        toast(res.message || "Import failed.", "error");
        return;
      }
      setImportResult({ updated: res.updated, skipped: res.skipped ?? [] });
      toast(`Import done: ${res.updated} product${res.updated === 1 ? "" : "s"} updated${res.skipped?.length ? `, ${res.skipped.length} row${res.skipped.length === 1 ? "" : "s"} skipped` : ""}. Publish to update the site.`);
      void utils.products.list.invalidate();
      void utils.products.counts.invalidate();
      void utils.dashboard.overview.invalidate();
    } catch {
      toast("Import failed. Try again.", "error");
    } finally {
      setImporting(false);
      if (importRef.current) importRef.current.value = "";
    }
  }

  const ids = Array.from(selected);

  return (
    <>
      <div className="adm-head">
        <div>
          <h1>Products</h1>
          <p className="adm-muted">{data ? `${data.total} product${data.total === 1 ? "" : "s"}` : "Loading…"} · changes go live after Publish changes</p>
        </div>
        <div className="adm-head-actions">
          <a className="adm-btn adm-btn-ghost" href="/api/admin/products.csv" download title="Download the whole catalogue as a spreadsheet (CSV opens in Excel)">
            Export CSV
          </a>
          <button className="adm-btn adm-btn-ghost" type="button" disabled={importing} onClick={() => importRef.current?.click()}>
            {importing ? "Importing…" : "Import CSV"}
          </button>
          <input
            ref={importRef}
            type="file"
            accept=".csv,text/csv"
            hidden
            onChange={e => {
              const f = e.target.files?.[0];
              if (f) void onImportFile(f);
            }}
          />
          <Link href="/admin/products/fix" className="adm-btn adm-btn-ghost">Fix list</Link>
          <button className="adm-btn adm-btn-ghost" type="button" onClick={() => navigate("/admin/products/new")}>
            New product
          </button>
          {isAdmin && (
            <button className="adm-btn" type="button" disabled={job.running} onClick={() => void onPublish()}>
              {job.running ? "Publishing…" : "Publish changes"}
            </button>
          )}
        </div>
      </div>
      <PublishProgress running={job.running} />

      {importResult && (
        <div className="adm-banner" role="status">
          <strong>Import finished:</strong> {importResult.updated} product{importResult.updated === 1 ? "" : "s"} updated
          {importResult.skipped.length > 0 && `, ${importResult.skipped.length} row${importResult.skipped.length === 1 ? "" : "s"} skipped`}.{" "}
          {importResult.skipped.length > 0 && (
            <details>
              <summary>Show skipped rows</summary>
              <ul className="adm-small">
                {importResult.skipped.slice(0, 50).map(s => (
                  <li key={s.row}>Row {s.row}: {s.reason}</li>
                ))}
              </ul>
            </details>
          )}
          <button type="button" className="adm-btn adm-btn-sm adm-btn-ghost" onClick={() => setImportResult(null)}>Dismiss</button>
        </div>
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
        <form onSubmit={onSearch} className="adm-search" style={{ position: "relative" }}>
          <input
            className="adm-input"
            type="search"
            placeholder="Search product name"
            value={text}
            onChange={e => {
              setText(e.target.value);
              setShowSuggestions(true);
              setSelectedIndex(-1);
            }}
            onFocus={() => setShowSuggestions(true)}
            onBlur={() => window.setTimeout(() => setShowSuggestions(false), 150)}
            onKeyDown={onKeyDown}
            autoComplete="off"
            aria-label="Search products"
          />
          <button className="adm-btn" type="submit">Search</button>
          {showSuggestions && suggestions.data && suggestions.data.length > 0 && (
            <div className="adm-autocomplete" role="listbox">
              {suggestions.data.map((s, i) => (
                <div
                  key={s.id}
                  role="option"
                  aria-selected={i === selectedIndex}
                  className={`adm-sugg${i === selectedIndex ? " selected" : ""}`}
                  onMouseDown={() => onSelectSuggestion(s)}
                >
                  {s.name}
                  {s.hidden && <span className="adm-muted"> · disabled</span>}
                </div>
              ))}
            </div>
          )}
        </form>
        <select className="adm-select" value={categoryId ?? ""} onChange={e => set({ cat: Number(e.target.value) || undefined })} aria-label="Category">
          <option value="">All categories</option>
          {cats.data?.map(cat => (
            <option key={cat.id} value={cat.id}>{cat.name}</option>
          ))}
        </select>
        <select className="adm-select" value={sort} onChange={e => set({ sort: e.target.value as Sort })} aria-label="Sort by">
          {(Object.keys(SORT_LABEL) as Sort[]).map(s => (
            <option key={s} value={s}>{SORT_LABEL[s]}</option>
          ))}
        </select>
        <select className="adm-select" value={missing ?? ""} onChange={e => set({ missing: (e.target.value || undefined) as Missing | undefined })} aria-label="Gaps">
          <option value="">Any details</option>
          {GAPS.map(g => <option key={g} value={g}>{MISSING_LABEL[g]}</option>)}
        </select>
        <select className="adm-select" value={stock ?? ""} onChange={e => set({ stock: (e.target.value || undefined) as Stock | undefined })} aria-label="Stock">
          <option value="">Any stock</option>
          {STOCKS.map(s => <option key={s} value={s}>{AVAILABILITY_LABEL[s]}</option>)}
        </select>
      </div>

      {selected.size > 0 && (
        <div className="adm-bulkbar" role="region" aria-label="Bulk actions">
          <strong>{selected.size} selected</strong>
          <button className="adm-btn adm-btn-sm adm-btn-ghost" type="button" disabled={bulk.isPending} onClick={() => bulk.mutate({ ids, hidden: true })}>
            Disable
          </button>
          <button className="adm-btn adm-btn-sm adm-btn-ghost" type="button" disabled={bulk.isPending} onClick={() => bulk.mutate({ ids, hidden: false })}>
            Enable
          </button>
          <select
            className="adm-select"
            value=""
            disabled={bulk.isPending}
            onChange={e => e.target.value && bulk.mutate({ ids, availability: e.target.value === "none" ? "" : (e.target.value as Stock) })}
            aria-label="Set stock"
          >
            <option value="">Set stock…</option>
            {STOCKS.map(s => <option key={s} value={s}>{AVAILABILITY_LABEL[s]}</option>)}
            <option value="none">No stock badge</option>
          </select>
          <select className="adm-select" value={moveTo} onChange={e => setMoveTo(e.target.value)} aria-label="Move to category">
            <option value="">Move to category…</option>
            {cats.data?.map(cat => (
              <option key={cat.id} value={cat.id}>{cat.name}</option>
            ))}
          </select>
          <button className="adm-btn adm-btn-sm" type="button" disabled={bulk.isPending || !moveTo} onClick={() => bulk.mutate({ ids, categoryId: Number(moveTo) })}>
            Move
          </button>
          <span className="adm-bulk-price">
            <input
              className="adm-input adm-input-sm"
              type="number"
              step="0.5"
              placeholder="%"
              value={pricePct}
              onChange={e => setPricePct(e.target.value)}
              aria-label="Price change percent"
            />
            <button
              className="adm-btn adm-btn-sm adm-btn-ghost"
              type="button"
              disabled={bulkPrice.isPending || pricePct === "" || !Number(pricePct)}
              onClick={() => bulkPrice.mutate({ ids, percent: Number(pricePct) })}
              title="e.g. 10 raises prices 10%, -5 lowers them 5%"
            >
              Adjust price
            </button>
          </span>
          <button className="adm-btn adm-btn-sm adm-btn-ghost" type="button" onClick={() => setSelected(new Set())}>
            Clear
          </button>
        </div>
      )}

      {list.isError && <p className="adm-error">{list.error.message}</p>}
      {data && data.rows.length === 0 && (
        <div className="adm-card adm-empty">
          <h2>No products match these filters</h2>
          <p>Try a different search, category or filter.</p>
        </div>
      )}

      {data && data.rows.length > 0 && (
        <div className="adm-list adm-prod-list" aria-busy={list.isFetching}>
          <label className="adm-select-all">
            <input
              type="checkbox"
              checked={selected.size === data.rows.length}
              onChange={() => setSelected(selected.size === data.rows.length ? new Set() : new Set(data.rows.map(r => r.id)))}
            />
            Select all on this page
          </label>
          {data.rows.map(p => {
            const thumb = p.mainImage || p.images?.[0] || "";
            return (
              <div key={p.id} className={`adm-srow${p.hidden ? " is-hidden" : ""}${selected.has(p.id) ? " is-selected" : ""}`}>
                <label className="adm-srow-check">
                  <input type="checkbox" checked={selected.has(p.id)} onChange={() => toggle(p.id)} aria-label={`Select ${p.name}`} />
                </label>
                <Link href={`/admin/products/${p.id}`} className="adm-srow-link">
                  <div className="adm-prod-thumb">
                    {thumb ? <img src={imgUrl(thumb)} alt="" loading="lazy" onError={e => ((e.target as HTMLImageElement).style.display = "none")} /> : <span />}
                  </div>
                  <div className="adm-row-main">
                    <div className="adm-row-top">
                      <b>{p.name}</b>
                      {p.hidden && <span className="adm-badge k-hidden">Disabled</span>}
                      {p.availability === "out_of_stock" && <span className="adm-badge k-overdue">Out of stock</span>}
                    </div>
                    <div className="adm-row-about">{p.categoryName}</div>
                    <div className="adm-row-contact">
                      {[p.price ? `Rs ${p.price}${p.unit ? ` / ${p.unit}` : ""}` : "No price", thumb ? null : "No picture", `#${p.id}`].filter(Boolean).join(" · ")}
                    </div>
                  </div>
                  <div className="adm-row-side">
                    <time title="Last edited">{dateFmt.format(new Date(p.updatedAt))}</time>
                  </div>
                </Link>
                <div className="adm-srow-actions">
                  <button
                    className="adm-btn adm-btn-ghost adm-btn-sm"
                    type="button"
                    disabled={bulk.isPending}
                    title={p.hidden ? "Show this product on the website again" : "Hide this product from the website for now; nothing is deleted"}
                    onClick={() => bulk.mutate({ ids: [p.id], hidden: !p.hidden })}
                  >
                    {p.hidden ? "Enable" : "Disable"}
                  </button>
                </div>
              </div>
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
  slug: string;
  categoryId: number;
  price: string;
  unit: string;
  url: string;
  brochure: string;
  mainImage: string;
  seoTitle: string;
  seoDescription: string;
  hidden: boolean;
  availability: Availability;
  hsn: string;
  specs: Spec[];
  description: string[];
  additional: string[];
  images: string[];
  youtube: string[];
  extraTables: string[][][];
};

const EMPTY_FORM: Form = {
  name: "",
  slug: "",
  categoryId: 0,
  price: "",
  unit: "",
  url: "",
  brochure: "",
  mainImage: "",
  seoTitle: "",
  seoDescription: "",
  hidden: false,
  availability: "",
  hsn: "",
  specs: [],
  description: [],
  additional: [],
  images: [],
  youtube: [],
  extraTables: [],
};

type Loaded = {
  name: string;
  slug?: string | null;
  categoryId: number;
  price: string | null;
  unit: string | null;
  url: string | null;
  brochure: string | null;
  mainImage: string | null;
  seoTitle?: string | null;
  seoDescription?: string | null;
  hidden: boolean;
  availability?: string | null;
  hsn?: string | null;
  specs: Spec[];
  description: string[];
  additional: string[];
  images: string[];
  youtube: string[];
  extraTables: string[][][];
};

const toForm = (p: Loaded): Form => ({
  name: p.name,
  slug: p.slug ?? "",
  categoryId: p.categoryId,
  price: p.price ?? "",
  unit: p.unit ?? "",
  url: p.url ?? "",
  brochure: p.brochure ?? "",
  mainImage: p.mainImage ?? "",
  seoTitle: p.seoTitle ?? "",
  seoDescription: p.seoDescription ?? "",
  hidden: p.hidden,
  availability: (p.availability ?? "") as Availability,
  hsn: p.hsn ?? "",
  specs: p.specs ?? [],
  description: p.description ?? [],
  additional: p.additional ?? [],
  images: p.images ?? [],
  youtube: p.youtube ?? [],
  extraTables: p.extraTables ?? [],
});

const lines = (arr: string[]) => arr.join("\n");
const toLines = (text: string) => text.split("\n").map(s => s.trim()).filter(Boolean);

/** What gets saved, from the form and the three free-text boxes. */
function payloadOf(form: Form, descText: string, addText: string, ytText: string) {
  return {
    name: form.name.trim(),
    slug: form.slug.trim().toLowerCase(),
    categoryId: form.categoryId,
    price: form.price.trim(),
    unit: form.unit.trim(),
    url: form.url.trim(),
    brochure: form.brochure.trim(),
    mainImage: form.mainImage,
    seoTitle: form.seoTitle.trim(),
    seoDescription: form.seoDescription.trim(),
    hidden: form.hidden,
    availability: form.availability,
    hsn: form.hsn.trim(),
    specs: form.specs.filter(([k, v]) => k.trim() && v.trim()) as Spec[],
    description: toLines(descText),
    additional: toLines(addText),
    images: form.images,
    youtube: toLines(ytText).map(v => youtubeId(v) ?? v),
    extraTables: form.extraTables,
  };
}

/** Old prices for this product: what was quoted before, and when it changed. */
function PriceHistory({ id }: { id: number }) {
  const [open, setOpen] = useState(false);
  const q = trpc.products.priceHistory.useQuery({ id }, { enabled: open && id > 0 });
  const show = (price: string | null, unit: string | null) => (price ? `Rs ${price}${unit ? ` / ${unit}` : ""}` : "no price");
  return (
    <div className="adm-more">
      <button type="button" className="adm-linklike" onClick={() => setOpen(o => !o)} aria-expanded={open}>
        {open ? "Hide price history" : "Price history"}
      </button>
      {open && q.data && q.data.length === 0 && <p className="adm-muted adm-small">No price changes recorded yet.</p>}
      {open && q.data && q.data.length > 0 && (
        <table className="adm-table" style={{ marginTop: 8 }}>
          <thead>
            <tr><th>When</th><th>From</th><th>To</th><th>How</th></tr>
          </thead>
          <tbody>
            {q.data.map(h => (
              <tr key={h.id}>
                <td className="adm-small">{dateFmt.format(new Date(h.createdAt))}</td>
                <td>{show(h.oldPrice, h.oldUnit)}</td>
                <td>{show(h.newPrice, h.newUnit)}</td>
                <td className="adm-muted adm-small">{SOURCE_LABEL[h.source] ?? h.source}{h.userName ? ` by ${h.userName}` : ""}</td>
              </tr>
            ))}
          </tbody>
        </table>
      )}
    </div>
  );
}

function Field({ label, children, hint }: { label: string; children: ReactNode; hint?: string }) {
  return (
    <label className="adm-field">
      <span>{label}</span>
      {children}
      {hint && <small className="adm-hint">{hint}</small>}
    </label>
  );
}

/**
 * Warn before unsaved edits are lost: closing or reloading the tab (browser
 * prompt) and following a link inside the admin panel (our dialog).
 */
export function useLeaveGuard(dirty: boolean) {
  const { confirm } = useUi();
  const [, navigate] = useLocation();
  useEffect(() => {
    if (!dirty) return;
    const onBeforeUnload = (e: BeforeUnloadEvent) => {
      e.preventDefault();
      e.returnValue = "";
    };
    const onClick = (e: MouseEvent) => {
      if (e.defaultPrevented || e.button !== 0 || e.metaKey || e.ctrlKey || e.shiftKey || e.altKey) return;
      const a = (e.target as Element | null)?.closest?.("a[href]") as HTMLAnchorElement | null;
      if (!a || a.target === "_blank" || a.hasAttribute("download")) return;
      const href = a.getAttribute("href") || "";
      if (!href.startsWith("/") || href.startsWith("//") || href.startsWith("/api/")) return;
      e.preventDefault();
      e.stopPropagation();
      void confirm({
        title: "Leave without saving?",
        body: "Your changes have not been saved.",
        confirmLabel: "Leave",
        cancelLabel: "Stay",
        danger: true,
      }).then(ok => ok && navigate(href));
    };
    window.addEventListener("beforeunload", onBeforeUnload);
    document.addEventListener("click", onClick, true);
    return () => {
      window.removeEventListener("beforeunload", onBeforeUnload);
      document.removeEventListener("click", onClick, true);
    };
  }, [dirty, confirm, navigate]);
}

export function ProductEdit({ id }: { id: string }) {
  const isNew = id === "new";
  const dbId = Number(id);
  const [, navigate] = useLocation();
  const { toast, confirm } = useUi();
  const me = trpc.auth.me.useQuery();
  const isAdmin = me.data?.role === "admin";
  const cats = trpc.products.categories.useQuery();
  const q = trpc.products.get.useQuery({ id: dbId }, { enabled: !isNew && Number.isInteger(dbId) && dbId > 0, retry: false });
  const utils = trpc.useUtils();

  const [form, setForm] = useState<Form>(EMPTY_FORM);
  const [descText, setDescText] = useState("");
  const [addText, setAddText] = useState("");
  const [ytText, setYtText] = useState("");
  const [baseline, setBaseline] = useState(() => JSON.stringify(payloadOf(EMPTY_FORM, "", "", "")));
  const [conflict, setConflict] = useState(false);
  const [uploading, setUploading] = useState(0);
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
    setBaseline(JSON.stringify(payloadOf(f, lines(f.description), lines(f.additional), lines(f.youtube))));
    setConflict(false);
  }, [q.data]);

  const data = payloadOf(form, descText, addText, ytText);
  const dirty = JSON.stringify(data) !== baseline;
  const busyNav = useRef(false);
  useLeaveGuard(dirty && !busyNav.current);

  const afterChange = () => {
    void utils.products.list.invalidate();
    void utils.products.counts.invalidate();
    void utils.dashboard.overview.invalidate();
  };
  const update = trpc.products.update.useMutation({
    onSuccess: p => {
      utils.products.get.setData({ id: dbId }, p);
      afterChange();
      toast("Saved. Publish changes to put it on the site.");
    },
    onError: e => {
      if (e.data?.code === "CONFLICT") setConflict(true);
      else toast(e.message, "error");
    },
  });
  const create = trpc.products.create.useMutation({
    onSuccess: d => {
      afterChange();
      toast("Product created. You can add pictures now.");
      busyNav.current = true;
      setBaseline(JSON.stringify(data));
      navigate(`/admin/products/${d.id}`, { replace: true });
    },
    onError: e => toast(e.message, "error"),
  });
  const remove = trpc.products.remove.useMutation({
    onSuccess: () => {
      afterChange();
      toast("Product deleted.");
      busyNav.current = true;
      setBaseline(JSON.stringify(data));
      navigate("/admin/products");
    },
    onError: e => toast(e.message, "error"),
  });
  const setHidden = trpc.products.bulkUpdate.useMutation({
    onSuccess: (_r, v) => {
      void utils.products.get.invalidate({ id: dbId });
      afterChange();
      toast(v.hidden ? "Product disabled. It leaves the website at the next publish." : "Product enabled. It is back on the website after the next publish.");
    },
    onError: e => toast(e.message, "error"),
  });
  const duplicate = trpc.products.duplicate.useMutation({
    onSuccess: d => {
      afterChange();
      toast("Copied as a new, disabled product. Enable it when it is ready.");
      busyNav.current = true;
      setBaseline(JSON.stringify(data));
      navigate(`/admin/products/${d.id}`, { replace: true });
    },
    onError: e => toast(e.message, "error"),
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

  const set = <K extends keyof Form>(k: K, v: Form[K]) => setForm(f => ({ ...f, [k]: v }));

  function onSave(e: FormEvent) {
    e.preventDefault();
    if (!data.name || !data.categoryId) return;
    if (isNew) create.mutate(data);
    else update.mutate({ id: dbId, ...data, expectedUpdatedAt: q.data ? new Date(q.data.updatedAt).toISOString() : undefined });
  }

  async function onDelete() {
    const ok = await confirm({
      title: `Delete “${form.name}”?`,
      body: "It is removed from the admin panel for good, and from the site at the next publish. To take it off the site but keep it, choose “Disable product” instead.",
      confirmLabel: "Delete product",
      danger: true,
    });
    if (ok) remove.mutate({ id: dbId });
  }

  async function uploadOne(file: File): Promise<string | null> {
    const fd = new FormData();
    fd.append("image", file);
    try {
      const r = await fetch(`/api/admin/products/${dbId}/images`, { method: "POST", body: fd, credentials: "include" });
      const res = await r.json().catch(() => ({}));
      if (r.ok && res.ok) return res.name as string;
      toast(`${file.name}: ${res.message || "could not be uploaded."}`, "error");
    } catch {
      toast(`${file.name}: could not be uploaded. Try again.`, "error");
    }
    return null;
  }

  async function onUpload(files: File[]) {
    if (isNew || !files.length) return;
    setUploading(files.length);
    const names: string[] = [];
    for (const f of files) {
      const name = await uploadOne(f);
      if (name) names.push(name);
      setUploading(n => n - 1);
    }
    if (fileRef.current) fileRef.current.value = "";
    if (!names.length) return;
    setForm(f => ({ ...f, images: [...f.images, ...names], mainImage: f.mainImage || names[0] }));
    toast(`${names.length} picture${names.length === 1 ? "" : "s"} added — save to keep ${names.length === 1 ? "it" : "them"}.`, "info");
  }

  const move = (i: number, dir: -1 | 1) => {
    const j = i + dir;
    if (j < 0 || j >= form.images.length) return;
    const images = [...form.images];
    [images[i], images[j]] = [images[j], images[i]];
    set("images", images);
  };

  const busy = update.isPending || create.isPending;

  return (
    <>
      <Link href="/admin/products" className="adm-back">← All products</Link>
      <div className="adm-head">
        <div>
          <h1>{isNew ? "New product" : form.name || "Product"}</h1>
          {!isNew && (form.hidden || form.availability === "out_of_stock") && (
            <p className="adm-row-top" style={{ margin: "6px 0" }}>
              {form.hidden && <span className="adm-badge k-hidden">Disabled, not on the website</span>}
              {form.availability === "out_of_stock" && <span className="adm-badge k-overdue">Out of stock</span>}
            </p>
          )}
          <p className="adm-muted">
            {isNew ? "Fill in the details and create the product; pictures can be added next." : `#${dbId} · changes go live after Publish changes`}
            {!isNew && q.data && ` · last saved ${dateFmt.format(new Date(q.data.updatedAt))}`}
          </p>
        </div>
      </div>

      {conflict && (
        <div className="adm-banner" role="alert">
          Someone else saved this product while you were editing. Your changes are still on this page, but saving now
          would overwrite theirs.{" "}
          <button
            type="button"
            className="adm-btn adm-btn-sm"
            onClick={() => {
              loadedKey.current = null;
              void q.refetch();
            }}
          >
            Load their version (discards yours)
          </button>
        </div>
      )}

      <form onSubmit={onSave} className="adm-prod-form">
        <section className="adm-card">
          <h2>Basics</h2>
          <div className="adm-form-grid">
            <Field label="Product name">
              <input className="adm-input" value={form.name} onChange={e => set("name", e.target.value)} required maxLength={300} />
            </Field>
            <Field
              label="URL slug"
              hint={
                isNew
                  ? "Optional — made from the name if empty. Lowercase letters, numbers, dashes."
                  : `Site address: /products/${form.slug || "…"} — the old address redirects automatically.`
              }
            >
              <input
                className="adm-input"
                value={form.slug}
                onChange={e => set("slug", e.target.value.toLowerCase().replace(/[^a-z0-9-]+/g, "-"))}
                maxLength={300}
                placeholder="auto-from-name"
                spellCheck={false}
              />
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
              <input className="adm-input" value={form.price} onChange={e => set("price", e.target.value)} maxLength={40} inputMode="decimal" />
            </Field>
            <Field label="Unit (e.g. Kit, Piece)">
              <input className="adm-input" value={form.unit} onChange={e => set("unit", e.target.value)} maxLength={40} />
            </Field>
            <Field label="HSN code" hint="4 to 8 digits. Filled in on quotations; not shown on the website.">
              <input className="adm-input" value={form.hsn} onChange={e => set("hsn", e.target.value.replace(/\D/g, ""))} maxLength={8} inputMode="numeric" pattern="\d{4,8}" title="4 to 8 digits" />
            </Field>
            <Field label="Brochure link" hint="Leave empty: the website makes the brochure from these details. Add a link only for your own PDF. IndiaMART links are not shown.">
              <input className="adm-input" value={form.brochure} onChange={e => set("brochure", e.target.value)} maxLength={500} type="url" />
            </Field>
            <Field label="Source URL" hint="Original catalogue page">
              <input className="adm-input" value={form.url} onChange={e => set("url", e.target.value)} maxLength={500} type="url" />
            </Field>
          <Field label="Stock" hint="Shown as a badge on the product page. “Out of stock” also shows on the product's card.">
            <select className="adm-input" value={form.availability} onChange={e => set("availability", e.target.value as Availability)}>
              {(Object.keys(AVAILABILITY_LABEL) as Availability[]).map(a => (
                <option key={a} value={a}>{AVAILABILITY_LABEL[a]}</option>
              ))}
            </select>
          </Field>
          </div>
          <label className="adm-check">
            <input type="checkbox" checked={form.hidden} onChange={e => set("hidden", e.target.checked)} />
            Disabled: hide this product from the website (it stays here and can be enabled again)
          </label>
          {!isNew && <PriceHistory id={dbId} />}
        </section>

        <section className="adm-card">
          <h2>Pictures</h2>
          <p className="adm-muted adm-card-sub">
            Star the main picture. Uploads are resized to WebP automatically; you can pick several at once.
          </p>
          {isNew && <p className="adm-hint">Create the product first, then add pictures.</p>}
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
                  <button type="button" onClick={() => set("mainImage", form.mainImage === img ? "" : img)} aria-label="Set as main picture">
                    {form.mainImage === img ? "★" : "☆"}
                  </button>
                  <button
                    type="button"
                    onClick={() =>
                      setForm(f => {
                        const images = f.images.filter((_, j) => j !== i);
                        return { ...f, images, mainImage: f.mainImage === img ? images[0] || "" : f.mainImage };
                      })
                    }
                    aria-label="Remove picture"
                  >
                    ✕
                  </button>
                </div>
              </div>
            ))}
            {!isNew && (
              <>
                <button type="button" className="adm-img-add" onClick={() => fileRef.current?.click()} disabled={uploading > 0}>
                  {uploading > 0 ? `Uploading… (${uploading} left)` : "+ Upload pictures"}
                </button>
                <input
                  ref={fileRef}
                  type="file"
                  accept=".jpg,.jpeg,.png,.webp,.gif,.bmp,.tif,.tiff"
                  multiple
                  hidden
                  onChange={e => void onUpload(Array.from(e.target.files ?? []))}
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
          <h2>Search listing (SEO)</h2>
          <p className="adm-card-sub">Optional. Leave empty and the page title and description are generated from the product name. Changes go live after Publish changes.</p>
          <div className="adm-form-grid">
            <Field label="Page title" hint="Shown in Google results and the browser tab, e.g. “ELISA Kit for Dengue – Oprl”">
              <input className="adm-input" value={form.seoTitle} onChange={e => set("seoTitle", e.target.value)} maxLength={300} />
            </Field>
            <Field label="Meta description" hint="The grey text under the title in search results (about 150 characters works best)">
              <textarea className="adm-textarea" rows={3} value={form.seoDescription} onChange={e => set("seoDescription", e.target.value)} maxLength={500} />
            </Field>
          </div>
        </section>

        <section className="adm-card">
          <h2>Description &amp; details</h2>
          <Field label="Description" hint="One paragraph per line">
            <textarea className="adm-textarea" rows={5} value={descText} onChange={e => setDescText(e.target.value)} />
          </Field>
          <Field label="Additional information" hint="One line per item">
            <textarea className="adm-textarea" rows={4} value={addText} onChange={e => setAddText(e.target.value)} />
          </Field>
          <Field label="YouTube videos" hint="One YouTube link or video ID per line. It plays on the product page.">
            <textarea className="adm-textarea" rows={3} value={ytText} onChange={e => setYtText(e.target.value)} />
            {toLines(ytText).some(v => !youtubeId(v)) && <small className="adm-error">One of these is not a YouTube video link, so it will not show on the product page.</small>}
          </Field>
          {form.extraTables.length > 0 && (
            <p className="adm-hint">This product also has {form.extraTables.length} extra table{form.extraTables.length === 1 ? "" : "s"} from the original catalogue. They are kept as imported and are not editable here.</p>
          )}
        </section>

        <div className="adm-form-actions">
          <button className="adm-btn" type="submit" disabled={busy || !data.name || !data.categoryId || (!isNew && !dirty)}>
            {busy ? "Saving…" : isNew ? "Create product" : dirty ? "Save changes" : "Saved"}
          </button>
          <Link className="adm-btn adm-btn-ghost" href="/admin/products">{dirty ? "Cancel" : "Back"}</Link>
          {!isNew && (
            <>
              <button
                className="adm-btn adm-btn-ghost"
                type="button"
                title="Open the public product page with your unsaved-to-site changes"
                onClick={() => window.open(`/products/${q.data?.slug || "product"}?preview=${dbId}`, "_blank")}
              >
                Preview
              </button>
              <button
                className="adm-btn adm-btn-ghost"
                type="button"
                disabled={duplicate.isPending || dirty}
                title={dirty ? "Save or discard your changes first" : "Create a hidden copy of this product"}
                onClick={() => duplicate.mutate({ id: dbId })}
              >
                Duplicate
              </button>
            </>
          )}
          {dirty && <span className="adm-muted adm-small">Unsaved changes</span>}
          {!isNew && (
            <span className="adm-push adm-danger-pair">
              <button
                className="adm-btn adm-btn-ghost"
                type="button"
                disabled={setHidden.isPending || dirty}
                title={dirty ? "Save or discard your changes first" : form.hidden ? "Show this product on the website again" : "Hide this product from the website for now; nothing is deleted"}
                onClick={() => setHidden.mutate({ ids: [dbId], hidden: !form.hidden })}
              >
                {form.hidden ? "Enable product" : "Disable product"}
              </button>
              {isAdmin && (
                <button className="adm-btn adm-btn-danger" type="button" disabled={remove.isPending} onClick={() => void onDelete()}>
                  Delete product
                </button>
              )}
            </span>
          )}
        </div>
      </form>
    </>
  );
}
