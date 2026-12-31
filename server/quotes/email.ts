import type { Quote } from "../../drizzle/schema";
import { bankRows, formatInr, lineTotal, quoteNumber, quoteTotals, type QuoteDetails } from "@shared/quote";

type Company = { phone: string; email: string; address: string[]; details?: QuoteDetails };

const esc = (s: string) =>
  s.replace(/[&<>"']/g, c => ({ "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;", "'": "&#39;" })[c]!);

const fmtDate = (d: Date | string | null) =>
  d ? new Date(d).toLocaleDateString("en-IN", { day: "numeric", month: "short", year: "numeric" }) : "";

/** The quotation as an email: a formatted HTML table plus a plain-text copy. link opens it online to accept. */
export function quoteEmail(q: Quote, message: string, company: Company, link = "") {
  const number = quoteNumber(q.id, q.createdAt);
  const gstPct = Number(q.gstPct);
  const t = quoteTotals(q.items, gstPct);
  const subject = `Quotation ${number} – OPRL Biosciences`;
  const gstinLine = company.details?.gstin ? `GSTIN: ${company.details.gstin}` : "";
  const bank = company.details ? bankRows(company.details) : [];
  const withHsn = q.items.some(l => l.hsn);
  const contact = [company.phone, company.email].filter(Boolean).join(" · ");

  const textLines = [
    message.trim(),
    "",
    `QUOTATION ${number}`,
    `Date: ${fmtDate(q.sentAt ?? new Date())}${q.validUntil ? ` · Valid until: ${fmtDate(q.validUntil)}` : ""}`,
    "",
    ...q.items.map(
      (l, i) =>
        `${i + 1}. ${l.name}${l.hsn ? ` (HSN ${l.hsn})` : ""} — ${l.qty} ${l.unit || ""} × ${formatInr(l.unitPrice)}${l.discountPct ? ` less ${l.discountPct}%` : ""} = ${formatInr(lineTotal(l))}`
    ),
    "",
    `Subtotal: ${formatInr(t.subtotal)}`,
    `GST ${gstPct}%: ${formatInr(t.gst)}`,
    `Total: ${formatInr(t.total)}`,
    q.customerGstin ? `Customer GSTIN: ${q.customerGstin}` : undefined,
    q.notes ? `\nTerms: ${q.notes}` : "",
    ...(bank.length ? ["", "Bank details:", ...bank.map(([k, v]) => `${k}: ${v}`)] : []),
    ...(link ? ["", `View and accept this quotation online: ${link}`] : []),
    "",
    "--",
    "OPRL Biosciences",
    contact,
    ...company.address,
    gstinLine || undefined,
  ].filter(l => l !== undefined);

  const row = (l: Quote["items"][number], i: number) => `
      <tr>
        <td style="padding:8px;border-bottom:1px solid #e3e7ec">${i + 1}</td>
        <td style="padding:8px;border-bottom:1px solid #e3e7ec">${esc(l.name)}</td>${withHsn ? `<td style="padding:8px;border-bottom:1px solid #e3e7ec">${esc(l.hsn || "—")}</td>` : ""}
        <td style="padding:8px;border-bottom:1px solid #e3e7ec;text-align:right">${l.qty} ${esc(l.unit || "")}</td>
        <td style="padding:8px;border-bottom:1px solid #e3e7ec;text-align:right">${formatInr(l.unitPrice)}</td>
        <td style="padding:8px;border-bottom:1px solid #e3e7ec;text-align:right">${l.discountPct ? `${l.discountPct}%` : "—"}</td>
        <td style="padding:8px;border-bottom:1px solid #e3e7ec;text-align:right">${formatInr(lineTotal(l))}</td>
      </tr>`;
  const sumRow = (label: string, value: string, bold = false) => `
      <tr><td colspan="${withHsn ? 6 : 5}" style="padding:6px 8px;text-align:right;${bold ? "font-weight:700" : ""}">${label}</td>
      <td style="padding:6px 8px;text-align:right;${bold ? "font-weight:700" : ""}">${value}</td></tr>`;

  const html = `<!doctype html><html><body style="margin:0;padding:24px;background:#f4f6f8;font-family:Arial,Helvetica,sans-serif;color:#1d2733">
  <div style="max-width:720px;margin:0 auto;background:#fff;border-radius:10px;padding:24px">
    <p style="white-space:pre-wrap;margin:0 0 20px">${esc(message.trim())}</p>
    <h2 style="margin:0 0 4px;color:#0c477a">Quotation ${number}</h2>
    <p style="margin:0 0 16px;color:#6b7684;font-size:13px">
      For ${esc(q.customerName)}${q.customerCompany ? `, ${esc(q.customerCompany)}` : ""} ·
      ${fmtDate(q.sentAt ?? new Date())}${q.validUntil ? ` · valid until ${fmtDate(q.validUntil)}` : ""}${q.customerGstin ? `<br>Customer GSTIN: ${esc(q.customerGstin)}` : ""}
    </p>
    <table style="width:100%;border-collapse:collapse;font-size:14px">
      <thead><tr style="background:#eef2f6;text-align:left">
        <th style="padding:8px">#</th><th style="padding:8px">Item</th>${withHsn ? '<th style="padding:8px">HSN</th>' : ""}<th style="padding:8px;text-align:right">Qty</th>
        <th style="padding:8px;text-align:right">Rate</th><th style="padding:8px;text-align:right">Discount</th><th style="padding:8px;text-align:right">Amount</th>
      </tr></thead>
      <tbody>${q.items.map(row).join("")}
      ${sumRow("Subtotal", formatInr(t.subtotal))}
      ${sumRow(`GST ${gstPct}%`, formatInr(t.gst))}
      ${sumRow("Total", formatInr(t.total), true)}
      </tbody>
    </table>
    ${q.notes ? `<p style="margin:16px 0 0;font-size:13px;white-space:pre-wrap"><b>Terms:</b> ${esc(q.notes)}</p>` : ""}
    ${bank.length ? `<p style="margin:16px 0 0;font-size:13px;line-height:1.6"><b>Bank details</b><br>${bank.map(([k, v]) => `${k}: ${esc(v)}`).join("<br>")}</p>` : ""}
    ${link ? `<p style="margin:22px 0 0"><a href="${esc(link)}" style="display:inline-block;padding:11px 20px;border-radius:6px;background:#0c477a;color:#fff;text-decoration:none;font-size:14px;font-weight:700">View and accept online</a></p>` : ""}
    <p style="margin:24px 0 0;font-size:13px;color:#6b7684">OPRL Biosciences${contact ? ` · ${esc(contact)}` : ""}<br>${company.address.map(esc).join("<br>")}${gstinLine ? `<br>${esc(gstinLine)}` : ""}</p>
  </div></body></html>`;

  return { subject, text: textLines.join("\n"), html };
}
