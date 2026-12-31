import type { Enquiry } from "../../drizzle/schema";

/**
 * One CSV cell. Values that a spreadsheet would treat as a formula
 * (starting with = + - @ or a tab/CR) get a leading apostrophe, so a visitor
 * cannot plant a formula that runs when staff open the export in Excel.
 */
export function csvCell(value: unknown): string {
  let s = value == null ? "" : value instanceof Date ? value.toISOString().replace("T", " ").slice(0, 19) : String(value);
  if (/^[=+\-@\t\r]/.test(s)) s = `'${s}`;
  return /[",\r\n]/.test(s) ? `"${s.replace(/"/g, '""')}"` : s;
}

const COLUMNS: [string, (e: Enquiry) => unknown][] = [
  ["ID", e => e.id],
  ["Received (UTC)", e => e.createdAt],
  ["Type", e => e.kind],
  ["Status", e => e.status],
  ["Cancelled by customer (UTC)", e => e.cancelledAt],
  ["Cancel reason", e => e.cancelReason],
  ["Name", e => e.name],
  ["Phone", e => e.phone],
  ["Email", e => e.email],
  ["Product", e => e.product],
  ["Position", e => e.position],
  ["Message", e => e.message],
  ["CV file", e => e.fileName],
  ["Notes", e => e.notes],
  ["Source", e => e.source],
];

export function enquiriesCsv(rows: Enquiry[]): string {
  const lines = [COLUMNS.map(c => csvCell(c[0])).join(",")];
  for (const r of rows) lines.push(COLUMNS.map(c => csvCell(c[1](r))).join(","));
  // BOM so Excel opens UTF-8 (₹, names in Tamil, etc.) correctly.
  return "﻿" + lines.join("\r\n") + "\r\n";
}
