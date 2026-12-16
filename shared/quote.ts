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
};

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
