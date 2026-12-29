import { useMemo, useState } from "react";
import { trpc } from "@/lib/trpc";
import { useUi } from "./ui";

const fmtSize = (n: number) =>
  n >= 1024 * 1024
    ? `${(n / 1024 / 1024).toFixed(1)} MB`
    : `${Math.max(1, Math.round(n / 1024))} KB`;

/** Pictures uploaded from the admin panel; the others came with the website and only admins delete them. */
const UPLOADED = /^\d{13}-[a-f0-9]{24}\.webp$/;

type ProductRef = { name: string; category: string };
type Row = {
  name: string;
  size: number;
  usedBy: number;
  onSite: boolean;
  products: ProductRef[];
  sections: string[];
  unused: boolean;
};
type View = "sections" | "products" | "unused" | "all";
type Group = { key: string; title: string; note?: string; rows: Row[] };

/** Website order first; anything else follows alphabetically. */
const SECTION_ORDER = [
  "Home",
  "About",
  "Products",
  "Product pages",
  "Contact",
  "Photos",
  "Careers",
  "Reviews",
  "Legal",
  "Request status",
  "Site map",
  "Page not found",
  "Header & footer",
  "Site-wide",
  "Admin panel",
];
const sectionRank = (s: string) => {
  const i = SECTION_ORDER.indexOf(s);
  return i < 0 ? SECTION_ORDER.length : i;
};
/** Big groups start closed so the page stays quick to scan. */
const OPEN_LIMIT = 48;

function usage(f: Row): string {
  if (f.unused) return "unused";
  const parts: string[] = [];
  if (f.sections.length) parts.push(f.sections.join(", "));
  if (f.products.length)
    parts.push(
      f.products.length === 1 ? "1 product" : `${f.products.length} products`
    );
  if (!parts.length)
    parts.push(
      f.usedBy > 0
        ? `used by ${f.usedBy}`
        : "on the live site or a rollback copy"
    );
  return parts.join(" · ");
}

