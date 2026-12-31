import { TRPCError } from "@trpc/server";
import { listPriceHistory } from "./priceHistory";
import { z } from "zod";
import { GAPS } from "@shared/gaps";
import { HSN_RE } from "@shared/quote";
import { adminProcedure, protectedProcedure, router } from "../_core/trpc";
import { latestPublish, pendingPublishChanges, publishChanges, publishCatalogue, rollbackPublish } from "./publish";
import {
  availabilityInput,
  bulkPriceUpdate,
  bulkUpdateProducts,
  createProduct,
  deleteProduct,
  duplicateProduct,
  fillCategory,
  fillProduct,
  gapCounts,
  gapFillInput,
  gapQueue,
  getProduct,
  listCategories,
  listProducts,
  listInput,
  productInput,
  searchSuggestions,
  updateProduct,
  visibilityCounts,
} from "./store";

const idInput = z.object({ id: z.number().int().positive() });

export const productsRouter = router({
  categories: protectedProcedure.query(() => listCategories()),

  list: protectedProcedure.input(listInput).query(async ({ input }) => {
    const pageSize = 25;
    const { rows, total } = await listProducts(input, pageSize);
    return { rows, total, page: input.page, pageSize };
  }),

  counts: protectedProcedure.query(() => visibilityCounts()),

  // ---------- fix list: products with details missing ----------
  gapCounts: protectedProcedure.query(() => gapCounts()),
  gapQueue: protectedProcedure.input(z.object({ gap: z.enum(GAPS) })).query(({ input }) => gapQueue(input.gap)),
  fill: protectedProcedure.input(idInput.extend({ patch: gapFillInput })).mutation(async ({ ctx, input }) => {
    if (!Object.values(input.patch).some(v => v !== undefined)) throw new TRPCError({ code: "BAD_REQUEST", message: "Nothing to save." });
    if (!(await fillProduct(input.id, input.patch, ctx.user.id))) throw new TRPCError({ code: "NOT_FOUND", message: "Product not found." });
    return { success: true } as const;
  }),
  fillCategory: protectedProcedure
    .input(
      z.object({ categoryId: z.number().int().positive() }).and(
        z.union([
          z.object({ availability: availabilityInput.exclude([""]) }).strip(),
          z.object({ hsn: z.string().trim().regex(HSN_RE, "An HSN code is 4 to 8 digits.") }).strip(),
        ])
      )
    )
    .mutation(async ({ ctx, input }) => {
      const patch = "hsn" in input ? { hsn: input.hsn } : { availability: input.availability };
      return { count: await fillCategory(input.categoryId, patch, ctx.user.id) };
    }),

  searchSuggestions: protectedProcedure
    .input(z.object({ q: z.string().trim().min(1).max(200) }))
    .query(async ({ input }) => searchSuggestions(input.q)),

  get: protectedProcedure.input(idInput).query(async ({ input }) => {
    const p = await getProduct(input.id);
    if (!p) throw new TRPCError({ code: "NOT_FOUND", message: "Product not found." });
    return p;
  }),

  create: protectedProcedure.input(productInput).mutation(async ({ ctx, input }) => {
    try {
      const id = await createProduct(input, ctx.user.id);
      return { id };
    } catch (e) {
      throw new TRPCError({ code: "BAD_REQUEST", message: e instanceof Error ? e.message : "Could not create." });
    }
  }),

  update: protectedProcedure
    .input(
      productInput.extend({
        id: z.number().int().positive(),
        /** updatedAt as the editor loaded it; a newer one means someone else saved meanwhile. */
        expectedUpdatedAt: z.string().datetime().optional(),
      })
    )
    .mutation(async ({ ctx, input }) => {
      const { id, expectedUpdatedAt, ...fields } = input;
      let result: Awaited<ReturnType<typeof updateProduct>>;
      try {
        result = await updateProduct(id, fields, ctx.user.id, expectedUpdatedAt ? new Date(expectedUpdatedAt) : undefined);
      } catch (e) {
        throw new TRPCError({ code: "BAD_REQUEST", message: e instanceof Error ? e.message : "Could not save." });
      }
      if (result === "not_found") throw new TRPCError({ code: "NOT_FOUND", message: "Product not found." });
      if (result === "conflict") {
        throw new TRPCError({
          code: "CONFLICT",
          message: "Someone else saved this product while you were editing it. Reload to see their changes, then make yours again.",
        });
      }
      return result;
    }),

  /** Hide, show or move several products at once. */
  bulkUpdate: protectedProcedure
    .input(
      z.object({
        ids: z.array(z.number().int().positive()).min(1).max(100),
        hidden: z.boolean().optional(),
        categoryId: z.number().int().positive().optional(),
        availability: availabilityInput.optional(),
      })
    )
    .mutation(async ({ ctx, input }) => {
      const { ids, ...patch } = input;
      if (patch.hidden === undefined && patch.categoryId === undefined && patch.availability === undefined) {
        throw new TRPCError({ code: "BAD_REQUEST", message: "Choose what to change." });
      }
      return bulkUpdateProducts(ids, patch, ctx.user.id);
    }),

  /** Raise or lower prices of the selected products by a percentage. */
  bulkPrice: protectedProcedure
    .input(
      z.object({
        ids: z.array(z.number().int().positive()).min(1).max(100),
        percent: z.number().min(-95).max(1000),
      })
    )
    .mutation(async ({ ctx, input }) => bulkPriceUpdate(input.ids, input.percent, ctx.user.id)),

  /** Copy a product as a hidden draft to edit into a similar one. */
  duplicate: protectedProcedure.input(idInput).mutation(async ({ ctx, input }) => {
    const id = await duplicateProduct(input.id, ctx.user.id);
    if (id === "not_found") throw new TRPCError({ code: "NOT_FOUND", message: "Product not found." });
    return { id };
  }),

  remove: adminProcedure.input(idInput).mutation(async ({ ctx, input }) => {
    const p = await getProduct(input.id);
    if (!p) throw new TRPCError({ code: "NOT_FOUND", message: "Product not found." });
    await deleteProduct(input.id, ctx.user.id);
    return { success: true } as const;
  }),

  /** Start rebuilding the site from the database (runs in the background). */
  publish: adminProcedure.mutation(({ ctx }) => publishCatalogue(ctx.user.id)),

  /** Start restoring the site files from a past publish (runs in the background). */
  rollback: adminProcedure
    .input(z.object({ publishId: z.number().int().positive() }))
    .mutation(({ ctx, input }) => rollbackPublish(input.publishId, ctx.user.id)),

  /** The newest publish job, polled while one is running. */
  /** Every recorded price or unit change for one product, newest first. */
  priceHistory: protectedProcedure.input(idInput).query(({ input }) => listPriceHistory(input.id)),

  /** What the next publish will change, product by product. */
  pendingChanges: protectedProcedure.query(() => pendingPublishChanges()),

  /** What one entry of the publish history changed on the site. */
  publishChanges: protectedProcedure.input(z.object({ id: z.number().int().positive() })).query(({ input }) => publishChanges(input.id)),

  publishState: protectedProcedure.query(() => latestPublish()),
});
