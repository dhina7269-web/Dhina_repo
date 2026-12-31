import { TRPCError } from "@trpc/server";
import { z } from "zod";
import { adminProcedure, protectedProcedure, router } from "../_core/trpc";
import { requireDb } from "../db";
import {
  galleryPhotos,
  heroSlides,
  homeFeatured,
  homeImageSlots,
  jobs,
  reviews,
} from "../../drizzle/schema";
import { eq } from "drizzle-orm";
import { logActivity } from "../activity/store";
import { MAILED_STEPS } from "@shared/customerOptions";
import { cleanLayout, cleanTexts, HIDEABLE, MOVABLE, SPACED, type HomeLayout, type SpaceSize } from "@shared/homeContent";
import {
  contentStore,
  changeMobileSlides,
  getCustomerOptions,
  getStoredHome,
  getSettings,
  listGalleryPhotos,
  listDesktopSlides,
  listHomeFeatured,
  listHomeImageSlots,
  listJobs,
  listProductOptions,
  listReviews,
  keepMobileCopy,
  listMobileSlides,
  saveHomeVersion,
  updateStoredHome,
  saveCustomerOptions,
  saveSettings,
} from "./store";

const idInput = z.object({ id: z.number().int().positive() });
const idsInput = z.object({ ids: z.array(z.number().int().positive()).min(1).max(500) });

function notFound(what: string): never {
  throw new TRPCError({ code: "NOT_FOUND", message: `${what} not found.` });
}

const jobInput = z.object({
  title: z.string().trim().min(1).max(200),
  location: z.string().trim().max(300).optional(),
  points: z.array(z.string().trim().min(1).max(1000)).max(50),
  requirements: z.array(z.string().trim().min(1).max(1000)).max(50).optional(),
  active: z.boolean().optional(),
  onHold: z.boolean().optional(),
});

const reviewInput = z.object({
  name: z.string().trim().min(1).max(160),
  place: z.string().trim().max(200).optional(),
  reviewDate: z.string().trim().max(40).optional(),
  rating: z.number().int().min(1).max(5),
  product: z.string().trim().max(300).optional(),
  comment: z.string().trim().max(5000).optional(),
  reply: z.string().trim().max(5000).optional(),
  visible: z.boolean().optional(),
});

const slideInput = z.object({
  image: z.string().trim().max(255).nullable().optional(),
  tone: z.enum(["dark", "light"]),
  position: z.string().trim().max(60).optional(),
  title: z.string().trim().min(1).max(300),
  em: z.string().trim().max(300).optional(),
  subtitle: z.string().trim().max(500).optional(),
  active: z.boolean().optional(),
});

/** Which version of the home page an edit is for. */
const deviceInput = z.object({ device: z.enum(["desktop", "mobile"]) });
const sizeInput = z.enum(["none", "small", "medium", "large", "huge"] satisfies SpaceSize[]).optional();
const layoutInput = z.object({
  order: z.array(z.enum(MOVABLE)).max(20).optional(),
  hidden: z.array(z.enum(HIDEABLE)).max(20).optional(),
  space: z.partialRecord(z.enum(SPACED), z.object({ top: sizeInput, bottom: sizeInput })).optional(),
});

/** Generic single-row update: patch fields, bump updatedAt, log it. */
async function patch<T extends { id: number; updatedAt?: Date }>(
  table: typeof jobs | typeof reviews | typeof heroSlides | typeof galleryPhotos,
  id: number,
  patchData: Record<string, unknown>,
  userId: number,
  label: string
) {
  const db = await requireDb();
  const rows = await db.update(table).set({ ...patchData, updatedAt: new Date() } as never).where(eq(table.id, id)).returning();
  const row = rows[0] as T | undefined;
  if (!row) notFound(label);
  await logActivity({ action: "updated", entityType: "content", entityId: id, userId, changes: { content: label } });
  return row;
}

