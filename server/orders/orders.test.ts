import { describe, expect, it } from "vitest";
import { balanceOf, orderNumber } from "@shared/order";
import { orderEmail } from "./mail";
import { webAddress } from "./router";
import { stepDates, toPublicOrder } from "./store";

const at = new Date("2026-12-31T06:00:00Z");
const row = {
  id: 7, quoteId: 3, status: "dispatched" as const, total: "11800.00", poNumber: null, address: "Lab 2", expectedOn: "2027-01-05", courier: "DTDC <b>", trackingNo: "D123", trackingUrl: "https://track.example/?n=1&x=2",
  notes: "staff only", packedAt: at, dispatchedAt: at, deliveredAt: null, cancelledAt: null, createdBy: 1, createdAt: at, updatedAt: at,
};

describe("orders", () => {
  it("numbers orders and treats paise as rounding", () => {
    expect(orderNumber(7, at)).toBe("O-2026-0007");
    expect(balanceOf(11800, 5000)).toBe(6800);
    expect(balanceOf(11799.6, 11799)).toBe(0);
    expect(balanceOf(100, 100.4)).toBe(0);
    expect(balanceOf(0.3, 0.1 + 0.2)).toBe(0);
  });
  it("dates the step it moves to and clears the ones after it", () => {
    expect(stepDates("dispatched", at)).toEqual({ cancelledAt: null, dispatchedAt: at, deliveredAt: null });
    expect(stepDates("confirmed", at)).toEqual({ cancelledAt: null, packedAt: null, dispatchedAt: null, deliveredAt: null });
    // What was done before stays on a cancelled order.
    expect(stepDates("cancelled", at)).toEqual({ cancelledAt: at });
  });
  it("shows customers no amounts, address or team notes", () => {
    const shown = JSON.stringify(toPublicOrder(row));
    for (const secret of ["11800", "staff only", "Lab 2"]) expect(shown).not.toContain(secret);
    expect(toPublicOrder(row).dates).toEqual({ confirmed: at.toISOString(), packed: at.toISOString(), dispatched: at.toISOString() });
  });
  it("takes only web addresses as tracking links", () => {
    for (const ok of ["", "https://dtdc.example/t?x=1", "HTTP://a.example"]) expect(webAddress.safeParse(ok).success).toBe(true);
    for (const bad of ["javascript:alert(1)", "dtdc.example", "data:text/html,x", "https://"]) expect(webAddress.safeParse(bad).success).toBe(false);
  });
});

describe("order email", () => {
  const customer = { name: "Dr. Priya Raman", items: [{ name: "Kit <i>", qty: 2, unit: "Kit", unitPrice: 1, discountPct: 0 }] };
  it("has the courier and tracking once it is sent", () => {
    const m = orderEmail(toPublicOrder(row), customer, { phone: "044 1", email: "a@b.example" }, "https://site.example/quote/3-x");
    expect(m.subject).toBe("Your order O-2026-0007 is on its way");
    expect(m.text).toContain("Dear Priya,");
    expect(m.text).toContain("Tracking number: D123");
    expect(m.text).toContain("Expected delivery: 5 Jan 2027");
    expect(m.html).toContain("DTDC &lt;b&gt;");
    expect(m.html).toContain("https://track.example/?n=1&amp;x=2");
    expect(m.html).not.toContain("<i>");
  });
  it("leaves them out before that", () => {
    const m = orderEmail({ ...toPublicOrder(row), status: "packed" }, customer, { phone: "", email: "" }, "");
    expect(m.text).not.toMatch(/D123|DTDC|track\.example/);
  });
});
