import { createHash, randomBytes } from "node:crypto";
import type { CookieOptions, NextFunction, Request, Response } from "express";
import { parse as parseCookies } from "cookie";
import { and, eq, gt, lt } from "drizzle-orm";
import { COOKIE_NAME } from "@shared/const";
import { sessions, users, type User } from "../../drizzle/schema";
import { getDb } from "../db";
import { ENV } from "../_core/env";

const SESSION_DAYS = 7;
const SESSION_MS = SESSION_DAYS * 24 * 60 * 60 * 1000;
/** Extend a session's expiry at most once an hour while it is used. */
const TOUCH_EVERY_MS = 60 * 60 * 1000;

export const sha256 = (s: string) => createHash("sha256").update(s).digest("hex");

export function sessionCookieOptions(): CookieOptions {
  return {
    httpOnly: true,
    path: "/",
    sameSite: "lax",
    // Local development runs on http://localhost, where Secure cookies are refused.
    secure: ENV.isProduction,
  };
}

export function clientIp(req: Request): string {
  return (req.ip || req.socket?.remoteAddress || "").slice(0, 64);
}

export async function createSession(req: Request, res: Response, userId: number) {
  const db = await getDb();
  if (!db) throw new Error("Database is not available");
  const token = randomBytes(32).toString("base64url");
  const expiresAt = new Date(Date.now() + SESSION_MS);
  await db.insert(sessions).values({
    tokenHash: sha256(token),
    userId,
    expiresAt,
    userAgent: (req.headers["user-agent"] || "").slice(0, 255),
    ip: clientIp(req),
  });
  // Remove this user's expired sessions while we are here.
  await db.delete(sessions).where(and(eq(sessions.userId, userId), lt(sessions.expiresAt, new Date())));
  res.cookie(COOKIE_NAME, token, { ...sessionCookieOptions(), maxAge: SESSION_MS });
}

export function readToken(req: Request): string | null {
  const header = req.headers.cookie;
  if (!header) return null;
  const token = parseCookies(header)[COOKIE_NAME];
  return token && token.length <= 128 ? token : null;
}

/** The signed-in, active user for this request, or null. */
export async function userFromRequest(req: Request): Promise<User | null> {
  const token = readToken(req);
  if (!token) return null;
  const db = await getDb();
  if (!db) return null;
  const now = new Date();
  const rows = await db
    .select({ session: sessions, user: users })
    .from(sessions)
    .innerJoin(users, eq(users.id, sessions.userId))
    .where(and(eq(sessions.tokenHash, sha256(token)), gt(sessions.expiresAt, now)))
    .limit(1);
  const row = rows[0];
  if (!row || !row.user.active) return null;
  if (now.getTime() - row.session.lastSeenAt.getTime() > TOUCH_EVERY_MS) {
    await db
      .update(sessions)
      .set({ lastSeenAt: now, expiresAt: new Date(now.getTime() + SESSION_MS) })
      .where(eq(sessions.id, row.session.id));
  }
  return row.user;
}

export async function endSession(req: Request, res: Response) {
  const token = readToken(req);
  if (token) {
    const db = await getDb();
    if (db) await db.delete(sessions).where(eq(sessions.tokenHash, sha256(token)));
  }
  res.clearCookie(COOKIE_NAME, sessionCookieOptions());
}

/** Sign a user out everywhere, e.g. after a password change or deactivation. */
export async function endAllSessions(userId: number) {
  const db = await getDb();
  if (db) await db.delete(sessions).where(eq(sessions.userId, userId));
}

/**
 * Express guard for staff-only routes that return files rather than JSON
 * (CV downloads, CSV export, image uploads). Responses are never cached.
 */
export async function requireStaff(req: Request, res: Response, next: NextFunction) {
  const user = await userFromRequest(req).catch(() => null);
  if (!user) {
    res.status(401).send("Please sign in.");
    return;
  }
  res.setHeader("Cache-Control", "no-store");
  next();
}
