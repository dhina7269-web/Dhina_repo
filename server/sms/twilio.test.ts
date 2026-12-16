import { describe, expect, it, vi } from "vitest";
import type { Enquiry } from "../../drizzle/schema";
import { enquirySmsText } from "./alerts";
import { alertSmsNumbers, callerNumber, maskPhone, normalisePhone, sendSms, smsConfigured } from "./twilio";

describe("normalisePhone", () => {
  it("reads Indian and international numbers", () => {
    expect(normalisePhone("98765 43210")).toBe("+919876543210");
    expect(normalisePhone("098765-43210")).toBe("+919876543210");
    expect(normalisePhone("+91 (98765) 43210")).toBe("+919876543210");
    expect(normalisePhone("0014155550100")).toBe("+14155550100");
    expect(normalisePhone("+1 415 555 0100")).toBe("+14155550100");
  });
  it("rejects what is not a phone number", () => {
    expect(normalisePhone("12345")).toBeNull();
    expect(normalisePhone("5876543210")).toBeNull(); // 10 digits, not an Indian mobile
    expect(normalisePhone("+0123456789")).toBeNull();
    expect(normalisePhone("call me")).toBeNull();
  });
});

describe("Twilio settings", () => {
  const base = { TWILIO_ACCOUNT_SID: "AC1", TWILIO_CALLER_NUMBER: "+14155550100" };
  it("needs a sender and either the auth token or the API key pair", () => {
    expect(smsConfigured({})).toBe(false);
    expect(smsConfigured(base)).toBe(false);
    expect(smsConfigured({ ...base, TWILIO_AUTH_TOKEN: "t" })).toBe(true);
    expect(smsConfigured({ ...base, TWILIO_API_KEY_SID: "SK1" })).toBe(false);
    expect(smsConfigured({ ...base, TWILIO_API_KEY_SID: "SK1", TWILIO_API_KEY_SECRET: "s" })).toBe(true);
    expect(smsConfigured({ TWILIO_ACCOUNT_SID: "log" })).toBe(true);
  });
  it("reads alert numbers and masks numbers", () => {
    expect(alertSmsNumbers({ ALERT_SMS_TO: "9876543210, junk, +14155550100" })).toEqual(["+919876543210", "+14155550100"]);
    expect(maskPhone("+919876543210")).toBe("•••• 3210");
    expect(callerNumber({ TWILIO_CALLER_NUMBER: "14155550100" })).toBe("+14155550100");
    expect(callerNumber({ TWILIO_CALLER_NUMBER: "+1 415 555 0100" })).toBe("+14155550100");
  });
});

describe("sendSms", () => {
  it("posts to Twilio with the API key when there is one", async () => {
    const fetchMock = vi.fn(async () => new Response(JSON.stringify({ sid: "SM1" }), { status: 201 }));
    vi.stubGlobal("fetch", fetchMock);
    const env = { TWILIO_ACCOUNT_SID: "AC1", TWILIO_CALLER_NUMBER: "+14155550100", TWILIO_AUTH_TOKEN: "tok", TWILIO_API_KEY_SID: "SK1", TWILIO_API_KEY_SECRET: "sec" };
    expect(await sendSms("+919876543210", "hello", env)).toEqual({ ok: true, sid: "SM1" });
    const [url, init] = fetchMock.mock.calls[0] as unknown as [string, RequestInit];
    expect(url).toBe("https://api.twilio.com/2010-04-01/Accounts/AC1/Messages.json");
    expect((init.headers as Record<string, string>).Authorization).toBe(`Basic ${Buffer.from("SK1:sec").toString("base64")}`);
    expect(String(init.body)).toBe("To=%2B919876543210&From=%2B14155550100&Body=hello");
    vi.unstubAllGlobals();
  });
  it("reports Twilio's error instead of throwing", async () => {
    vi.stubGlobal("fetch", vi.fn(async () => new Response(JSON.stringify({ code: 21211, message: "Invalid 'To'" }), { status: 400 })));
    const env = { TWILIO_ACCOUNT_SID: "AC1", TWILIO_CALLER_NUMBER: "+1", TWILIO_AUTH_TOKEN: "tok" };
    const r = await sendSms("+919876543210", "x", env);
    expect(r).toEqual({ ok: false, error: "Twilio 400 (21211): Invalid 'To'" });
    vi.unstubAllGlobals();
  });
});

describe("enquiry text", () => {
  it("is short and links to the enquiry", () => {
    const e = { id: 42, kind: "quote", name: "Asha  Rao", product: "ELISA kit", phone: "+91 98765 43210" } as Enquiry;
    expect(enquirySmsText(e, { SITE_URL: "https://www.example.com/" })).toBe(
      "New quote request: Asha Rao · ELISA kit · Ph +91 98765 43210 · https://www.example.com/admin/enquiries/42",
    );
  });
});
