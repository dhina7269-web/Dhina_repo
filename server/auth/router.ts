import { TRPCError } from "@trpc/server";
import { eq } from "drizzle-orm";
import { z } from "zod";
import { users, type User } from "../../drizzle/schema";
import { getUserByEmail, requireDb } from "../db";
import { protectedProcedure, publicProcedure, router } from "../_core/trpc";
import { getDummyHash, hashPassword, passwordProblem, verifyPassword } from "./password";
import { loginByEmail, loginByIp } from "./rateLimit";
import { clientIp, createSession, endAllSessions, endSession } from "./session";

/** What the browser may see about the signed-in user (never the password hash). */
export const publicUser = (u: User) => ({ id: u.id, email: u.email, name: u.name, role: u.role });

const LOGIN_FAILED = "Email or password is incorrect.";

export const authRouter = router({
  me: publicProcedure.query(({ ctx }) => (ctx.user ? publicUser(ctx.user) : null)),

  login: publicProcedure
    .input(z.object({ email: z.string().trim().toLowerCase().email().max(320), password: z.string().min(1).max(200) }))
    .mutation(async ({ ctx, input }) => {
      const ip = clientIp(ctx.req);
      const wait = Math.max(loginByEmail.blockedFor(input.email), loginByIp.blockedFor(ip));
      if (wait > 0) {
        throw new TRPCError({
          code: "TOO_MANY_REQUESTS",
          message: `Too many attempts. Try again in ${Math.ceil(wait / 60_000)} minute(s).`,
        });
      }
      const user = await getUserByEmail(input.email);
      const ok = await verifyPassword(input.password, user?.passwordHash ?? (await getDummyHash()));
      if (!user || !ok || !user.active) {
        loginByEmail.fail(input.email);
        loginByIp.fail(ip);
        throw new TRPCError({ code: "UNAUTHORIZED", message: LOGIN_FAILED });
      }
      loginByEmail.reset(input.email);
      const db = await requireDb();
      await db.update(users).set({ lastSignedIn: new Date() }).where(eq(users.id, user.id));
      await createSession(ctx.req, ctx.res, user.id);
      return publicUser(user);
    }),

  logout: publicProcedure.mutation(async ({ ctx }) => {
    await endSession(ctx.req, ctx.res);
    return { success: true } as const;
  }),

  changePassword: protectedProcedure
    .input(z.object({ current: z.string().min(1).max(200), next: z.string().max(200) }))
    .mutation(async ({ ctx, input }) => {
      if (!(await verifyPassword(input.current, ctx.user.passwordHash))) {
        throw new TRPCError({ code: "BAD_REQUEST", message: "Current password is incorrect." });
      }
      const problem = passwordProblem(input.next);
      if (problem) throw new TRPCError({ code: "BAD_REQUEST", message: problem });
      const db = await requireDb();
      await db.update(users).set({ passwordHash: await hashPassword(input.next) }).where(eq(users.id, ctx.user.id));
      // Sign out every other device, then start a fresh session here.
      await endAllSessions(ctx.user.id);
      await createSession(ctx.req, ctx.res, ctx.user.id);
      return { success: true } as const;
    }),
});
