import { createServer, type Server } from "node:http";
import type { AddressInfo } from "node:net";
import express from "express";
import { afterAll, beforeAll, beforeEach, describe, expect, it, vi } from "vitest";

// Stand-ins for the database and the mail server.
const fake = vi.hoisted(() => ({ rows: [] as any[], sent: [] as any[], options: {} as any }));
vi.mock("nodemailer", () => ({ default: { createTransport: () => ({ sendMail: async (m: any) => (fake.sent.push(m), { message: "{}" }) }) } }));
vi.mock("../content/store", () => ({ getSettings: async () => ({ phone: "123", email: "" }), getCustomerOptions: async () => customerOptions(fake.options), alertRecipient: async () => "staff@oprl.example" }));
vi.mock("../sms/alerts", () => ({ sendEnquirySmsAlert: async () => {} }));
vi.mock("../db", () => ({
  requireDb: async () => ({ insert: () => ({ values: async () => {} }), select: () => ({ from: () => ({ where: () => ({ orderBy: async () => [] }) }) }) }),
}));
vi.mock("./store", () => {
  const own = (email: string) => fake.rows.filter(r => r.email === email && r.kind !== "job");
  return {
    getEnquiry: async (id: number) => fake.rows.find(r => r.id === id),
    insertEnquiry: async (v: any) => {
      const row = { id: fake.rows.length + 1, source: "website", status: "new", createdAt: new Date("2026-12-31T10:00:00Z"), ...v };
      fake.rows.push(row);
      return row;
    },
    emailKnown: async (e: string) => own(e).some(r => r.emailVerified),
    requestIdsByEmail: async (e: string) => own(e).map(r => r.id).reverse(),
    markEmailVerified: async (e: string, id?: number) => own(e).filter(r => !id || r.id === id).map(r => (r.emailVerified = true)).length,
    correctEmail: async (id: number, from: string, to: string) => own(from).filter(r => r.id === id && !r.emailVerified).map(r => (r.email = to)).length > 0,
    exportEnquiries: async () => [],
  };
});

import { customerOptions } from "@shared/customerOptions";
import { checkCode, codeFor, newTicket, readTicket } from "./emailCode";
import { emailCodeRoutes } from "./emailCodeHttp";
import { enquiryRoutes } from "./http";

let server: Server;
let base = "";
let ip = 0;
beforeAll(async () => {
  vi.stubEnv("SMTP_HOST", "smtp.example");
  vi.stubEnv("SITE_URL", "https://oprl.example");
  const app = express();
  app.set("trust proxy", 1);
  app.use(express.json());
  app.use(enquiryRoutes, emailCodeRoutes);
  server = createServer(app).listen(0);
  await new Promise(r => server.once("listening", r));
  base = `http://127.0.0.1:${(server.address() as AddressInfo).port}`;
});
afterAll(() => {
  server.close();
  vi.unstubAllEnvs();
});
beforeEach(() => {
  fake.rows = [];
  fake.sent = [];
  fake.options = {};
  ip++;
});
const headers = () => ({ "X-Forwarded-For": `10.0.0.${ip}` });
const post = async (url: string, body: object) => {
  const r = await fetch(base + url, { method: "POST", headers: { "Content-Type": "application/json", ...headers() }, body: JSON.stringify(body) });
  return { status: r.status, ...(await r.json()) } as any;
};
const send = async (email: string) => {
  const fd = new FormData();
  Object.entries({ form: "enquiry", name: "Ravi", phone: "9840012345", email, message: "Please quote" }).forEach(([k, v]) => fd.set(k, v));
  return (await fetch(`${base}/api/enquiries`, { method: "POST", body: fd, headers: headers() })).json() as any;
};
const mailTo = async (to: string, n = 1) => {
  await vi.waitFor(() => expect(fake.sent.filter(m => m.to === to).length).toBeGreaterThanOrEqual(n));
  return fake.sent.filter(m => m.to === to);
};
const codeIn = (m: any) => /Your code: (\d{6})/.exec(m.text)?.[1];
const other = (code: string) => (code === "000000" ? "111111" : "000000");

describe("tickets and codes", () => {
  it("cannot be forged, reused for something else or used late", () => {
    const t = newTicket("track", " Ravi@Lab.example ");
    expect(readTicket(t, "track")?.email).toBe("ravi@lab.example");
    expect(readTicket(t, "session")).toBeNull();
    expect(readTicket(`${t}x`, "track")).toBeNull();
    const body = Buffer.from(JSON.stringify({ kind: "session", email: "a@b.c", nonce: "x", at: Date.now() })).toString("base64url");
    expect(readTicket(`${body}.${t.split(".")[1]}`, "session")).toBeNull();
    expect(checkCode(t, "track", codeFor(t)).ok).toBe(true);
    expect(checkCode(t, "track", codeFor(t), Date.now() + 11 * 60_000)).toEqual({ ok: false, reason: "expired" });
  });
  it("lock after five wrong codes, even for the right one", () => {
    const t = newTicket("track", "a@b.c");
    const bad = other(codeFor(t));
    const results = Array.from({ length: 5 }, () => (checkCode(t, "track", bad) as any).reason);
    expect(results).toEqual(["wrong", "wrong", "wrong", "wrong", "blocked"]);
    expect(checkCode(t, "track", codeFor(t))).toEqual({ ok: false, reason: "blocked" });
  });
});

