import { TRPCError } from "@trpc/server";
import { asc, eq, sql } from "drizzle-orm";
import { z } from "zod";
import { categories, products } from "../../drizzle/schema";
import { adminProcedure, protectedProcedure, router } from "../_core/trpc";
import { requireDb } from "../db";
import { logActivity } from "../activity/store";

const categoryInput = z.object({
  name: z.string().trim().min(1).max(200),
  page: z.string().trim().max(255).optional(),
  description: z.string().trim().max(5000).optional(),
});

export const categoriesRouter = router({
  list: protectedProcedure.query(async () => {
    const db = await requireDb();
    return db.select().from(categories).orderBy(asc(categories.position), asc(categories.id));
  }),

  create: adminProcedure.input(categoryInput).mutation(async ({ ctx, input }) => {
    const db = await requireDb();
    const [{ next }] = await db.select({ next: sql`coalesce(max(${categories.position}), -1) + 1` }).from(categories);
    const [{ id }] = await db
      .insert(categories)
      .values({ ...input, position: Number(next) })
      .returning({ id: categories.id });
    await logActivity({ action: "created", entityType: "category", entityId: id, userId: ctx.user.id, changes: { name: input.name } });
    return { id };
  }),

  update: adminProcedure
    .input(categoryInput.extend({ id: z.number().int().positive() }))
    .mutation(async ({ ctx, input }) => {
      const { id, ...fields } = input;
      const db = await requireDb();
      const before = await db.select({ name: categories.name }).from(categories).where(eq(categories.id, id)).limit(1);
      await db.update(categories).set(fields).where(eq(categories.id, id));
      const changes: Record<string, { from: unknown; to: unknown }> = {};
      const b = before[0];
      if (b && input.name !== b.name) changes.name = { from: b.name, to: input.name };
      await logActivity({ action: "updated", entityType: "category", entityId: id, userId: ctx.user.id, changes: Object.keys(changes).length ? changes : undefined });
      const rows = await db.select().from(categories).where(eq(categories.id, id)).limit(1);
      if (!rows[0]) throw new TRPCError({ code: "NOT_FOUND", message: "Category not found." });
      return rows[0];
    }),

  reorder: adminProcedure
    .input(z.object({ ids: z.array(z.number().int().positive()).min(1).max(200) }))
    .mutation(async ({ ctx, input }) => {
      const db = await requireDb();
      await db.transaction(async tx => {
        for (let i = 0; i < input.ids.length; i++) {
          await tx.update(categories).set({ position: i }).where(eq(categories.id, input.ids[i]));
        }
      });
      await logActivity({ action: "updated", entityType: "category", entityId: 0, userId: ctx.user.id, changes: { reorder: input.ids.length + " categories" } });
      return { success: true } as const;
    }),

  remove: adminProcedure.input(z.object({ id: z.number().int().positive() })).mutation(async ({ ctx, input }) => {
    const db = await requireDb();
    const before = await db.select({ name: categories.name }).from(categories).where(eq(categories.id, input.id)).limit(1);
    const check = await db.select({ id: products.id }).from(products).where(eq(products.categoryId, input.id)).limit(1);
    if (check[0]) {
      throw new TRPCError({ code: "CONFLICT", message: "Cannot delete a category that has products. Move or delete the products first." });
    }
    await db.delete(categories).where(eq(categories.id, input.id));
    await logActivity({ action: "deleted", entityType: "category", entityId: input.id, userId: ctx.user.id, changes: before[0] ? { name: before[0].name } : undefined });
    return { success: true } as const;
  }),
});