export const contentRouter = router({
  // ---------- settings ----------
  settings: router({
    get: protectedProcedure.query(async () => {
      const settings = await getSettings();
      const mobile = (await getStoredHome()).mobile?.announcement;
      return { ...settings, announcementMobile: mobile ?? settings.announcement ?? "" };
    }),
    // Alert recipient and public contact details: admins only.
    update: adminProcedure
      .input(
        z.object({
          phone: z.string().trim().max(60),
          phoneIntl: z.string().trim().max(60),
          whatsapp: z.string().trim().max(60),
          email: z.string().trim().max(320),
          address: z.array(z.string().trim().max(300)).max(20),
          alertTo: z.string().trim().max(500),
          announcement: z.string().trim().max(300).default(""),
          announcementMobile: z.string().trim().max(300).optional(),
        })
      )
      .mutation(async ({ ctx, input }) => {
        const { announcementMobile, ...settings } = input;
        const saved = await saveSettings(settings, ctx.user.id);
        if (announcementMobile !== undefined) {
          const own = (await getStoredHome()).mobile?.announcement;
          if (announcementMobile !== (own ?? saved.announcement ?? "")) {
            await updateStoredHome(home => {
              home.mobile = { ...home.mobile, announcement: announcementMobile };
            });
          }
        }
        return saved;
      }),
  }),

  // ---------- customer options ----------
  customerOptions: router({
    get: protectedProcedure.query(() => getCustomerOptions()),
    update: adminProcedure
      .input(
        z.object({
          emailCode: z.boolean(),
          trackPage: z.boolean(),
          cancel: z.boolean(),
          statusMails: z.array(z.enum(MAILED_STEPS)).max(MAILED_STEPS.length),
          brochure: z.boolean(),
        })
      )
      .mutation(async ({ ctx, input }) => {
        await saveCustomerOptions(input, ctx.user.id);
        return input;
      }),
  }),

  // ---------- shared ----------
  productOptions: protectedProcedure.query(() => listProductOptions()),

  // ---------- jobs ----------
  jobs: router({
    list: protectedProcedure.query(() => listJobs()),
    create: protectedProcedure
      .input(jobInput)
      .mutation(async ({ ctx, input }) => {
        const db = await requireDb();
        const [{ id }] = await db.insert(jobs).values({ ...input, position: 9999 }).returning({ id: jobs.id });
        await logActivity({ action: "created", entityType: "content", entityId: id, userId: ctx.user.id, changes: { content: `job: ${input.title}` } });
        return { id };
      }),
    update: protectedProcedure
      .input(idInput.merge(jobInput.partial()))
      .mutation(({ ctx, input }) => {
        const { id, ...data } = input;
        return patch(jobs, id, data, ctx.user.id, "job");
      }),
    remove: protectedProcedure.input(idInput).mutation(async ({ ctx, input }) => {
      const r = await contentStore.removeRows(jobs, [input.id], ctx.user.id, "job");
      if (!r.count) notFound("Job");
      return { success: true } as const;
    }),
    reorder: protectedProcedure.input(idsInput).mutation(({ input }) => contentStore.reorder("jobs", input.ids)),
  }),

  // ---------- reviews ----------
  reviews: router({
    list: protectedProcedure.query(() => listReviews()),
    create: protectedProcedure
      .input(reviewInput)
      .mutation(async ({ ctx, input }) => {
        const db = await requireDb();
        const [{ id }] = await db.insert(reviews).values({ ...input, rating: input.rating, position: 9999 }).returning({ id: reviews.id });
        await logActivity({ action: "created", entityType: "content", entityId: id, userId: ctx.user.id, changes: { content: `review: ${input.name}` } });
        return { id };
      }),
    update: protectedProcedure
      .input(idInput.merge(reviewInput.partial()))
      .mutation(({ ctx, input }) => {
        const { id, ...data } = input;
        return patch(reviews, id, data, ctx.user.id, "review");
      }),
    remove: protectedProcedure.input(idInput).mutation(async ({ ctx, input }) => {
      const r = await contentStore.removeRows(reviews, [input.id], ctx.user.id, "review");
      if (!r.count) notFound("Review");
      return { success: true } as const;
    }),
    reorder: protectedProcedure.input(idsInput).mutation(({ input }) => contentStore.reorder("reviews", input.ids)),
  }),

  // ---------- hero slides: the desktop ones are rows, the mobile ones a list of their own ----------
  hero: router({
    list: protectedProcedure.input(deviceInput).query(({ input }) => (input.device === "mobile" ? listMobileSlides() : listDesktopSlides())),
    create: protectedProcedure
      .input(slideInput.merge(deviceInput))
      .mutation(async ({ ctx, input }) => {
        const { device, ...data } = input;
        let id: number;
        if (device === "mobile") {
          id = await changeMobileSlides(slides => {
            if (slides.length >= 50) throw new TRPCError({ code: "BAD_REQUEST", message: "There can be at most 50 slides." });
            const next = Math.max(0, ...slides.map(s => s.id)) + 1;
            const slide = { id: next, image: data.image ?? null, tone: data.tone, position: data.position ?? "", title: data.title, em: data.em ?? "", subtitle: data.subtitle ?? "", active: data.active ?? true };
            return { slides: [...slides, slide], result: next };
          });
        } else {
          await keepMobileCopy("slides");
          const db = await requireDb();
          [{ id }] = await db
            .insert(heroSlides)
            .values({ ...data, em: data.em ?? "", subtitle: data.subtitle ?? "", sortOrder: 9999 })
            .returning({ id: heroSlides.id });
        }
        await logActivity({ action: "created", entityType: "content", entityId: id, userId: ctx.user.id, changes: { content: `${device} banner slide` } });
        return { id };
      }),
    update: protectedProcedure
      .input(idInput.merge(slideInput.partial()).merge(deviceInput))
      .mutation(async ({ ctx, input }) => {
        const { id, device, ...data } = input;
        if (device === "desktop") {
          await keepMobileCopy("slides");
          await patch(heroSlides, id, data, ctx.user.id, "desktop banner slide");
          return { id };
        }
        const given = Object.fromEntries(Object.entries(data).filter(([, v]) => v !== undefined));
        const found = await changeMobileSlides(slides => ({
          slides: slides.map(s => (s.id === id ? { ...s, ...given } : s)),
          result: slides.some(s => s.id === id),
        }));
        if (!found) notFound("Slide");
        await logActivity({ action: "updated", entityType: "content", entityId: id, userId: ctx.user.id, changes: { content: "mobile banner slide" } });
        return { id };
      }),
    remove: protectedProcedure.input(idInput.merge(deviceInput)).mutation(async ({ ctx, input }) => {
      if (input.device === "desktop") {
        await keepMobileCopy("slides");
        const r = await contentStore.removeRows(heroSlides, [input.id], ctx.user.id, "desktop banner slide");
        if (!r.count) notFound("Slide");
      } else {
        const found = await changeMobileSlides(slides => ({ slides: slides.filter(s => s.id !== input.id), result: slides.some(s => s.id === input.id) }));
        if (!found) notFound("Slide");
        await logActivity({ action: "deleted", entityType: "content", entityId: input.id, userId: ctx.user.id, changes: { content: "mobile banner slide" } });
      }
      return { success: true } as const;
    }),
    reorder: protectedProcedure.input(idsInput.merge(deviceInput)).mutation(async ({ input }) => {
      if (input.device === "desktop") {
        await keepMobileCopy("slides");
        await contentStore.reorder("hero", input.ids);
        return;
      }
      const at = (id: number) => (input.ids.includes(id) ? input.ids.indexOf(id) : input.ids.length);
      await changeMobileSlides(slides => ({ slides: [...slides].sort((a, b) => at(a.id) - at(b.id)), result: undefined }));
    }),
  }),

  // ---------- home page ----------
  home: router({
    /** What was changed, desktop and mobile apart (shared/homeContent.ts). */
    content: protectedProcedure.query(async () => {
      const { desktop, mobile } = await getStoredHome();
      const version = (v?: { texts?: Record<string, string>; layout?: HomeLayout }) => ({ texts: v?.texts ?? {}, layout: v?.layout ?? {} });
      return { desktop: version(desktop), mobile: version(mobile) };
    }),
    /** Save the texts, pictures and layout of one version. */
    save: protectedProcedure
      .input(deviceInput.extend({ texts: z.record(z.string().max(60), z.string().max(500)), layout: layoutInput }))
      .mutation(async ({ ctx, input }) => {
        let texts: Record<string, string>;
        try {
          texts = cleanTexts(input.texts);
        } catch (err) {
          throw new TRPCError({ code: "BAD_REQUEST", message: (err as Error).message });
        }
        await saveHomeVersion(input.device, texts, cleanLayout(input.layout), ctx.user.id);
        return { success: true } as const;
      }),
    featured: protectedProcedure
      .input(deviceInput)
      .query(async ({ input }) => (input.device === "mobile" ? (await getStoredHome()).mobile?.featured : undefined) ?? (await listHomeFeatured()).map(r => r.productId)),
    setFeatured: protectedProcedure
      .input(deviceInput.extend({ productIds: z.array(z.number().int().positive()).max(50) }))
      .mutation(async ({ ctx, input }) => {
        const { device, productIds } = input;
        if (device === "mobile") {
          await updateStoredHome(home => {
            home.mobile = { ...home.mobile, featured: productIds };
          });
        } else {
          await keepMobileCopy("featured");
          const db = await requireDb();
          await db.delete(homeFeatured);
          if (productIds.length) await db.insert(homeFeatured).values(productIds.map((productId, i) => ({ productId, position: i })));
        }
        await logActivity({ action: "updated", entityType: "content", entityId: 0, userId: ctx.user.id, changes: { content: `featured products, ${device}` } });
        return { count: productIds.length };
      }),
    slots: protectedProcedure.query(() => listHomeImageSlots()),
    setSlotImage: protectedProcedure
      .input(z.object({ key: z.string().trim().min(1).max(60), image: z.string().trim().max(255).nullable() }))
      .mutation(async ({ ctx, input }) => {
        const db = await requireDb();
        await db
          .insert(homeImageSlots)
          .values({ key: input.key, image: input.image || null, updatedAt: new Date() })
          .onConflictDoUpdate({ target: homeImageSlots.key, set: { image: input.image || null, updatedAt: new Date() } });
        await logActivity({ action: "updated", entityType: "content", entityId: 0, userId: ctx.user.id, changes: { content: `home image slot ${input.key}` } });
        return { success: true } as const;
      }),
  }),

  // ---------- gallery ----------
  gallery: router({
    list: protectedProcedure.query(() => listGalleryPhotos()),
    /** Replace the whole gallery list (order = array order). */
    set: protectedProcedure
      .input(
        z.object({
          rows: z
            .array(
              z.object({
                productId: z.number().int().positive(),
                image: z.string().trim().min(1).max(255),
                priceText: z.string().trim().max(120).optional(),
                visible: z.boolean().optional(),
              })
            )
            .max(2000),
        })
      )
      .mutation(async ({ ctx, input }) => {
        const db = await requireDb();
        // Replace the list in one transaction: if the insert fails, the old gallery stays.
        await db.transaction(async tx => {
          await tx.delete(galleryPhotos);
          if (input.rows.length) {
            await tx.insert(galleryPhotos).values(
              input.rows.map((r, i) => ({
                productId: r.productId,
                image: r.image,
                priceText: r.priceText || null,
                visible: r.visible ?? true,
                position: i,
              }))
            );
          }
        });
        await logActivity({ action: "updated", entityType: "content", entityId: 0, userId: ctx.user.id, changes: { content: `gallery (${input.rows.length} rows)` } });
        return { count: input.rows.length };
      }),
  }),
});

