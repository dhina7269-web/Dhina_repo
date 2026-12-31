import { describe, expect, it } from "vitest";
import { EMPTY_QUOTE_DETAILS, formatInr, GSTIN_RE, HSN_RE, IFSC_RE, lineTotal, parsePrice, quoteNumber, quoteTotals } from "@shared/quote";
import { signedToken, tokenId } from "../enquiries/status";
import { quoteEmail } from "./email";
import { customerKeyOf } from "../customers/router";
import { listCatalogueDiff, type CatalogueEntry } from "../products/catalogue";

describe("quote maths", () => {
  it("applies discount per line, then GST on the subtotal", () => {
    const items = [
      { name: "Kit", qty: 2, unit: "Kit", unitPrice: 6100, discountPct: 10 },
      { name: "Buffer", qty: 3, unit: "Piece", unitPrice: 250.5, discountPct: 0 },
    ];
    expect(lineTotal(items[0])).toBe(10980);
    expect(quoteTotals(items, 18)).toEqual({ subtotal: 11731.5, gst: 2111.67, total: 13843.17 });
  });
  it("clamps silly discounts and reads catalogue prices", () => {
    expect(lineTotal({ name: "x", qty: 1, unit: "", unitPrice: 100, discountPct: 150 })).toBe(0);
    expect(parsePrice("4,850")).toBe(4850);
    expect(parsePrice("Rs 1,200.50 / Kit")).toBe(1200.5);
    expect(parsePrice("Ask for price")).toBe(0);
    expect(quoteNumber(42, "2026-03-01T00:00:00Z")).toBe("Q-2026-0042");
    expect(formatInr(123456.5)).toBe("Rs 1,23,456.50");
  });
});

describe("quote email", () => {
  it("escapes customer text in the HTML version", () => {
    const mail = quoteEmail(
      {
        id: 7, enquiryId: null, customerName: "<script>x</script>", customerEmail: "a@b.c", customerPhone: null, customerCompany: "A & B", customerGstin: null, copiedFromId: null, lastReminderAt: null, acceptedAt: null, acceptedBy: null, acceptedPo: null, acceptedNote: null,
        items: [{ name: "Kit <b>", qty: 1, unit: "Kit", unitPrice: 100, discountPct: 0 }], gstPct: "18", notes: null,
        validUntil: null, status: "draft", sentAt: new Date("2026-01-05"), createdBy: 1, createdAt: new Date("2026-01-05"), updatedAt: new Date(),
      },
      "Dear <you>",
      { phone: "1", email: "s@x.y", address: ["Chennai"] }
    );
    expect(mail.subject).toBe("Quotation Q-2026-0007 – OPRL Biosciences");
    expect(mail.html).not.toContain("<script>");
    expect(mail.html).toContain("&lt;script&gt;");
    expect(mail.html).toContain("A &amp; B");
    expect(mail.text).toContain("Total: Rs 118.00");
  });
});

describe("quotation details for purchase departments", () => {
  const quote = {
    id: 7, enquiryId: null, customerName: "Asha", customerEmail: "a@b.c", customerPhone: null, customerCompany: null, customerGstin: "33ABCDE1234F1Z5",
    items: [{ name: "Kit", qty: 1, unit: "Kit", unitPrice: 100, discountPct: 0, hsn: "38220090" }], gstPct: "18", notes: null,
    validUntil: null, status: "sent" as const, sentAt: new Date("2026-01-05"), copiedFromId: null, lastReminderAt: null, acceptedAt: null, acceptedBy: null, acceptedPo: null, acceptedNote: null,
    createdBy: 1, createdAt: new Date("2026-01-05"), updatedAt: new Date(),
  };
  const company = { phone: "1", email: "s@x.y", address: ["Chennai"] };
  it("shows GSTIN, HSN, bank account and the link when they are set", () => {
    const details = { ...EMPTY_QUOTE_DETAILS, gstin: "33AAAAA0000A1Z5", accountName: "OPRL", accountNumber: "001122334455", bankName: "Test Bank", ifsc: "TEST0123456" };
    const mail = quoteEmail(quote, "Hi", { ...company, details }, "https://oprl.example/quote/7-x");
    for (const body of [mail.text, mail.html])
      for (const part of ["33AAAAA0000A1Z5", "33ABCDE1234F1Z5", "38220090", "001122334455", "TEST0123456", "https://oprl.example/quote/7-x"]) expect(body).toContain(part);
  });
  it("leaves out what is not set", () => {
    const mail = quoteEmail({ ...quote, customerGstin: null, items: [{ ...quote.items[0], hsn: "" }] }, "Hi", { ...company, details: EMPTY_QUOTE_DETAILS });
    for (const body of [mail.text, mail.html]) expect(body).not.toMatch(/GSTIN|HSN|Bank details|accept/i);
  });
  it("checks the format of the codes", () => {
    expect(GSTIN_RE.test("33ABCDE1234F1Z5")).toBe(true);
    expect(GSTIN_RE.test("33ABCDE1234F1X5")).toBe(false);
    expect(IFSC_RE.test("HDFC0001234")).toBe(true);
    expect(IFSC_RE.test("HDFC1001234")).toBe(false);
    expect(HSN_RE.test("3822")).toBe(true);
    expect(HSN_RE.test("382")).toBe(false);
  });
});

describe("quote links", () => {
  it("open only the quote they were made for, never a request", () => {
    const token = signedToken("quote", 7);
    expect(tokenId(token, "quote")).toBe(7);
    expect(tokenId(token)).toBeNull();
    expect(tokenId(signedToken("enquiry-status", 7), "quote")).toBeNull();
    expect(tokenId(token.replace("7-", "8-"), "quote")).toBeNull();
  });
});

describe("customer key", () => {
  it("uses the email, else the last 10 phone digits", () => {
    expect(customerKeyOf(" Lab@Uni.EDU ", "999")).toBe("lab@uni.edu");
    expect(customerKeyOf(null, "+91 98765-43210")).toBe("tel:9876543210");
    expect(customerKeyOf("", "")).toBeNull();
  });
});

describe("publish change list", () => {
  const base = (over: Partial<CatalogueEntry>): CatalogueEntry => ({
    id: 1, slug: "a", category: "C", categoryPage: "c", categoryDescription: "", name: "A", url: "", price: "100", unit: "Kit",
    specs: [], description: [], extraTables: [], additional: [], images: [], youtube: [], brochure: "", mainImage: "", ...over,
  });
  it("names what changed, with the old and new price", () => {
    const published = [base({}), base({ id: 2, name: "Gone" })];
    const current = [base({ price: "120", description: ["new"] }), base({ id: 3, name: "Fresh" })];
    const out = listCatalogueDiff(current, published);
    expect(out).toEqual([
      { id: 1, name: "A", kind: "changed", fields: ["price", "description"], price: { from: "100", to: "120" } },
      { id: 3, name: "Fresh", kind: "added", fields: [] },
      { id: 2, name: "Gone", kind: "removed", fields: [] },
    ]);
  });
});
