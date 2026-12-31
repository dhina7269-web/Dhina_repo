/** Helpers shared by the enquiry form, the server and the admin panel. */

/** The reference a visitor is given for an enquiry, e.g. "ENQ-2026-0142". */
export const enquiryRef = (id: number, createdAt: Date | string) =>
  `ENQ-${new Date(createdAt).getFullYear()}-${String(id).padStart(4, "0")}`;

/** One product in a quote request from the quote panel. */
export type QuoteItem = { name: string; quantity: string; sku?: string };

const ITEMS_HEAD = "Products requested:";

/**
 * Quote requests from the quote panel list their products as the first
 * block of the message, one product per numbered line with its quantity
 * and catalogue number indented below, so the alert email, the admin
 * panel and the CSV export show them without new database columns:
 *
 *   Products requested:
 *   1. ELISA Kit
 *      Quantity: 5 kits
 *      Catalogue no.: EK-01
 *
 *   <the customer's notes>
 */
export function quoteMessage(items: QuoteItem[], notes?: string): string {
  const oneLine = (s: string) => s.replace(/\s+/g, " ").trim();
  const block = [
    ITEMS_HEAD,
    ...items.flatMap((it, i) => [
      `${i + 1}. ${oneLine(it.name)}`,
      `   Quantity: ${oneLine(it.quantity)}`,
      ...(it.sku?.trim() ? [`   Catalogue no.: ${oneLine(it.sku)}`] : []),
    ]),
  ].join("\n");
  return [block, notes?.trim() || ""].filter(Boolean).join("\n\n");
}

/** The products listed by quoteMessage, or [] for any other message. */
export function quoteItems(message: string | null | undefined): QuoteItem[] {
  const lines = (message || "").replace(/\r\n/g, "\n").split("\n");
  if (lines[0]?.trim() !== ITEMS_HEAD) return [];
  const items: QuoteItem[] = [];
  for (const line of lines.slice(1)) {
    if (!line.trim()) break;
    const start = /^\d+\.\s+(.+)$/.exec(line);
    const field = /^\s+(Quantity|Catalogue no\.):\s*(.*)$/.exec(line);
    if (start) items.push({ name: start[1].trim(), quantity: "" });
    else if (field && items.length) {
      const it = items[items.length - 1];
      if (field[1] === "Quantity") it.quantity = field[2].trim();
      else it.sku = field[2].trim();
    }
  }
  return items;
}

/** The whole number at the start of a quantity ("5 kits" → 5), or 1. */
export function quantityNumber(quantity: string | null | undefined): number {
  const m = /^\s*(\d{1,6})/.exec(quantity || "");
  const n = m ? Number(m[1]) : 1;
  return n >= 1 ? n : 1;
}

/** "ELISA Kit" or "ELISA Kit and 2 more" for subjects and headings. */
export function itemsSummary(items: QuoteItem[], fallback: string | null | undefined): string {
  const first = items[0]?.name || fallback || "";
  return items.length > 1 ? `${first} and ${items.length - 1} more` : first;
}

/** Steps a quote request moves through, as shown to the customer. */
export const STATUS_STEPS = ["Received", "In progress", "Quotation sent", "Order confirmed"] as const;
export type StatusStep = (typeof STATUS_STEPS)[number] | "Closed" | "Cancelled";

/** Why a customer cancels, as offered on their request page. */
export const CANCEL_REASONS = [
  "I no longer need it",
  "I bought it somewhere else",
  "The price is too high",
  "It would take too long",
  "I sent it by mistake or twice",
  "Another reason",
] as const;
export type CancelReason = (typeof CANCEL_REASONS)[number];
export const OTHER_REASON: CancelReason = "Another reason";

/** The chosen reason and the customer's own words as one line for staff. */
export function cancelReasonText(reason: CancelReason, details: string): string {
  const own = details.replace(/\s+/g, " ").trim();
  if (reason === OTHER_REASON) return own;
  return own ? `${reason}: ${own}` : reason;
}
