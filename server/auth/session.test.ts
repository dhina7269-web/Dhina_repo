import type { Request, Response } from "express";
import { PgDialect } from "drizzle-orm/pg-core";
import type { SQL } from "drizzle-orm";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";

const WEEK = 7 * 24 * 60 * 60 * 1000;
const NOW = new Date("2026-01-15T10:00:00Z");

// A stand-in database that records what the session code asks for.
const calls = { where: null as SQL | null, set: null as Record<string, unknown> | null, inserted: null as Record<string, unknown> | null };
let found: unknown[] = [];
const select = { from: () => select, innerJoin: () => select, where: (w: SQL) => ((calls.where = w), select), limit: async () => found };
const db = {
  select: () => select,
  update: () => ({ set: (v: Record<string, unknown>) => ((calls.set = v), { where: async () => undefined }) }),
  insert: () => ({ values: async (v: Record<string, unknown>) => void (calls.inserted = v) }),
  delete: () => ({ where: async () => undefined }),
};
vi.mock("../db", () => ({ getDb: async () => db }));

const { createSession, userFromRequest } = await import("./session");
const { COOKIE_NAME } = await import("@shared/const");
const req = { headers: { cookie: `${COOKIE_NAME}=abc` }, ip: "127.0.0.1" } as unknown as Request;

beforeEach(() => {
  vi.useFakeTimers();
  vi.setSystemTime(NOW);
  calls.where = calls.set = calls.inserted = null;
  found = [];
});
afterEach(() => vi.useRealTimers());

describe("weekly sign-out", () => {
  it("signs in for exactly 7 days, in the cookie and on the server", async () => {
    const cookie = vi.fn();
    await createSession(req, { cookie } as unknown as Response, 1);
    expect(calls.inserted?.expiresAt).toEqual(new Date(NOW.getTime() + WEEK));
    expect(cookie.mock.calls[0][2].maxAge).toBe(WEEK);
  });

  it("only accepts sessions started within the last 7 days", async () => {
    expect(await userFromRequest(req)).toBeNull();
    const { sql, params } = new PgDialect().sqlToQuery(calls.where!);
    expect(sql).toContain('"sessions"."expiresAt" >');
    expect(sql).toContain('"sessions"."createdAt" >');
    expect(params).toContain(NOW.toISOString());
    expect(params).toContain(new Date(NOW.getTime() - WEEK).toISOString());
  });

  it("does not extend the week while the admin panel is in use", async () => {
    const user = { id: 1, active: true };
    found = [{ user, session: { id: 5, lastSeenAt: new Date(NOW.getTime() - 2 * 60 * 60 * 1000) } }];
    expect(await userFromRequest(req)).toBe(user);
    expect(calls.set).toEqual({ lastSeenAt: NOW });
  });
});
