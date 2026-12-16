import { TRPCError } from "@trpc/server";
import { randomBytes } from "node:crypto";
import { and, desc, eq, ne } from "drizzle-orm";
import { z } from "zod";
import { loginTickets, passwordResets, sessions, users, type User } from "../../drizzle/schema";
import { getUserByEmail, requireDb } from "../db";
import { mailConfigured, sendMail } from "../enquiries/notify";
import { sendFollowUpDigests } from "../followups/digest";
import { protectedProcedure, publicProcedure, router } from "../_core/trpc";
import { getDummyHash, hashPassword, passwordProblem, verifyPassword } from "./password";
import { createLimiter, loginByEmail, loginByIp, twoFactorByUser } from "./rateLimit";
import { clientIp, createSession, endAllSessions, endSession, readToken, sha256 } from "./session";
import { logActivity } from "../activity/store";
import { newTotp, qrDataUrl, verifyTotp } from "./totp";

/** What the browser may see about the signed-in user (never the password hash). */
export const publicUser = (u: User) => ({
  id: u.id,
  email: u.email,
  name: u.name,
  role: u.role,
  totpEnabled: u.totpEnabled,
  digestEmails: u.digestEmails,
});

const LOGIN_FAILED = "Email or password is incorrect.";
/** 5 reset requests per IP per 15 minutes. */
const forgotByIp = createLimiter(5, 15 * 60_000);
const RESET_TTL_MS = 60 * 60_000;

/**
 * The address reset links point to. It must never come from the request's
 * Host header on a real site, or a forged request could have staff emailed a
 * link to someone else's server. SITE_URL is required in production; during
 * local development only a localhost address is accepted.
 */
export function resetLinkBase(host: string | undefined, env = process.env): string | null {
  if (env.SITE_URL) return env.SITE_URL.replace(/\/$/, "");
  if (env.NODE_ENV === "production") return null;
  if (host && /^(localhost|127\.0\.0\.1|\[::1\])(:\d{1,5})?$/.test(host)) return `http://${host}`;
  return null;
}