/** Every image on the server, grouped by website section or product, with the unused ones easy to find. */
export function Media() {
  const { toast, confirm } = useUi();
  const me = trpc.auth.me.useQuery();
  const isAdmin = me.data?.role === "admin";
  const utils = trpc.useUtils();
  const [view, setView] = useState<View>("sections");
  const [q, setQ] = useState("");
  const [picked, setPicked] = useState<Set<string>>(new Set());
  const list = trpc.media.list.useQuery(undefined, { staleTime: 30_000 });
  const remove = trpc.media.remove.useMutation({
    onSuccess: ({ deleted, kept }) => {
      void utils.media.list.invalidate();
      setPicked(new Set());
      if (deleted) toast(deleted === 1 ? "Image deleted." : `${deleted} images deleted.`);
      if (kept.length)
        toast(
          kept.length === 1
            ? `${kept[0].name} was kept: ${kept[0].reason}.`
            : `${kept.length} images were kept, for example ${kept[0].name}: ${kept[0].reason}.`,
          "error"
        );
    },
    onError: e => toast(e.message, "error"),
  });

  const all = (list.data ?? []) as Row[];
  const counts = useMemo(
    () => ({
      sections: all.filter(f => f.sections.length > 0).length,
      products: all.filter(f => f.products.length > 0).length,
      unused: all.filter(f => f.unused).length,
    }),
    [all]
  );

  const needle = q.trim().toLowerCase();
  const matches = (f: Row, groupTitle = "") =>
    !needle ||
    f.name.toLowerCase().includes(needle) ||
    groupTitle.toLowerCase().includes(needle) ||
    f.products.some(p => p.name.toLowerCase().includes(needle)) ||
    f.sections.some(s => s.toLowerCase().includes(needle));

  const groups = useMemo<Group[]>(() => {
    if (view === "sections") {
      const by = new Map<string, Row[]>();
      for (const f of all)
        for (const s of f.sections)
          (by.get(s) ?? by.set(s, []).get(s)!).push(f);
      return [...by.entries()]
        .sort(
          ([a], [b]) => sectionRank(a) - sectionRank(b) || a.localeCompare(b)
        )
        .map(([s, rows]) => ({
          key: s,
          title: s,
          rows: rows.filter(f => matches(f, s)),
        }));
    }
    if (view === "products") {
      const by = new Map<string, { ref: ProductRef; rows: Row[] }>();
      for (const f of all)
        for (const p of f.products)
          (
            by.get(p.name) ?? by.set(p.name, { ref: p, rows: [] }).get(p.name)!
          ).rows.push(f);
      return [...by.values()]
        .sort(
          (a, b) =>
            a.ref.category.localeCompare(b.ref.category) ||
            a.ref.name.localeCompare(b.ref.name)
        )
        .map(({ ref, rows }) => ({
          key: ref.name,
          title: ref.name,
          note: ref.category,
          rows: rows.filter(f => matches(f, `${ref.name} ${ref.category}`)),
        }));
    }
    const rows = all.filter(
      f => (view === "unused" ? f.unused : true) && matches(f)
    );
    return [{ key: view, title: "", rows }];
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [all, view, needle]);
  const shown = groups.filter(g => g.rows.length > 0);
  const total = shown.reduce((n, g) => n + g.rows.length, 0);

  const canDelete = (f: Row) => f.unused && (isAdmin || UPLOADED.test(f.name));
  // Only what is on screen can be selected, so nothing out of sight is deleted.
  const selectable = view === "unused" || view === "all" ? (shown[0]?.rows ?? []).filter(canDelete) : [];
  const selected = selectable.filter(f => picked.has(f.name));
  const toggle = (name: string) =>
    setPicked(old => {
      const next = new Set(old);
      if (!next.delete(name)) next.add(name);
      return next;
    });

  async function onDelete(names: string[]) {
    const one = names.length === 1;
    const ok = await confirm({
      title: one ? `Delete ${names[0]}?` : `Delete ${names.length} images?`,
      body: `No product, page, live site or rollback copy uses ${one ? "this image" : "these images"}. This cannot be undone.`,
      confirmLabel: one ? "Delete image" : `Delete ${names.length} images`,
      danger: true,
    });
    if (ok) remove.mutate({ names });
  }

  const grid = (rows: Row[]) => (
    <div className="adm-media-grid">
      {rows.map(f => (
        <div
          key={f.name}
          className={`adm-media-cell${f.unused ? " is-unused" : ""}${selected.includes(f) ? " is-picked" : ""}`}
        >
          {selectable.includes(f) && (
            <label className="adm-media-pick">
              <input
                type="checkbox"
                checked={picked.has(f.name)}
                onChange={() => toggle(f.name)}
                aria-label={`Select ${f.name}`}
              />
            </label>
          )}
          <img
            src={`/images/${f.name}`}
            alt=""
            loading="lazy"
            onError={e =>
              ((e.target as HTMLImageElement).style.display = "none")
            }
          />
          <div className="adm-media-meta">
            <span className="adm-media-name" title={f.name}>
              {f.name}
            </span>
            <span
              className="adm-muted adm-small"
              title={f.products.map(p => p.name).join("\n") || undefined}
            >
              {fmtSize(f.size)} · {usage(f)}
            </span>
          </div>
          {canDelete(f) && (
            <button
              className="adm-btn adm-btn-sm adm-btn-danger"
              type="button"
              disabled={remove.isPending}
              onClick={() => void onDelete([f.name])}
            >
              Delete
            </button>
          )}
        </div>
      ))}
    </div>
  );

  const tabs: [View, string, number][] = [
    ["sections", "By section", counts.sections],
    ["products", "By product", counts.products],
    ["unused", "Unused", counts.unused],
    ["all", "All", all.length],
  ];

  return (
    <>
      <div className="adm-head">
        <div>
          <h1>Media library</h1>
          <p className="adm-muted">
            {list.data
              ? `${all.length} image${all.length === 1 ? "" : "s"} on the server · ${counts.sections} on website sections · ${counts.products} product photos · ${counts.unused} unused`
              : "Loading…"}
          </p>
        </div>
      </div>

      <div className="adm-tabs" role="tablist">
        {tabs.map(([v, label, n]) => (
          <button
            key={v}
            type="button"
            role="tab"
            aria-selected={view === v}
            className={view === v ? "on" : ""}
            onClick={() => {
              setView(v);
              setPicked(new Set());
            }}
          >
            {label} <span>{n}</span>
          </button>
        ))}
      </div>

      <div className="adm-filters">
        <div className="adm-search">
          <input
            className="adm-input"
            type="search"
            placeholder={
              view === "products"
                ? "Search product or file name"
                : view === "sections"
                  ? "Search section or file name"
                  : "Search file name"
            }
            value={q}
            onChange={e => setQ(e.target.value)}
          />
        </div>
      </div>

      {selectable.length > 0 && (
        <label className="adm-check">
          <input
            type="checkbox"
            checked={selected.length === selectable.length}
            ref={el => {
              if (el) el.indeterminate = selected.length > 0 && selected.length < selectable.length;
            }}
            onChange={e => setPicked(new Set(e.target.checked ? selectable.map(f => f.name) : []))}
          />
          Select all {selectable.length} unused image{selectable.length === 1 ? "" : "s"}
        </label>
      )}
      {selected.length > 0 && (
        <div className="adm-bulkbar" role="region" aria-label="Selected images">
          <strong>
            {selected.length} selected ({fmtSize(selected.reduce((n, f) => n + f.size, 0))})
          </strong>
          <button
            className="adm-btn adm-btn-sm adm-btn-danger"
            type="button"
            disabled={remove.isPending}
            onClick={() => void onDelete(selected.map(f => f.name))}
          >
            {remove.isPending ? "Deleting…" : "Delete selected"}
          </button>
          <button className="adm-btn adm-btn-sm" type="button" disabled={remove.isPending} onClick={() => setPicked(new Set())}>
            Clear selection
          </button>
        </div>
      )}

      {list.isError && <p className="adm-error">{list.error.message}</p>}
      {list.data && total === 0 && (
        <div className="adm-card adm-empty">
          <h2>
            {view === "unused" && !needle
              ? "No unused images"
              : "No images match"}
          </h2>
          {view === "unused" && !needle && (
            <p className="adm-muted">
              Every image is used by a product, a website section or the live
              site.
            </p>
          )}
        </div>
      )}

      {view === "sections" || view === "products" ? (
        <div className="adm-media-groups">
          {view === "products" && shown.length > 0 && (
            <p className="adm-muted adm-small">
              {shown.length} product{shown.length === 1 ? "" : "s"} · click a
              product to show its images
            </p>
          )}
          {shown.map(g => (
            <details
              key={`${view}:${g.key}:${needle}`}
              className="adm-media-group"
              open={
                needle !== "" ||
                (view === "sections" && g.rows.length <= OPEN_LIMIT)
              }
            >
              <summary>
                <span className="adm-media-group-label">
                  <span className="adm-media-group-title">{g.title}</span>
                  {g.note && (
                    <span className="adm-muted adm-small">{g.note}</span>
                  )}
                </span>
                <span className="adm-media-group-count">{g.rows.length}</span>
              </summary>
              {grid(g.rows)}
            </details>
          ))}
        </div>
      ) : (
        shown[0] && grid(shown[0].rows)
      )}
    </>
  );
}
