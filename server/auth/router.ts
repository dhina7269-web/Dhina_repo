import { TRPCError } from "@trpc/server";
import { randomBytes, timingSafeEqual } from "node:crypto";
import { and, desc, eq, ne } from "drizzle-orm";
import { z } from "zod";
import { loginTickets, passwordResets, phoneChecks, sessions, users, type User } from "../../drizzle/schema";
import { getUserByEmail, requireDb } from "../db";
import { mailConfigured, sendMail } from "../enquiries/notify";
import { sendFollowUpDigests } from "../followups/digest";
import { protectedProcedure, publicProcedure, router } from "../_core/trpc";
import { getDummyHash, hashPassword, passwordProblem, verifyPassword } from "./password";
import { createLimiter, loginByEmail, loginByIp, twoFactorByUser } from "./rateLimit";
import { clientIp, createSession, endAllSessions, endSession, liveSession, readToken, sha256 } from "./session";
import { logActivity } from "../activity/store";
import { newTotp, qrDataUrl, verifyTotp } from "./totp";
import { maskPhone, newSmsCode, normalisePhone, sendSms, smsConfigured } from "../sms/twilio";

/** What the browser may see about the signed-in user (never the password hash). */
export const publicUser = (u: User) => ({
  id: u.id,
  email: u.email,
  name: u.name,
  role: u.role,
  totpEnabled: u.totpEnabled,
  phone: u.phone,
  smsTwoFactor: u.smsTwoFactor,
  digestEmails: u.digestEmails,
});

/** Texted codes last 10 minutes; a new one may be asked for every 30 seconds. */
const SMS_CODE_TTL_MS = 10 * 60_000;
const SMS_RESEND_MS = 30_000;
/** 5 texts per login per 15 minutes, across sign-in and number checks. */
const smsByUser = createLimiter(5, 15 * 60_000);

const sameHash = (a: string, b: string) => a.length === b.length && timingSafeEqual(Buffer.from(a), Buffer.from(b));
/** Hashed with the raw ticket, so the stored value alone cannot be guessed back to a code. */
const loginCodeHash = (ticket: string, code: string) => sha256(`${ticket}:${code}`);
const phoneCodeHash = (userId: number, phone: string, code: string) => sha256(`${userId}:${phone}:${code}`);
const cleanCode = (code: string) => code.replace(/\s+/g, "");

function useSmsQuota(userId: number) {
  const key = String(userId);
  const wait = smsByUser.blockedFor(key);
  if (wait > 0) {
    throw new TRPCError({ code: "TOO_MANY_REQUESTS", message: `Too many texts. Try again in ${Math.ceil(wait / 60_000)} minute(s).` });
  }
  smsByUser.fail(key);
}