async function sendResetLink(email: string, base: string | null) {
  const user = await getUserByEmail(email);
  if (!user?.active) return;
  if (!base) {
    console.error("[Auth] Password reset requested but SITE_URL is not set; no email sent.");
    return;
  }
  const token = randomBytes(32).toString("base64url");
  const db = await requireDb();
  await db.delete(passwordResets).where(eq(passwordResets.userId, user.id));
  await db.insert(passwordResets).values({
    userId: user.id,
    tokenHash: sha256(token),
    expiresAt: new Date(Date.now() + RESET_TTL_MS),
  });
  await sendMail({
    to: user.email,
    subject: "Reset your Oprl admin password",
    kind: "password_reset",
    text: [
      `Hi ${user.name},`,
      "",
      "Someone asked to reset the password for this admin login.",
      `Open this link to choose a new password (valid for 1 hour):`,
      "",
      `${base}/admin/reset?token=${token}`,
      "",
      "If you did not ask for this, you can ignore this email — your password stays the same.",
    ].join("\n"),
  });
}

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
      const db = await requireDb();
      // Second factor: hand back a short-lived ticket instead of a session.
      // The email lockout is only cleared once the code is right too.
      if (user.totpEnabled && user.totpSecret) {
        const twoFactorWait = twoFactorByUser.blockedFor(String(user.id));
        if (twoFactorWait > 0) {
          throw new TRPCError({
            code: "TOO_MANY_REQUESTS",
            message: `Too many wrong codes. Try again in ${Math.ceil(twoFactorWait / 60_000)} minute(s).`,
          });
        }
        const ticket = randomBytes(32).toString("base64url");
        await db.insert(loginTickets).values({
          tokenHash: sha256(ticket),
          userId: user.id,
          expiresAt: new Date(Date.now() + 5 * 60_000),
        });
        return { twoFactor: true as const, ticket };
      }
      loginByEmail.reset(input.email);
      await db.update(users).set({ lastSignedIn: new Date() }).where(eq(users.id, user.id));
      await createSession(ctx.req, ctx.res, user.id);
      await logActivity({ action: "login", entityType: "user", entityId: user.id, userId: user.id });
      return { twoFactor: false as const, user: publicUser(user) };
    }),

  /** Step two of sign-in for accounts with two-factor on. */
  login2fa: publicProcedure
    .input(z.object({ ticket: z.string().min(20).max(200), code: z.string().trim().min(6).max(12) }))
    .mutation(async ({ ctx, input }) => {
      const db = await requireDb();
      const rows = await db.select().from(loginTickets).where(eq(loginTickets.tokenHash, sha256(input.ticket))).limit(1);
      const ticket = rows[0];
      if (!ticket || ticket.expiresAt < new Date() || ticket.attempts >= 5) {
        throw new TRPCError({ code: "UNAUTHORIZED", message: "Sign-in expired. Start again." });
      }
      const user = (await db.select().from(users).where(eq(users.id, ticket.userId)).limit(1))[0];
      if (!user?.active || !user.totpEnabled || !user.totpSecret) {
        throw new TRPCError({ code: "UNAUTHORIZED", message: "Sign-in expired. Start again." });
      }
      const userKey = String(user.id);
      const wait = twoFactorByUser.blockedFor(userKey);
      if (wait > 0) {
        throw new TRPCError({
          code: "TOO_MANY_REQUESTS",
          message: `Too many wrong codes. Try again in ${Math.ceil(wait / 60_000)} minute(s).`,
        });
      }
      if (!verifyTotp(user.totpSecret, user.email, input.code)) {
        twoFactorByUser.fail(userKey);
        await db.update(loginTickets).set({ attempts: ticket.attempts + 1 }).where(eq(loginTickets.id, ticket.id));
        throw new TRPCError({ code: "UNAUTHORIZED", message: "That code is incorrect. Check your authenticator app." });
      }
      twoFactorByUser.reset(userKey);
      loginByEmail.reset(user.email);
      await db.delete(loginTickets).where(eq(loginTickets.id, ticket.id));
      await db.update(users).set({ lastSignedIn: new Date() }).where(eq(users.id, user.id));
      await createSession(ctx.req, ctx.res, user.id);
      await logActivity({ action: "login", entityType: "user", entityId: user.id, userId: user.id, changes: { twoFactor: true } });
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

  /**
   * Email a password-reset link. Always succeeds from the client's point of
   * view so the endpoint cannot be used to discover which emails have logins.
   */
  forgotPassword: publicProcedure
    .input(z.object({ email: z.string().trim().toLowerCase().email().max(320) }))
    .mutation(async ({ ctx, input }) => {
      const ip = clientIp(ctx.req);
      if (forgotByIp.blockedFor(ip) > 0) {
        throw new TRPCError({ code: "TOO_MANY_REQUESTS", message: "Too many requests. Try again later." });
      }
      forgotByIp.fail(ip);
      const base = resetLinkBase(ctx.req.get("host"));
      // Look up the email and send in the background: answering at once, the
      // same way for every email, means response time reveals nothing.
      void sendResetLink(input.email, base).catch(err => console.error("[Auth] Reset email failed:", err.message));
      return { ok: true } as const;
    }),

  resetPassword: publicProcedure
    .input(z.object({ token: z.string().min(20).max(200), password: z.string().max(200) }))
    .mutation(async ({ input }) => {
      const problem = passwordProblem(input.password);
      if (problem) throw new TRPCError({ code: "BAD_REQUEST", message: problem });
      const db = await requireDb();
      const rows = await db
        .select()
        .from(passwordResets)
        .where(eq(passwordResets.tokenHash, sha256(input.token)))
        .limit(1);
      const reset = rows[0];
      if (!reset || reset.usedAt || reset.expiresAt < new Date()) {
        throw new TRPCError({ code: "BAD_REQUEST", message: "This reset link is invalid or has expired. Request a new one." });
      }
      await db.update(users).set({ passwordHash: await hashPassword(input.password) }).where(eq(users.id, reset.userId));
      await db.delete(passwordResets).where(eq(passwordResets.userId, reset.userId));
      await endAllSessions(reset.userId);
      await logActivity({ action: "password_reset", entityType: "user", entityId: reset.userId, userId: reset.userId });
      return { success: true } as const;
    }),

  /** This account's signed-in devices, newest activity first. */
  sessions: protectedProcedure.query(async ({ ctx }) => {
    const db = await requireDb();
    const current = readToken(ctx.req);
    const currentHash = current ? sha256(current) : null;
    const rows = await db
      .select({
        id: sessions.id,
        userAgent: sessions.userAgent,
        ip: sessions.ip,
        createdAt: sessions.createdAt,
        lastSeenAt: sessions.lastSeenAt,
        tokenHash: sessions.tokenHash,
      })
      .from(sessions)
      .where(eq(sessions.userId, ctx.user.id))
      .orderBy(desc(sessions.lastSeenAt))
      .limit(50);
    return rows.map(r => ({
      id: r.id,
      userAgent: r.userAgent,
      ip: r.ip,
      createdAt: r.createdAt,
      lastSeenAt: r.lastSeenAt,
      current: r.tokenHash === currentHash,
    }));
  }),

  /** Sign out one of this account's devices (never anyone else's). */
  sessionEnd: protectedProcedure
    .input(z.object({ id: z.number().int().positive() }))
    .mutation(async ({ ctx, input }) => {
      const db = await requireDb();
      await db.delete(sessions).where(and(eq(sessions.id, input.id), eq(sessions.userId, ctx.user.id)));
      return { success: true } as const;
    }),

  /** Sign out every device; keepCurrent=false also signs out this browser. */
  sessionsEndAll: protectedProcedure
    .input(z.object({ keepCurrent: z.boolean().default(true) }))
    .mutation(async ({ ctx, input }) => {
      const db = await requireDb();
      const current = input.keepCurrent ? readToken(ctx.req) : null;
      const currentHash = current ? sha256(current) : null;
      const conds = [eq(sessions.userId, ctx.user.id)];
      if (currentHash) conds.push(ne(sessions.tokenHash, currentHash));
      await db.delete(sessions).where(and(...conds));
      return { success: true } as const;
    }),

  /** Turn this login's daily follow-up digest email on or off. */
  setDigest: protectedProcedure.input(z.object({ on: z.boolean() })).mutation(async ({ ctx, input }) => {
    const db = await requireDb();
    await db.update(users).set({ digestEmails: input.on }).where(eq(users.id, ctx.user.id));
    return { success: true } as const;
  }),

  /** Send this login's digest now, to see what it looks like. */
  sendDigestNow: protectedProcedure.mutation(async ({ ctx }) => {
    if (!mailConfigured()) {
      throw new TRPCError({ code: "PRECONDITION_FAILED", message: "Email is not set up on the server (SMTP_HOST is empty)." });
    }
    return { sent: await sendFollowUpDigests(ctx.user.id) };
  }),

  /** Begin two-factor setup: returns a fresh secret + QR for the authenticator app. */
  twoFactorSetup: protectedProcedure.mutation(async ({ ctx }) => {
    if (ctx.user.totpEnabled) {
      throw new TRPCError({ code: "BAD_REQUEST", message: "Two-factor is already on. Turn it off first to set it up again." });
    }
    const { secret, totp } = newTotp(ctx.user.email, ctx.user.name);
    const db = await requireDb();
    await db.update(users).set({ totpSecret: secret, totpEnabled: false }).where(eq(users.id, ctx.user.id));
    return { secret, url: totp.toString(), qr: await qrDataUrl(totp.toString()) };
  }),

  /** Confirm setup with a code from the app — only then is 2FA actually on. */
  twoFactorEnable: protectedProcedure
    .input(z.object({ code: z.string().trim().min(6).max(12) }))
    .mutation(async ({ ctx, input }) => {
      if (!ctx.user.totpSecret || ctx.user.totpEnabled) {
        throw new TRPCError({ code: "BAD_REQUEST", message: "Start the setup again." });
      }
      if (!verifyTotp(ctx.user.totpSecret, ctx.user.email, input.code)) {
        throw new TRPCError({ code: "BAD_REQUEST", message: "That code is incorrect. Try the current one from your app." });
      }
      const db = await requireDb();
      await db.update(users).set({ totpEnabled: true }).where(eq(users.id, ctx.user.id));
      await logActivity({ action: "updated", entityType: "user", entityId: ctx.user.id, userId: ctx.user.id, changes: { twoFactor: "enabled" } });
      return { success: true } as const;
    }),

  twoFactorDisable: protectedProcedure
    .input(z.object({ code: z.string().trim().min(6).max(12) }))
    .mutation(async ({ ctx, input }) => {
      if (!ctx.user.totpEnabled || !ctx.user.totpSecret) {
        throw new TRPCError({ code: "BAD_REQUEST", message: "Two-factor is not on." });
      }
      const userKey = String(ctx.user.id);
      if (twoFactorByUser.blockedFor(userKey) > 0) {
        throw new TRPCError({ code: "TOO_MANY_REQUESTS", message: "Too many wrong codes. Try again in 15 minutes." });
      }
      if (!verifyTotp(ctx.user.totpSecret, ctx.user.email, input.code)) {
        twoFactorByUser.fail(userKey);
        throw new TRPCError({ code: "BAD_REQUEST", message: "That code is incorrect." });
      }
      twoFactorByUser.reset(userKey);
      const db = await requireDb();
      await db.update(users).set({ totpSecret: null, totpEnabled: false }).where(eq(users.id, ctx.user.id));
      await logActivity({ action: "updated", entityType: "user", entityId: ctx.user.id, userId: ctx.user.id, changes: { twoFactor: "disabled" } });
      return { success: true } as const;
    }),
});
