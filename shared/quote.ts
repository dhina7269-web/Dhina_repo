import type { PublicOrder } from "./order";

/**
 * Quotation maths, shared by the server (emails) and the admin panel (editor,
 * print view) so every place shows the same totals.
 */
export type QuoteLine = {
  productId?: number;
  name: string;
  qty: number;
  unit: string;
  unitPrice: number;
  discountPct: number;
  /** GST tariff code. */
  hsn?: string;
};

/** What a purchase department needs on every quotation. Admin → Quotes → Quote details. */
export type QuoteDetails = {
  gstin: string;
  accountName: string;
  accountNumber: string;
  bankName: string;
  branch: string;
  ifsc: string;
  /** Filled in as the terms of each new quote. */
  terms: string;
};
export const EMPTY_QUOTE_DETAILS: QuoteDetails = { gstin: "", accountName: "", accountNumber: "", bankName: "", branch: "", ifsc: "", terms: "" };

export const GSTIN_RE = /^\d{2}[A-Z]{5}\d{4}[A-Z][A-Z\d]Z[A-Z\d]$/;
export const IFSC_RE = /^[A-Z]{4}0[A-Z\d]{6}$/;
export const HSN_RE = /^\d{4,8}$/;

/** The bank account as label and value rows; empty until an account number is set. */
export const bankRows = (d: QuoteDetails): [string, string][] =>
  d.accountNumber
    ? ([["Account name", d.accountName], ["Account number", d.accountNumber], ["Bank", [d.bankName, d.branch].filter(Boolean).join(", ")], ["IFSC", d.ifsc]] as [string, string][]).filter(([, v]) => v)
    : [];

/** A sent quote with no answer this many days after it, or the last reminder, went out needs a follow-up. */
export const FOLLOW_UP_DAYS = 3;

const round2 = (n: number) => Math.round(n * 100) / 100;

export function lineTotal(l: QuoteLine): number {
  const disc = Math.min(Math.max(l.discountPct || 0, 0), 100);
  return round2((l.qty || 0) * (l.unitPrice || 0) * (1 - disc / 100));
}

export function quoteTotals(items: QuoteLine[], gstPct: number) {
  const subtotal = round2(items.reduce((s, l) => s + lineTotal(l), 0));
  const gst = round2((subtotal * (gstPct || 0)) / 100);
  return { subtotal, gst, total: round2(subtotal + gst) };
}

/** "Q-2026-0042": the year it was created plus its id. */
export const quoteNumber = (id: number, createdAt: Date | string) =>
  `Q-${new Date(createdAt).getFullYear()}-${String(id).padStart(4, "0")}`;

export const formatInr = (n: number) =>
  "Rs " + n.toLocaleString("en-IN", { minimumFractionDigits: 2, maximumFractionDigits: 2 });

/** "4,850" or "Rs 4,850.00 / Kit" → 4850; anything without a number → 0. */
export function parsePrice(text: string | null | undefined): number {
  const m = (text || "").replace(/,/g, "").match(/\d+(\.\d+)?/);
  return m ? Number(m[0]) : 0;
}

const TITLES = new Set(["dr", "mr", "mrs", "ms", "miss", "prof", "sir", "smt", "shri", "sri"]);

/** "Dr. Priya Raman" → "Priya": the first word that isn't a title like Dr or Mr. */
export function greetingName(full: string): string {
  const words = full.trim().split(/\s+/).filter(Boolean);
  const first = words.find(w => !TITLES.has(w.replace(/\.$/, "").toLowerCase()));
  return first ?? words[0] ?? "";
}

/** What the customer sees on a quotation's own page. */
export type PublicQuote = {
  number: string;
  date: string;
  validUntil: string | null;
  customerName: string;
  customerCompany: string;
  customerGstin: string;
  items: Omit<QuoteLine, "productId">[];
  gstPct: number;
  totals: { subtotal: number; gst: number; total: number };
  notes: string;
  company: { phone: string; email: string; address: string[]; details: QuoteDetails };
  /** open: it can be accepted. replaced: a newer version was sent. */
  state: "open" | "accepted" | "expired" | "replaced" | "closed";
  acceptedAt: string | null;
  order: (PublicOrder & { paid: number; balance: number }) | null;
};
