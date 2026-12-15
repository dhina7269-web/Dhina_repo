import { TRPCError } from "@trpc/server";
import { z } from "zod";
import { adminProcedure, protectedProcedure, router } from "../_core/trpc";
import { publishCatalogue } from "./publish";
import {
  createProduct,
  deleteProduct,
  getProduct,
  listCategories,
  listProducts,
  listInput,
  productInput,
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

  get: protectedProcedure.input(idInput).query(async ({ input }) => {
    const p = await getProduct(input.id);
    if (!p) throw new TRPCError({ code: "NOT_FOUND", message: "Product not found." });
    return p;
  }),

  create: protectedProcedure.input(productInput).mutation(async ({ input }) => {
    const id = await createProduct(input);
    return { id };
  }),

  update: protectedProcedure
    .input(productInput.extend({ id: z.number().int().positive() }))
    .mutation(async ({ input }) => {
      const { id, ...fields } = input;
      const p = await updateProduct(id, fields);
      if (!p) throw new TRPCError({ code: "NOT_FOUND", message: "Product not found." });
      return p;
    }),

  remove: adminProcedure.input(idInput).mutation(async ({ input }) => {
    const p = await getProduct(input.id);
    if (!p) throw new TRPCError({ code: "NOT_FOUND", message: "Product not found." });
    await deleteProduct(input.id);
    return { success: true } as const;
  }),

  /** Rebuild products.json, the card picks, the bundle and the static pages. */
  publish: adminProcedure.mutation(() => publishCatalogue()),
});
