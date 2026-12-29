import type { publishes } from "../../drizzle/schema";
import { DEVICES, HIDEABLE, HOME_FIELDS, HOME_SECTIONS, homeText, sectionOrder, SPACE_SIZES, SPACED, type HomeLayout } from "../../shared/homeContent";
import { canon, listCatalogueDiff, type CatalogueChange, type CatalogueEntry } from "./catalogue";

type Snapshot = NonNullable<(typeof publishes.$inferSelect)["snapshot"]>;

/** What a publish changed: products one by one, and the content sections with a line per change. */
export type PublishChanges = {
  products: CatalogueChange[];
  content: { section: string; changes: string[] }[];
};

const SETTING_LABEL: Record<string, string> = {
  phone: "Phone",
  phoneIntl: "Phone for calls",
  whatsapp: "WhatsApp",
  email: "Email",
  address: "Address",
  announcement: "Announcement bar (desktop)",
};

const show = (v: unknown) => {
  const s = Array.isArray(v) ? v.join(", ") : String(v ?? "");
  return s.length > 80 ? `${s.slice(0, 77)}…` : s || "empty";
};

/** Compare two lists by a readable name: added, removed, edited, or only moved. */
function listDiff<T>(now: T[], before: T[], nameOf: (row: T) => string): string[] {
  const keyed = (rows: T[]) => {
    const seen = new Map<string, number>();
    return new Map(
      rows.map(r => {
        const name = nameOf(r);
        const n = (seen.get(name) ?? 0) + 1;
        seen.set(name, n);
        return [n > 1 ? `${name} (${n})` : name, r] as const;
      })
    );
  };
  const a = keyed(now);
  const b = keyed(before);
  const out: string[] = [];
  a.forEach((row, name) => {
    if (!b.has(name)) out.push(`Added: ${name}`);
    else if (canon(row) !== canon(b.get(name))) out.push(`Edited: ${name}`);
  });
  b.forEach((_row, name) => {
    if (!a.has(name)) out.push(`Removed: ${name}`);
  });
  if (!out.length && canon([...a.keys()]) !== canon([...b.keys()])) out.push("Order changed");
  return out;
}

const partName = (id: string) => (id === "facts" ? "The four facts" : (HOME_SECTIONS.find(s => s.id === id)?.title ?? id));

function layoutDiff(now?: HomeLayout, before?: HomeLayout): string[] {
  const out: string[] = [];
  if (sectionOrder(now).join() !== sectionOrder(before).join()) out.push(`Order of the sections: ${sectionOrder(now).map(partName).join(", ")}`);
  for (const id of HIDEABLE) {
    const hidden = Boolean(now?.hidden?.includes(id));
    if (hidden !== Boolean(before?.hidden?.includes(id))) out.push(`${partName(id)}: ${hidden ? "hidden" : "shown"}`);
  }
  for (const id of SPACED) {
    for (const side of ["top", "bottom"] as const) {
      const a = now?.space?.[id]?.[side];
      const b = before?.space?.[id]?.[side];
      const label = (v?: keyof typeof SPACE_SIZES) => (v ? SPACE_SIZES[v].label.toLowerCase() : "as designed");
      if (a !== b) out.push(`${partName(id)}, space ${side === "top" ? "above" : "below"}: ${label(b)} → ${label(a)}`);
    }
  }
  return out;
}

/** The content sections that differ. A section one of the two never recorded is left out. */
export function listContentDiff(now: Snapshot, before: Snapshot): PublishChanges["content"] {
  const out: PublishChanges["content"] = [];
  const add = (section: string, changes: string[]) => changes.length && out.push({ section, changes });

  if (now.settings && before.settings) {
    const a = now.settings as Record<string, unknown>;
    const b = before.settings as Record<string, unknown>;
    add(
      "Site settings",
      Object.entries(SETTING_LABEL)
        .filter(([k]) => canon(a[k] || "") !== canon(b[k] || ""))
        .map(([k, label]) => `${label}: ${show(b[k])} → ${show(a[k])}`)
    );
  }
  // The file holds picture names; show the product each one belongs to.
  const owner = (s: Snapshot) => (image: string) =>
    s.products.find(p => [p.mainImage, ...(p.images ?? [])].some(im => im?.replace(/\.[^.]+$/, "") === image))?.name ?? image;
  const slideName = (s: { title: string; em: string }) => `${s.title} ${s.em}`.trim();
  for (const device of DEVICES) {
    const name = device === "desktop" ? "Desktop" : "Mobile";
    const a = now.homeContent?.[device];
    const b = before.homeContent?.[device];
    // A mobile list that is left out is the same as the desktop one.
    const own = device === "mobile" ? { now: now.homeContent?.mobile, before: before.homeContent?.mobile } : {};
    if (now.heroSlides && before.heroSlides) {
      add(`${name} home page, banner slides`, listDiff(own.now?.slides ?? now.heroSlides, own.before?.slides ?? before.heroSlides, slideName));
    }
    if (now.homeFeatured && before.homeFeatured) {
      const names = (s: Snapshot, list: string[]) => list.map(owner(s));
      add(
        `${name} home page, featured products`,
        listDiff(names(now, own.now?.featured ?? now.homeFeatured), names(before, own.before?.featured ?? before.homeFeatured), n => n)
      );
    }
    add(`${name} home page, texts and pictures`, [...HOME_FIELDS]
      .filter(([k]) => homeText(a?.texts, k) !== homeText(b?.texts, k))
      .map(([k, f]) => `${f.section}, ${f.label.toLowerCase()}: ${show(homeText(b?.texts, k))} → ${show(homeText(a?.texts, k))}`));
    add(`${name} home page, layout`, layoutDiff(a?.layout, b?.layout));
    if (device === "mobile") {
      const bar = (s: Snapshot) => s.homeContent?.mobile?.announcement ?? s.settings?.announcement ?? "";
      if (bar(now) !== bar(before)) add("Mobile announcement bar", [`${show(bar(before))} → ${show(bar(now))}`]);
    }
  }
  if (now.jobs && before.jobs) add("Job openings", listDiff(now.jobs, before.jobs, j => j.title));
  if (now.reviews && before.reviews) add("Reviews", listDiff(now.reviews, before.reviews, r => [r[0], r[2]].filter(Boolean).join(", ")));
  if (now.photos && before.photos) {
    // Rows point at products by position, which moves when products are added.
    const rows = (s: Snapshot) => s.photos.map(([i, image, price]) => ({ name: s.products[i]?.name ?? image, image, price }));
    add("Photos page", listDiff(rows(now), rows(before), r => r.name));
  }
  return out;
}

export function diffSnapshots(now: Snapshot, before: Snapshot): PublishChanges {
  return {
    products: listCatalogueDiff(now.products as CatalogueEntry[], before.products as CatalogueEntry[]),
    content: listContentDiff(now, before),
  };
}

/** One line for the history table and the activity log, e.g. "3 products edited, 1 added · Reviews". */
export function summarise(c: PublishChanges): string {
  const n = (kind: CatalogueChange["kind"]) => c.products.filter(p => p.kind === kind).length;
  const parts = (
    [
      ["changed", "edited"],
      ["added", "added"],
      ["removed", "removed or disabled"],
    ] as const
  )
    .filter(([kind]) => n(kind) > 0)
    .map(([kind, word]) => `${n(kind)} ${word}`);
  const products = parts.length ? `Products: ${parts.join(", ")}` : "";
  return [products, ...c.content.map(s => s.section)].filter(Boolean).join(" · ") || "No visible changes";
}
