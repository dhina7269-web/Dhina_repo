import { beforeEach, describe, expect, it, vi } from "vitest";
import { heroSlides, homeFeatured, products, siteSettings } from "../../drizzle/schema";

/** A tiny in-memory stand-in for the database: enough for the home page editor. */
type Row = Record<string, unknown>;
const tables = vi.hoisted(() => new Map<unknown, Record<string, unknown>[]>());

vi.mock("../db", () => {
  const rowsOf = (t: unknown) => tables.get(t) ?? (tables.set(t, []), tables.get(t)!);
  const idIn = (cond: unknown): unknown[] => {
    const found: unknown[] = [];
    const walk = (c: unknown) => {
      if (Array.isArray(c)) return c.forEach(walk);
      if (!c || typeof c !== "object") return;
      if ("encoder" in c && "value" in c) found.push((c as { value: unknown }).value);
      else if ("queryChunks" in c) walk((c as { queryChunks: unknown[] }).queryChunks);
    };
    walk(cond);
    return found;
  };
  const query = (run: (ids?: unknown[]) => unknown) => {
    let ids: unknown[] | undefined;
    const q: Record<string, unknown> = { then: (ok: (v: unknown) => unknown, no: (e: unknown) => unknown) => Promise.resolve().then(() => run(ids)).then(ok, no) };
    for (const m of ["limit", "orderBy", "for", "returning", "onConflictDoNothing", "onConflictDoUpdate", "leftJoin", "innerJoin"]) {
      q[m] = (arg?: { set?: Row }) => {
        if (m === "onConflictDoUpdate") q.set = arg?.set;
        return q;
      };
    }
    q.where = (c: unknown) => ((ids = idIn(c)), q);
    return q;
  };
  const db = {
    select: (fields?: Row) => ({
      from: (t: unknown) =>
        query(ids => {
          const rows = structuredClone(rowsOf(t)).filter(r => !ids?.length || ids.includes(r.id));
          if (fields && "n" in fields) return [{ n: rows.length }];
          return rows.sort((a, b) => Number(a.sortOrder ?? a.position ?? 0) - Number(b.sortOrder ?? b.position ?? 0));
        }),
    }),
    insert: (t: unknown) => ({
      values: (v: Row | Row[]) => {
        const q = query(() => {
          const rows = rowsOf(t);
          return [v].flat().map(r => {
            const old = rows.find(x => x.id === r.id && r.id !== undefined);
            if (old) return Object.assign(old, q.set ?? {});
            const row = { id: Math.max(0, ...rows.map(x => Number(x.id))) + 1, active: true, ...r };
            rows.push(row);
            return row;
          });
        }) as Record<string, unknown>;
        return q;
      },
    }),
    update: (t: unknown) => ({
      set: (v: Row) => query(ids => rowsOf(t).filter(r => ids?.includes(r.id)).map(r => Object.assign(r, structuredClone(v)))),
    }),
    delete: (t: unknown) =>
      query(ids => {
        const gone = rowsOf(t).filter(r => !ids || ids.includes(r.id));
        tables.set(t, rowsOf(t).filter(r => !gone.includes(r)));
        return gone;
      }),
    transaction: (fn: (tx: unknown) => unknown) => fn(db),
  };
  return { requireDb: async () => db, getDb: async () => db };
});

const { contentRouter } = await import("./router");
const { exportHeroSlides, exportHomeContent, exportHomeFeatured } = await import("./store");
const api = contentRouter.createCaller({ user: { id: 1, role: "admin" } } as never);
const slide = (title: string) => ({ image: null, tone: "dark" as const, position: "", title, em: "", subtitle: "", active: true });
const titles = async (device: "desktop" | "mobile") => (await api.hero.list({ device })).map(s => s.title);

beforeEach(() => {
  tables.clear();
  tables.set(heroSlides, [
    { id: 1, ...slide("One"), sortOrder: 0 },
    { id: 2, ...slide("Two"), sortOrder: 1 },
  ]);
  tables.set(products, [1, 2, 3].map(id => ({ id, name: `P${id}`, mainImage: `p${id}.webp`, images: [`p${id}.webp`], active: true })));
  tables.set(homeFeatured, [{ id: 1, productId: 1, position: 0 }]);
  tables.set(siteSettings, [{ id: 1, announcement: "Hello", homeContent: null }]);
});

describe("desktop and mobile home pages stay apart", () => {
  it("publishes nothing extra while nothing was changed", async () => {
    expect(await exportHomeContent()).toEqual({});
  });

  it("a desktop slide change leaves the mobile slides as they were", async () => {
    await api.hero.update({ device: "desktop", id: 1, title: "Desktop one" });
    await api.hero.create({ device: "desktop", ...slide("Three") });
    await api.hero.remove({ device: "desktop", id: 2 });
    expect(await titles("desktop")).toEqual(["Desktop one", "Three"]);
    expect(await titles("mobile")).toEqual(["One", "Two"]);
    expect((await exportHomeContent()).mobile?.slides?.map(s => s.title)).toEqual(["One", "Two"]);
  });

  it("a mobile slide change leaves the desktop slides as they were", async () => {
    await api.hero.update({ device: "mobile", id: 1, title: "Mobile one" });
    await api.hero.create({ device: "mobile", ...slide("Mobile three") });
    await api.hero.reorder({ device: "mobile", ids: [3, 1, 2] });
    await api.hero.remove({ device: "mobile", id: 2 });
    expect(await titles("mobile")).toEqual(["Mobile three", "Mobile one"]);
    expect(await titles("desktop")).toEqual(["One", "Two"]);
    expect((await exportHeroSlides()).map(s => s.title)).toEqual(["One", "Two"]);
  });

  it("keeps featured products apart, both ways", async () => {
    await api.home.setFeatured({ device: "desktop", productIds: [2] });
    expect(await api.home.featured({ device: "mobile" })).toEqual([1]);
    await api.home.setFeatured({ device: "mobile", productIds: [3, 1] });
    expect(await api.home.featured({ device: "desktop" })).toEqual([2]);
    expect((await exportHomeContent()).mobile?.featured).toEqual(["p3", "p1"]);
    expect(await exportHomeFeatured()).toEqual(["p2"]);
  });

  it("keeps texts and layout apart", async () => {
    await api.home.save({ device: "desktop", texts: { "cta.button": "Desktop button" }, layout: { hidden: ["videos"] } });
    await api.home.save({ device: "mobile", texts: { "cta.button": "Mobile button" }, layout: { order: ["cta"], space: { cta: { top: "large" } } } });
    expect(await exportHomeContent()).toEqual({
      desktop: { texts: { "cta.button": "Desktop button" }, layout: { hidden: ["videos"] } },
      mobile: {
        texts: { "cta.button": "Mobile button" },
        layout: { order: ["cta", "categories", "range", "steps", "videos", "reviews"], space: { cta: { top: "large" } } },
      },
    });
  });

  it("keeps the announcement apart", async () => {
    const base = { phone: "1", phoneIntl: "1", whatsapp: "", email: "", address: [], alertTo: "" };
    await api.settings.update({ ...base, announcement: "Desktop news", announcementMobile: "Hello" });
    expect((await exportHomeContent()).mobile?.announcement).toBe("Hello");
    await api.settings.update({ ...base, announcement: "Desktop news", announcementMobile: "" });
    expect(await api.settings.get()).toMatchObject({ announcement: "Desktop news", announcementMobile: "" });
  });
});