/** Text a fresh sign-in code for this ticket. */
async function textLoginCode(ticketId: number, rawTicket: string, user: User, sendsSoFar: number) {
  if (!user.phone) return { ok: false as const, error: "No mobile number on this login." };
  if (!smsConfigured()) return { ok: false as const, error: "Text messages are not set up on the server." };
  useSmsQuota(user.id);
  const code = newSmsCode();
  const sent = await sendSms(user.phone, `${code} is your OPRL admin sign-in code. It expires in 10 minutes. Never share it.`);
  if (!sent.ok) return { ok: false as const, error: "The text could not be sent. Try again, or use your authenticator app." };
  const db = await requireDb();
  await db
    .update(loginTickets)
    .set({ smsCodeHash: loginCodeHash(rawTicket, code), smsSentAt: new Date(), smsSends: sendsSoFar + 1 })
    .where(eq(loginTickets.id, ticketId));
  return { ok: true as const };
}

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
      const appOn = Boolean(user.totpEnabled && user.totpSecret);
      const smsOn = Boolean(user.smsTwoFactor && user.phone);
      if (appOn || smsOn) {
        const twoFactorWait = twoFactorByUser.blockedFor(String(user.id));
        if (twoFactorWait > 0) {
          throw new TRPCError({
            code: "TOO_MANY_REQUESTS",
            message: `Too many wrong codes. Try again in ${Math.ceil(twoFactorWait / 60_000)} minute(s).`,
          });
        }
        const ticket = randomBytes(32).toString("base64url");
        const [row] = await db
          .insert(loginTickets)
          .values({ tokenHash: sha256(ticket), userId: user.id, expiresAt: new Date(Date.now() + SMS_CODE_TTL_MS) })
          .returning({ id: loginTickets.id });
        // Text a code straight away only when the app is not an option.
        const sms = smsOn && !appOn ? await textLoginCode(row.id, ticket, user, 0) : null;
        return {
          twoFactor: true as const,
          ticket,
          methods: { app: appOn, sms: smsOn },
          phoneHint: smsOn && user.phone ? maskPhone(user.phone) : null,
          smsSent: sms?.ok ?? false,
          smsError: sms && !sms.ok ? sms.error : null,
        };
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
      const appOn = Boolean(user?.totpEnabled && user.totpSecret);
      const smsOn = Boolean(user?.smsTwoFactor && user.phone);
      if (!user?.active || (!appOn && !smsOn)) {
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
      const code = cleanCode(input.code);
      const smsGood =
        smsOn &&
        Boolean(ticket.smsCodeHash && ticket.smsSentAt && Date.now() - ticket.smsSentAt.getTime() < SMS_CODE_TTL_MS) &&
        sameHash(loginCodeHash(input.ticket, code), ticket.smsCodeHash!);
      const appGood = !smsGood && appOn && verifyTotp(user.totpSecret!, user.email, code);
      if (!smsGood && !appGood) {
        twoFactorByUser.fail(userKey);
        await db.update(loginTickets).set({ attempts: ticket.attempts + 1 }).where(eq(loginTickets.id, ticket.id));
        throw new TRPCError({
          code: "UNAUTHORIZED",
          message: ticket.smsCodeHash ? "That code is incorrect or has expired." : "That code is incorrect. Check your authenticator app.",
        });
      }
      twoFactorByUser.reset(userKey);
      loginByEmail.reset(user.email);
      await db.delete(loginTickets).where(eq(loginTickets.id, ticket.id));
      await db.update(users).set({ lastSignedIn: new Date() }).where(eq(users.id, user.id));
      await createSession(ctx.req, ctx.res, user.id);
      await logActivity({ action: "login", entityType: "user", entityId: user.id, userId: user.id, changes: { twoFactor: smsGood ? "sms" : "app" } });
      return publicUser(user);
    }),

  /** Text a sign-in code (first time, or again) during step two. */
  loginSendSms: publicProcedure
    .input(z.object({ ticket: z.string().min(20).max(200) }))
    .mutation(async ({ input }) => {
      const db = await requireDb();
      const ticket = (await db.select().from(loginTickets).where(eq(loginTickets.tokenHash, sha256(input.ticket))).limit(1))[0];
      if (!ticket || ticket.expiresAt < new Date() || ticket.attempts >= 5) {
        throw new TRPCError({ code: "UNAUTHORIZED", message: "Sign-in expired. Start again." });
      }
      const user = (await db.select().from(users).where(eq(users.id, ticket.userId)).limit(1))[0];
      if (!user?.active || !user.smsTwoFactor || !user.phone) {
        throw new TRPCError({ code: "BAD_REQUEST", message: "Text codes are not turned on for this login." });
      }
      if (ticket.smsSentAt && Date.now() - ticket.smsSentAt.getTime() < SMS_RESEND_MS) {
        const secs = Math.ceil((SMS_RESEND_MS - (Date.now() - ticket.smsSentAt.getTime())) / 1000);
        throw new TRPCError({ code: "TOO_MANY_REQUESTS", message: `Wait ${secs} seconds before asking for another text.` });
      }
      if (ticket.smsSends >= 3) {
        throw new TRPCError({ code: "TOO_MANY_REQUESTS", message: "Too many texts for this sign-in. Start again." });
      }
      const sent = await textLoginCode(ticket.id, input.ticket, user, ticket.smsSends);
      if (!sent.ok) throw new TRPCError({ code: "INTERNAL_SERVER_ERROR", message: sent.error });
      // A fresh code gets the full time again.
      await db.update(loginTickets).set({ expiresAt: new Date(Date.now() + SMS_CODE_TTL_MS) }).where(eq(loginTickets.id, ticket.id));
      return { phoneHint: maskPhone(user.phone) };
    }),

  /** Whether the server can send texts (for the Account page). */
  smsStatus: protectedProcedure.query(() => ({ configured: smsConfigured() })),

  /** Step one of adding a mobile number: text it a code. */
  phoneStart: protectedProcedure
    .input(z.object({ phone: z.string().trim().min(6).max(30) }))
    .mutation(async ({ ctx, input }) => {
      const phone = normalisePhone(input.phone);
      if (!phone) {
        throw new TRPCError({ code: "BAD_REQUEST", message: "Enter a mobile number with its country code, e.g. +91 98765 43210." });
      }
      if (!smsConfigured()) throw new TRPCError({ code: "PRECONDITION_FAILED", message: "Text messages are not set up on the server." });
      useSmsQuota(ctx.user.id);
      const code = newSmsCode();
      const sent = await sendSms(phone, `${code} is your code to add this number to your OPRL admin login. It expires in 10 minutes.`);
      if (!sent.ok) throw new TRPCError({ code: "INTERNAL_SERVER_ERROR", message: `The text could not be sent. ${sent.error}` });
      const db = await requireDb();
      await db.delete(phoneChecks).where(eq(phoneChecks.userId, ctx.user.id));
      await db.insert(phoneChecks).values({
        userId: ctx.user.id,
        phone,
        codeHash: phoneCodeHash(ctx.user.id, phone, code),
        expiresAt: new Date(Date.now() + SMS_CODE_TTL_MS),
      });
      return { phone };
    }),

  /** Step two: the texted code proves the number; it is saved on the login. */
  phoneConfirm: protectedProcedure
    .input(z.object({ code: z.string().trim().min(6).max(12) }))
    .mutation(async ({ ctx, input }) => {
      const db = await requireDb();
      const check = (await db.select().from(phoneChecks).where(eq(phoneChecks.userId, ctx.user.id)).limit(1))[0];
      if (!check || check.expiresAt < new Date() || check.attempts >= 5) {
        throw new TRPCError({ code: "BAD_REQUEST", message: "That code has expired. Send a new one." });
      }
      if (!sameHash(phoneCodeHash(ctx.user.id, check.phone, cleanCode(input.code)), check.codeHash)) {
        await db.update(phoneChecks).set({ attempts: check.attempts + 1 }).where(eq(phoneChecks.id, check.id));
        throw new TRPCError({ code: "BAD_REQUEST", message: "That code is incorrect." });
      }
      await db.delete(phoneChecks).where(eq(phoneChecks.id, check.id));
      const [user] = await db.update(users).set({ phone: check.phone }).where(eq(users.id, ctx.user.id)).returning();
      await logActivity({ action: "updated", entityType: "user", entityId: ctx.user.id, userId: ctx.user.id, changes: { phone: maskPhone(check.phone) } });
      return publicUser(user);
    }),

  /** Turn texted sign-in codes on (needs a confirmed number) or off (needs the password). */
  smsTwoFactorSet: protectedProcedure
    .input(z.object({ enabled: z.boolean(), password: z.string().max(200).optional() }))
    .mutation(async ({ ctx, input }) => {
      if (input.enabled && !ctx.user.phone) {
        throw new TRPCError({ code: "BAD_REQUEST", message: "Add and confirm a mobile number first." });
      }
      if (!input.enabled && !(await verifyPassword(input.password ?? "", ctx.user.passwordHash))) {
        throw new TRPCError({ code: "BAD_REQUEST", message: "Password is incorrect." });
      }
      const db = await requireDb();
      const [user] = await db.update(users).set({ smsTwoFactor: input.enabled }).where(eq(users.id, ctx.user.id)).returning();
      await logActivity({ action: "updated", entityType: "user", entityId: ctx.user.id, userId: ctx.user.id, changes: { smsTwoFactor: input.enabled } });
      return publicUser(user);
    }),

  /** Remove the mobile number (and texted codes with it). Needs the password. */
  phoneRemove: protectedProcedure
    .input(z.object({ password: z.string().min(1).max(200) }))
    .mutation(async ({ ctx, input }) => {
      if (!(await verifyPassword(input.password, ctx.user.passwordHash))) {
        throw new TRPCError({ code: "BAD_REQUEST", message: "Password is incorrect." });
      }
      const db = await requireDb();
      const [user] = await db.update(users).set({ phone: null, smsTwoFactor: false }).where(eq(users.id, ctx.user.id)).returning();
      await logActivity({ action: "updated", entityType: "user", entityId: ctx.user.id, userId: ctx.user.id, changes: { phone: "removed" } });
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
      .where(and(eq(sessions.userId, ctx.user.id), liveSession()))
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
