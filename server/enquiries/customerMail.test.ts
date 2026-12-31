import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";

// No database and no mail server: both are stand-ins that keep what they get.
const fake = vi.hoisted(() => ({ enquiry: null as any, quotes: [] as any[], told: [] as any[], log: [] as any[], sent: [] as any[], fail: false, options: {} as any }));
vi.mock("nodemailer", () => ({
  default: {
    createTransport: () => ({
      sendMail: async (m: any) => {
        if (fake.fail) throw new Error("Connection timeout");
        fake.sent.push(m);
        return { message: "{}" };
      },
    }),
  },
}));
vi.mock("./store", () => ({ getEnquiry: async (id: number) => (fake.enquiry?.id === id ? fake.enquiry : undefined) }));
vi.mock("../content/store", () => ({ getSettings: async () => ({ phone: "123", email: "office@oprl.example" }), getCustomerOptions: async () => customerOptions(fake.options), alertRecipient: async () => "staff@oprl.example" }));
vi.mock("../orders/store", () => ({ orderOfQuotes: async () => null }));
vi.mock("../db", () => ({
  requireDb: async () => ({
    insert: () => ({ values: async (v: any) => void fake.log.push(v) }),
    // publicStatus sorts the quotes; the "already told" check uses limit.
    select: () => ({ from: () => ({ where: () => ({ orderBy: async () => fake.quotes, limit: async () => fake.told }) }) }),
  }),
}));

import { customerOptions } from "@shared/customerOptions";
import { dueRetries, type Attempt } from "./retry";
import { findRequest, parseReference, statusToken } from "./status";
import { mailStatusChanges, statusEmail, worthMailing } from "./statusMail";

const enquiry = (over = {}) => ({
  id: 142, kind: "quote", source: "website", name: "Dr. Priya Raman", email: "priya@lab.example", product: "ELISA Kit",
  message: "", status: "contacted", createdAt: new Date("2026-12-17T10:00:00Z"), ...over,
});

beforeEach(() => {
  Object.assign(fake, { enquiry: enquiry(), quotes: [], told: [], log: [], sent: [], fail: false, options: {} });
  vi.stubEnv("SMTP_HOST", "smtp.example");
  vi.stubEnv("SITE_URL", "https://oprl.example");
  vi.spyOn(console, "error").mockImplementation(() => {});
});
afterEach(() => {
  vi.unstubAllEnvs();
  vi.restoreAllMocks();
});

describe("status email to the customer", () => {
  it("goes out when the request moves forward, with the link", async () => {
    await mailStatusChanges(new Map([[142, "Received"]]));
    expect(fake.sent).toHaveLength(1);
    expect(fake.sent[0].to).toBe("priya@lab.example");
    expect(fake.sent[0].subject).toBe("Your request ENQ-2026-0142 is in progress");
    expect(fake.sent[0].text).toContain(`https://oprl.example/request/${statusToken(142)}`);
    expect(fake.log[0]).toMatchObject({ kind: "enquiry_status", ok: true, enquiryId: 142 });
  });
  it("tells an accepted quote once, as a confirmed order", async () => {
    fake.enquiry = enquiry({ status: "closed" });
    fake.quotes = [{ id: 1, status: "accepted", sentAt: new Date(), createdAt: new Date() }];
    await mailStatusChanges(new Map([[142, "Quotation sent"]]));
    expect(fake.sent.map(m => m.subject)).toEqual(["Your request ENQ-2026-0142 – order confirmed"]);
  });
  it("mails only the steps switched on in Customer options", async () => {
    fake.options = { statusMails: ["Closed"] };
    await mailStatusChanges(new Map([[142, "Received"]]));
    expect(fake.sent).toEqual([]);
    fake.enquiry = enquiry({ status: "closed" });
    await mailStatusChanges(new Map([[142, "In progress"]]));
    expect(fake.sent).toHaveLength(1);
  });
  it("stays silent without a change, for spam, job applications and imported leads, and when already told", async () => {
    await mailStatusChanges(new Map([[142, "In progress"]]));
    fake.enquiry = enquiry({ status: "spam" });
    await mailStatusChanges(new Map([[142, "In progress"]]));
    fake.enquiry = enquiry({ kind: "job" });
    await mailStatusChanges(new Map([[142, "Received"]]));
    fake.enquiry = enquiry({ source: "indiamart" });
    await mailStatusChanges(new Map([[142, "Received"]]));
    fake.enquiry = enquiry();
    fake.told = [{ id: 1 }];
    await mailStatusChanges(new Map([[142, "Received"]]));
    expect(fake.sent).toEqual([]);
  });
  it("records a failure, so it is tried again", async () => {
    fake.fail = true;
    await mailStatusChanges(new Map([[142, "Received"]]));
    expect(fake.log[0]).toMatchObject({ kind: "enquiry_status", ok: false, error: "Connection timeout" });
  });
  it("never goes backwards and escapes the name", () => {
    expect(worthMailing("Order confirmed", "Quotation sent")).toBe(false);
    expect(worthMailing("In progress", "Received")).toBe(false);
    expect(worthMailing("In progress", "Closed")).toBe(true);
    const mail = statusEmail(enquiry({ name: "<b>Priya</b>" }) as never, "Closed", { phone: "", email: "" })!;
    expect(mail.html).not.toContain("<b>Priya");
  });
});

describe("sending failed emails again", () => {
  const now = Date.parse("2026-12-31T12:00:00Z");
  const at = (min: number, over: Partial<Attempt> = {}): Attempt => ({ kind: "enquiry_confirmation", enquiryId: 1, ok: false, error: "Connection timeout", createdAt: new Date(now - min * 60_000), ...over });
  it("waits longer after each failure and gives up after the sixth", () => {
    expect(dueRetries([at(4)], now)).toEqual([]);
    expect(dueRetries([at(6)], now)).toEqual([{ kind: "enquiry_confirmation", enquiryId: 1 }]);
    expect(dueRetries([at(20), at(10)], now)).toEqual([]);
    expect(dueRetries([at(40), at(16)], now)).toHaveLength(1);
    expect(dueRetries([900, 890, 870, 800, 700, 500].map(m => at(m)), now)).toEqual([]);
  });
  it("leaves alone what was delivered, refused, or is not about an enquiry", () => {
    expect(dueRetries([at(60), at(50, { ok: true, error: null })], now)).toEqual([]);
    expect(dueRetries([at(60, { error: "550 5.1.1 No such user" })], now)).toEqual([]);
    expect(dueRetries([at(60, { kind: "password_reset" }), at(60, { enquiryId: null })], now)).toEqual([]);
  });
});

describe("finding a request by reference and email", () => {
  it("reads the reference as people type it", () => {
    for (const s of ["ENQ-2026-0142", " enq 2026 142 ", "2026-0142", "ENQ–2026–0142"]) expect(parseReference(s)).toEqual({ year: 2026, id: 142 });
    for (const s of ["", "142", "ENQ-2026-0", "ENQ-2026-0142; drop"]) expect(parseReference(s)).toBeNull();
  });
  it("needs both to match", async () => {
    expect(await findRequest("ENQ-2026-0142", " Priya@Lab.example ")).toBe(`/request/${statusToken(142)}`);
    expect(await findRequest("ENQ-2026-0142", "other@lab.example")).toBeNull();
    expect(await findRequest("ENQ-2025-0142", "priya@lab.example")).toBeNull();
    expect(await findRequest("ENQ-2026-0143", "priya@lab.example")).toBeNull();
    fake.enquiry = enquiry({ kind: "job" });
    expect(await findRequest("ENQ-2026-0142", "priya@lab.example")).toBeNull();
  });
});