describe("after a quote request", () => {
  it("saves first, then confirms the address with the emailed code", async () => {
    const r = await send("ravi@lab.example");
    expect(r).toMatchObject({ ok: true, reference: "ENQ-2026-0001" });
    expect(fake.rows[0].emailVerified).toBe(false);
    const code = codeIn((await mailTo("ravi@lab.example"))[0])!;
    expect(JSON.stringify(r)).not.toContain(code);
    expect((await post("/api/enquiry-email/check", { ticket: r.verify, code: other(code) })).status).toBe(400);
    expect(fake.rows[0].emailVerified).toBe(false);
    const done = await post("/api/enquiry-email/check", { ticket: r.verify, code });
    expect(fake.rows[0].emailVerified).toBe(true);
    // Confirming also opens the tracking page, without a second code.
    expect((await post("/api/track/list", { session: done.session })).requests).toHaveLength(1);
    // A returning customer is not asked again.
    expect((await send("ravi@lab.example")).verify).toBeUndefined();
    expect(fake.rows[1].emailVerified).toBe(true);
  });
  it("corrects a mistyped address, tells staff, and retires the old code", async () => {
    const r = await send("ravi@gmial.example");
    const oldCode = codeIn((await mailTo("ravi@gmial.example"))[0])!;
    const fixed = await post("/api/enquiry-email/resend", { ticket: r.verify, email: "ravi@gmail.example" });
    expect(fake.rows[0].email).toBe("ravi@gmail.example");
    expect((await mailTo("staff@oprl.example", 2))[1].subject).toMatch(/^Corrected email address/);
    expect((await post("/api/enquiry-email/check", { ticket: r.verify, code: oldCode })).ok).toBe(false);
    const code = codeIn((await mailTo("ravi@gmail.example"))[0])!;
    expect((await post("/api/enquiry-email/check", { ticket: fixed.ticket, code })).ok).toBe(true);
    // Once proven, the address cannot be changed from outside.
    expect((await post("/api/enquiry-email/resend", { ticket: fixed.ticket, email: "x@y.example" })).ok).toBe(false);
  });
  it("stops sending codes to one address after five in an hour", async () => {
    let { verify: ticket } = await send("busy@lab.example");
    for (let i = 0; i < 4; i++) ticket = (await post("/api/enquiry-email/resend", { ticket, email: "busy@lab.example" })).ticket;
    expect((await post("/api/enquiry-email/resend", { ticket, email: "busy@lab.example" })).status).toBe(429);
  });
});

describe("Track your request", () => {
  it("lists every request of the address after the code, without job applications", async () => {
    await send("meena@lab.example");
    await send("someone@else.example");
    await send("meena@lab.example");
    fake.rows.push({ ...fake.rows[0], id: 4, kind: "job" });
    fake.sent = [];
    const { ticket } = await post("/api/track/start", { email: "Meena@lab.example" });
    const code = codeIn((await mailTo("meena@lab.example"))[0])!;
    expect(fake.sent[0].subject).not.toContain(code);
    const r = await post("/api/track/check", { ticket, code });
    expect(r.requests.map((q: any) => q.reference)).toEqual(["ENQ-2026-0003", "ENQ-2026-0001"]);
    expect(r.requests[0].link).toMatch(/^\/request\/3-/);
    expect(await post("/api/track/list", { session: r.session })).toMatchObject({ email: "meena@lab.example", requests: [{ firstName: "Ravi" }, {}] });
    expect((await post("/api/track/list", { session: ticket })).status).toBe(401);
  });
  it("answers the same for an unknown address, but sends nothing", async () => {
    const r = await post("/api/track/start", { email: "stranger@lab.example" });
    expect(r).toMatchObject({ status: 200, ok: true });
    await new Promise(done => setTimeout(done, 50));
    expect(fake.sent).toEqual([]);
  });
});

describe("Customer options switched off", () => {
  it("asks for no code and labels nothing as unverified", async () => {
    fake.options = { emailCode: false };
    const r = await send("off@lab.example");
    expect(r.ok).toBe(true);
    expect(r.verify).toBeUndefined();
    expect(fake.rows[0].emailVerified).toBeNull();
    expect(codeIn((await mailTo("off@lab.example"))[0])).toBeUndefined();
  });
  it("stops every way of finding a request, but not confirming an address", async () => {
    const r = await send("closed@lab.example");
    const code = codeIn((await mailTo("closed@lab.example"))[0])!;
    fake.options = { trackPage: false };
    for (const url of ["/api/track/start", "/api/track/check", "/api/track/list", "/api/request-status/find"])
      expect((await post(url, { email: "closed@lab.example", reference: r.reference })).status).toBe(403);
    expect((await post("/api/enquiry-email/check", { ticket: r.verify, code })).ok).toBe(true);
  });
});
