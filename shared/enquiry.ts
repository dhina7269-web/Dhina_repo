/** Helpers shared by the enquiry form, the server and the admin panel. */

/** The reference a visitor is given for an enquiry, e.g. "ENQ-2026-0142". */
export const enquiryRef = (id: number, createdAt: Date | string) =>
  `ENQ-${new Date(createdAt).getFullYear()}-${String(id).padStart(4, "0")}`;

/**
 * Quote requests from the product quote panel store the quantity and the
 * catalogue number as the first lines of the message, so they show up in
 * the alert email, the admin panel and the CSV export without new columns.
 */
export function quoteMessage(opts: { quantity?: string; sku?: string; notes?: string }): string {
  const head = [
    opts.quantity?.trim() ? `Quantity: ${opts.quantity.trim()}` : "",
    opts.sku?.trim() ? `Catalogue no.: ${opts.sku.trim()}` : "",
  ].filter(Boolean);
  const notes = opts.notes?.trim() || "";
  return [head.join("\n"), notes].filter(Boolean).join("\n\n");
}

/** The whole-number quantity from a quote message ("Quantity: 5 kits" → 5), or 1. */
export function quoteQuantity(message: string | null | undefined): number {
  const m = /^Quantity:\s*(\d{1,6})/im.exec(message || "");
  const n = m ? Number(m[1]) : 1;
  return n >= 1 ? n : 1;
}
