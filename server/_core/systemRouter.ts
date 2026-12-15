import { desc, eq } from "drizzle-orm";
import { z } from "zod";
import { activityLog } from "../../drizzle/schema";
import { requireDb } from "../db";
import { notifyOwner } from "./notification";
import { adminProcedure, publicProcedure, router } from "./trpc";

export const systemRouter = router({
  health: publicProcedure
    .input(
      z.object({
        timestamp: z.number().min(0, "timestamp cannot be negative"),
      })
    )
    .query(() => ({
      ok: true,
    })),

  notifyOwner: adminProcedure
    .input(
      z.object({
        title: z.string().min(1, "title is required"),
        content: z.string().min(1, "content is required"),
      })
    )
    .mutation(async ({ input }) => {
      const delivered = await notifyOwner(input);
      return {
        success: delivered,
      } as const;
    }),

  /** When the last database backup was downloaded (admins only). */
  lastBackup: adminProcedure.query(async () => {
    const db = await requireDb();
    const row = (
      await db
        .select({ createdAt: activityLog.createdAt })
        .from(activityLog)
        .where(eq(activityLog.action, "backup"))
        .orderBy(desc(activityLog.id))
        .limit(1)
    )[0];
    return { at: row?.createdAt ?? null };
  }),
});
