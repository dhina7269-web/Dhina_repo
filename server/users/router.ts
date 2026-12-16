import { TRPCError } from "@trpc/server";
import { asc, eq } from "drizzle-orm";
import { randomBytes } from "node:crypto";
import { z } from "zod";
import { users } from "../../drizzle/schema";
import { adminProcedure, protectedProcedure, router } from "../_core/trpc";
import { createUser, getUserByEmail, requireDb } from "../db";
import { endAllSessions } from "../auth/session";
import { hashPassword, passwordProblem } from "../auth/password";
import { publicUser } from "../auth/router";
import { logActivity } from "../activity/store";

/** 16 random characters with letters and digits, always meeting the rules. */
const tempPassword = () => randomBytes(12).toString("base64url") + "a7";

const userFields = {
  id: users.id,
  email: users.email,
  name: users.name,
  role: users.role,
  active: users.active,
  lastSignedIn: users.lastSignedIn,
  createdAt: users.createdAt,
  totpEnabled: users.totpEnabled,
  smsTwoFactor: users.smsTwoFactor,
};

export const usersRouter = router({
  // Staff need names for enquiry assignment; only admins see the full details.
  list: protectedProcedure.query(async ({ ctx }) => {
    const db = await requireDb();
    const rows = await db.select(userFields).from(users).orderBy(asc(users.id));
    if (ctx.user.role === "admin") return rows;
    return rows.map(u => ({ id: u.id, name: u.name, active: u.active, email: "", role: u.role, lastSignedIn: null, createdAt: u.createdAt, totpEnabled: false, smsTwoFactor: false }));
  }),

  create: adminProcedure
    .input(
      z.object({
        email: z.string().trim().toLowerCase().email().max(320),
        name: z.string().trim().min(1).max(120),
        role: z.enum(["admin", "staff"]).default("staff"),
        password: z.string().max(200).optional(),
      })
    )
    .mutation(async ({ ctx, input }) => {
      if (await getUserByEmail(input.email)) {
        throw new TRPCError({ code: "CONFLICT", message: "A login with this email already exists." });
      }
      const generated = !input.password;
      const password = input.password || tempPassword();
      const problem = passwordProblem(password);
      if (problem) throw new TRPCError({ code: "BAD_REQUEST", message: problem });
      const user = await createUser({
        email: input.email,
        name: input.name,
        role: input.role,
        passwordHash: await hashPassword(password),
      });
      await logActivity({ action: "created", entityType: "user", entityId: user!.id, userId: ctx.user.id, changes: { email: input.email, role: input.role } });
      return { user: publicUser(user!), temporaryPassword: generated ? password : undefined };
    }),

  update: adminProcedure
    .input(
      z.object({
        id: z.number().int().positive(),
        name: z.string().trim().min(1).max(120).optional(),
        role: z.enum(["admin", "staff"]).optional(),
        active: z.boolean().optional(),
      })
    )
    .mutation(async ({ ctx, input }) => {
      // An admin must not be able to lock themselves out.
      if (ctx.user.id === input.id && (input.role !== undefined || input.active === false)) {
        throw new TRPCError({ code: "FORBIDDEN", message: "You cannot change your own role or deactivate yourself." });
      }
      const db = await requireDb();
      const before = await db.select({ name: users.name, role: users.role, active: users.active }).from(users).where(eq(users.id, input.id)).limit(1);
      if (!before[0]) throw new TRPCError({ code: "NOT_FOUND", message: "Login not found." });
      const patch: Partial<typeof users.$inferInsert> = {};
      if (input.name !== undefined) patch.name = input.name;
      if (input.role !== undefined) patch.role = input.role;
      if (input.active !== undefined) patch.active = input.active;
      await db.update(users).set(patch).where(eq(users.id, input.id));
      if (input.active === false) await endAllSessions(input.id);
      const changes: Record<string, { from: unknown; to: unknown }> = {};
      const b = before[0];
      if (b) {
        if (input.name !== undefined && b.name !== input.name) changes.name = { from: b.name, to: input.name };
        if (input.role !== undefined && b.role !== input.role) changes.role = { from: b.role, to: input.role };
        if (input.active !== undefined && b.active !== input.active) changes.active = { from: b.active, to: input.active };
      }
      await logActivity({ action: "updated", entityType: "user", entityId: input.id, userId: ctx.user.id, changes: Object.keys(changes).length ? changes : undefined });
      const rows = await db.select(userFields).from(users).where(eq(users.id, input.id)).limit(1);
      return rows[0];
    }),

  /**
   * Switch off another login's two-factor, e.g. after a lost phone. They
   * sign in with just the password and can set it up again under Account.
   * Your own is switched off from Account, with a code.
   */
  disableTwoFactor: adminProcedure
    .input(z.object({ id: z.number().int().positive() }))
    .mutation(async ({ ctx, input }) => {
      if (ctx.user.id === input.id) {
        throw new TRPCError({ code: "BAD_REQUEST", message: "Turn off your own two-factor under Account." });
      }
      const db = await requireDb();
      const rows = await db
        .update(users)
        .set({ totpEnabled: false, totpSecret: null, smsTwoFactor: false })
        .where(eq(users.id, input.id))
        .returning({ id: users.id, email: users.email });
      if (!rows[0]) throw new TRPCError({ code: "NOT_FOUND", message: "Login not found." });
      await endAllSessions(input.id);
      await logActivity({ action: "updated", entityType: "user", entityId: input.id, userId: ctx.user.id, changes: { twoFactor: "disabled by admin", email: rows[0].email } });
      return { success: true } as const;
    }),

  resetPassword: adminProcedure
    .input(z.object({ id: z.number().int().positive(), password: z.string().max(200).optional() }))
    .mutation(async ({ ctx, input }) => {
      const db = await requireDb();
      const rows = await db.select({ id: users.id, email: users.email }).from(users).where(eq(users.id, input.id)).limit(1);
      if (!rows[0]) throw new TRPCError({ code: "NOT_FOUND", message: "User not found." });
      const generated = !input.password;
      const password = input.password || tempPassword();
      const problem = passwordProblem(password);
      if (problem) throw new TRPCError({ code: "BAD_REQUEST", message: problem });
      await db.update(users).set({ passwordHash: await hashPassword(password) }).where(eq(users.id, input.id));
      await endAllSessions(input.id);
      await logActivity({ action: "password_reset", entityType: "user", entityId: input.id, userId: ctx.user.id, changes: { email: rows[0].email } });
      return { temporaryPassword: generated ? password : undefined };
    }),
});
