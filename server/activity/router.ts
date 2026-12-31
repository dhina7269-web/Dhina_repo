import { and, desc, eq, gte, lt, lte, sql, type SQL } from "drizzle-orm";
import { z } from "zod";
import { activityLog, users } from "../../drizzle/schema";
import { adminProcedure, router } from "../_core/trpc";
import { requireDb } from "../db";
import { SITE_TZ } from "../time";

const PAGE = 50;
const ACTIONS = ["created", "updated", "deleted", "status_changed", "published", "rollback", "login", "password_reset", "backup"] as const;
const day = z.string().regex(/^\d{4}-\d{2}-\d{2}$/, "Use YYYY-MM-DD");

export const activityRouter = router({
  // The trail includes sign-ins and password resets, so it is for admins only.
  list: adminProcedure
    .input(
      z.object({
        entityType: z.enum(["product", "enquiry", "user", "category", "publish", "content", "system", "quote", "order"]).optional(),
        entityId: z.number().int().positive().optional(),
        userId: z.number().int().positive().optional(),
        action: z.enum(ACTIONS).optional(),
        /** Date range in the site's time zone (YYYY-MM-DD, inclusive). */
        from: day.optional(),
        to: day.optional(),
        /** Load older entries: the id of the last row already shown (infinite-query cursor). */
        cursor: z.number().int().positive().nullish(),
      })
    )
    .query(async ({ input }) => {
      const db = await requireDb();
      const conditions: SQL[] = [];
      if (input.entityType) conditions.push(eq(activityLog.entityType, input.entityType));
      if (input.entityId) conditions.push(eq(activityLog.entityId, input.entityId));
      if (input.userId) conditions.push(eq(activityLog.userId, input.userId));
      if (input.action) conditions.push(eq(activityLog.action, input.action));
      if (input.cursor) conditions.push(lt(activityLog.id, input.cursor));
      // Compare calendar dates in the site's zone so "today" means the business day.
      const localDate = sql`(${activityLog.createdAt} at time zone ${SITE_TZ})::date`;
      if (input.from) conditions.push(gte(localDate, sql`${input.from}::date`));
      if (input.to) conditions.push(lte(localDate, sql`${input.to}::date`));
      const rows = await db
        .select({
          id: activityLog.id,
          action: activityLog.action,
          entityType: activityLog.entityType,
          entityId: activityLog.entityId,
          userId: activityLog.userId,
          userName: users.name,
          userEmail: users.email,
          changes: activityLog.changes,
          createdAt: activityLog.createdAt,
        })
        .from(activityLog)
        .leftJoin(users, eq(users.id, activityLog.userId))
        .where(conditions.length ? and(...conditions) : undefined)
        .orderBy(desc(activityLog.id))
        .limit(PAGE + 1);
      const page = rows.slice(0, PAGE);
      return { rows: page, nextCursor: rows.length > PAGE ? page[page.length - 1].id : null };
    }),
});
