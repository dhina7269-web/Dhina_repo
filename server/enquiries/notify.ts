import nodemailer, { type Transporter } from "nodemailer";
import { emailLog, type Enquiry } from "../../drizzle/schema";
import { requireDb } from "../db";
import { siteUrl } from "../_core/siteUrl";
import { filePath } from "./files";
import { alertRecipient, getSettings } from "../content/store";
import { enquiryRef, itemsSummary, quoteItems } from "@shared/enquiry";
import { CODE_MINUTES } from "./emailCode";
import { statusUrl } from "./status";
import { answersTo } from "../inbox/config";
import { greetingName } from "@shared/quote";

/**
 * Email alerts for new enquiries. Configure in .env:
 *   SMTP_HOST, SMTP_PORT (465 or 587), SMTP_USER, SMTP_PASS,
 *   ALERT_TO (comma-separated), ALERT_FROM (defaults to SMTP_USER),
 *   SITE_URL (for the links; during development this computer is used).
 * With SMTP_HOST unset no email is sent; enquiries are still saved.
 * SMTP_HOST=log prints the email to the server log instead (for testing).
 */
let transporter: Transporter | null = null;

function getTransporter(): Transporter | null {
  const host = process.env.SMTP_HOST;
  if (!host) return null;
  if (transporter) return transporter;
  if (host === "log") {
    transporter = nodemailer.createTransport({ jsonTransport: true });
  } else {
    const port = Number(process.env.SMTP_PORT || 587);
    transporter = nodemailer.createTransport({
      host,
      port,
      secure: port === 465,
      auth: process.env.SMTP_USER ? { user: process.env.SMTP_USER, pass: process.env.SMTP_PASS || "" } : undefined,
    });
  }
  return transporter;
}

export const KIND_LABEL: Record<Enquiry["kind"], string> = { quote: "Quote request", contact: "Contact message", job: "Job application" };

/** One line of header text: no line breaks, limited length. */
const oneLine = (s: string | null | undefined, max = 120) => (s || "").replace(/[\r\n\t]+/g, " ").trim().slice(0, max);

export function alertSubject(e: Enquiry): string {
  const about = e.kind === "quote" ? itemsSummary(quoteItems(e.message), e.product) : e.kind === "job" ? e.position : null;
  const ref = e.id && e.createdAt ? ` ${enquiryRef(e.id, e.createdAt)}` : "";
  return oneLine(`New ${KIND_LABEL[e.kind].toLowerCase()}${ref}: ${e.name}${about ? ` – ${about}` : ""}`, 160);
}

export function alertText(e: Enquiry): string {
  const site = siteUrl();
  const lines = [
    `${KIND_LABEL[e.kind]} from the website`,
    "",
    `Ref:     ${enquiryRef(e.id, e.createdAt)}`,
    `Name:    ${e.name}`,
    `Phone:   ${e.phone || "-"}`,
    `Email:   ${e.email || "-"}`,
  ];
  if (e.product) lines.push(`Product: ${e.product}`);
  if (e.position) lines.push(`Position: ${e.position}`);
  if (e.fileName) lines.push(`CV:      ${e.fileName} (attached)`);
  lines.push("", "Message:", e.message || "-", "");
  if (site) lines.push(`Open in the admin panel: ${site}/admin/enquiries/${e.id}`);
  lines.push(`Received: ${e.createdAt.toISOString()}`);
  return lines.join("\n");
}

/** Record the outcome of a send for the dashboard's email-health check. */
async function recordEmail(entry: {
  kind: string;
  to: string;
  subject: string;
  ok: boolean;
  error?: string;
  enquiryId?: number;
  userId?: number;
  body?: string;
  messageId?: string;
}) {
  try {
    const db = await requireDb();
    await db.insert(emailLog).values({
      kind: entry.kind,
      enquiryId: entry.enquiryId ?? null,
      toAddress: entry.to.slice(0, 320),
      subject: entry.subject.slice(0, 300),
      body: entry.body ?? null,
      userId: entry.userId ?? null,
      ok: entry.ok,
      error: entry.error?.slice(0, 2000) ?? null,
      messageId: entry.messageId?.slice(0, 500) ?? null,
    });
  } catch (err) {
    console.error("[Mail] Could not record send:", (err as Error).message);
  }
}

export function mailConfigured(): boolean {
  return Boolean(process.env.SMTP_HOST);
}

export type MailKind = "enquiry_alert" | "enquiry_confirmation" | "enquiry_status" | "enquiry_cancelled" | "email_code" | "password_reset" | "enquiry_reply" | "quote" | "quote_reminder" | "quote_accepted" | "order_update" | "followup_digest" | "backup_failed" | "followup_digest_test";

/**
 * Send a plain-text email through the configured SMTP (or log mode).
 * Returns false when mail is not configured or sending fails — callers
 * decide whether that matters. Never throws. Every attempt is recorded in
 * email_log so the dashboard can warn when delivery breaks.
 */
export async function sendMail(opts: {
  to: string;
  subject: string;
  text: string;
  /** Optional formatted version; text stays as the fallback. */
  html?: string;
  replyTo?: string;
  /** Message-ID of the email this answers, so it joins that conversation. */
  inReplyTo?: string;
  kind?: MailKind;
  enquiryId?: number;
  userId?: number;
  /** Store the body (replies only) so the thread is visible on the enquiry. */
  keepBody?: boolean;
}): Promise<boolean> {
  const t = getTransporter();
  if (!t) return false;
  const kind = opts.kind ?? "enquiry_reply";
  try {
    const info = await t.sendMail({
      from: process.env.ALERT_FROM || process.env.SMTP_USER,
      to: opts.to,
      subject: opts.subject,
      text: opts.text,
      html: opts.html,
      replyTo: opts.replyTo,
      inReplyTo: opts.inReplyTo,
      references: opts.inReplyTo,
    });
    if (process.env.SMTP_HOST === "log") console.log("[Mail] (log mode)", JSON.stringify(JSON.parse(info.message as string), null, 1));
    await recordEmail({ kind, to: opts.to, subject: opts.subject, ok: true, enquiryId: opts.enquiryId, userId: opts.userId, body: opts.keepBody ? opts.text : undefined, messageId: info.messageId });
    return true;
  } catch (error) {
    const message = (error as Error).message;
    console.error("[Mail] Send failed:", message);
    await recordEmail({ kind, to: opts.to, subject: opts.subject, ok: false, error: message, enquiryId: opts.enquiryId, userId: opts.userId, body: opts.keepBody ? opts.text : undefined });
    return false;
  }
}

/** Send the alert. Never throws: a mail problem must not lose the enquiry. */
export async function sendEnquiryAlert(e: Enquiry, corrected = false): Promise<void> {
  const t = getTransporter();
  const to = await alertRecipient();
  if (!t || !to) return;
  const subject = corrected ? oneLine(`Corrected email address – ${alertSubject(e)}`, 200) : alertSubject(e);
  try {
    const attachment = e.fileKey && filePath(e.fileKey);
    const info = await t.sendMail({
      from: process.env.ALERT_FROM || process.env.SMTP_USER,
      to,
      // Replies go straight to the visitor.
      replyTo: e.email ? { name: oneLine(e.name, 100), address: e.email } : undefined,
      subject,
      text: alertText(e),
      attachments: attachment ? [{ filename: e.fileName || "cv", path: attachment }] : undefined,
    });
    if (process.env.SMTP_HOST === "log") console.log("[Mail] (log mode)", JSON.stringify(JSON.parse(info.message as string), null, 1));
    await recordEmail({ kind: "enquiry_alert", to, subject, ok: true, enquiryId: e.id });
  } catch (error) {
    const message = (error as Error).message;
    console.error(`[Mail] Alert for enquiry ${e.id} failed:`, message);
    await recordEmail({ kind: "enquiry_alert", to, subject, ok: false, error: message, enquiryId: e.id });
  }
}

export const escHtml = (s: string) =>
  s.replace(/[&<>"']/g, c => ({ "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;", "'": "&#39;" })[c]!);

const codeHtml = (code: string) =>
  `<div style="margin:0 0 18px;padding:14px 16px;border-radius:8px;border:1px solid #c4d7ea">
      <div style="font-size:13px;color:#6b7684">Your code</div>
      <div style="font-size:26px;font-weight:700;letter-spacing:.2em;color:#0c477a">${code}</div>
      <div style="font-size:13px;color:#6b7684">Enter it on our website within ${CODE_MINUTES} minutes to confirm your email address.</div>
    </div>`;

/** Only a code: a new one after a request, or for the "Track your request" page. The subject never holds the code. */
export function codeEmail(code: string) {
  return {
    subject: "Your OPRL Biosciences code",
    text: [`Your code: ${code}`, "", `Enter it on our website within ${CODE_MINUTES} minutes to confirm your email address.`, "If you did not ask for it, you can ignore this email.", "", "--", "OPRL Biosciences"].join("\n"),
    html: `<!doctype html><html><body style="margin:0;padding:24px;background:#f4f6f8;font-family:Arial,Helvetica,sans-serif;color:#1d2733">
  <div style="max-width:600px;margin:0 auto;background:#fff;border-radius:10px;padding:24px">
    ${codeHtml(code)}
    <p style="margin:0 0 14px;font-size:13px;color:#6b7684">If you did not ask for it, you can ignore this email.</p>
    <p style="margin:0;font-size:13px"><b>OPRL Biosciences</b></p>
  </div>
</body></html>`,
  };
}

export const sendCodeEmail = (to: string, code: string, enquiryId?: number) => sendMail({ to, ...codeEmail(code), kind: "email_code", enquiryId });

/** The email a visitor gets after sending a quote request or a message, with a code when their address is not proven yet. */
export function confirmationEmail(e: Enquiry, company: { phone: string; email: string }, code?: string) {
  const ref = enquiryRef(e.id, e.createdAt);
  const site = siteUrl();
  const quote = e.kind === "quote";
  const items = quoteItems(e.message);
  const summary = itemsSummary(items, e.product);
  const notes = items.length ? (e.message || "").replace(/\r\n/g, "\n").split("\n\n").slice(1).join("\n\n").trim() : (e.message || "").trim();
  const subject = quote
    ? oneLine(`We received your quote request ${ref}${summary ? ` – ${summary}` : ""}`, 200)
    : `We received your message ${ref}`;
  const first = greetingName(oneLine(e.name, 80)) || "there";
  const productLink = site && items.length <= 1 && e.pageUrl?.startsWith("/products/") ? `${site}${e.pageUrl}` : "";
  const track = statusUrl(e.id);
  const contact = [company.phone && `Phone: ${company.phone}`, company.email && `Email: ${company.email}`].filter(Boolean);
  const intro = quote
    ? "Thank you for your quote request. Our Chennai team will check availability and send you a formal quotation, usually within one working day."
    : "Thank you for getting in touch. Our Chennai team will reply soon.";

  const text = [
    `Dear ${first},`,
    "",
    intro,
    "",
    code ? `Your code: ${code} (enter it on our website within ${CODE_MINUTES} minutes to confirm your email address)` : "",
    "",
    `Your reference: ${ref}`,
    track ? `Check its progress: ${track}` : "",
    "",
    ...(items.length
      ? ["Products:", ...items.map((it, i) => `${i + 1}. ${it.name} – ${it.quantity}${it.sku ? ` (Cat. no. ${it.sku})` : ""}`)]
      : e.product
        ? [`Product: ${e.product}`]
        : []),
    productLink ? `Product page: ${productLink}` : "",
    "",
    notes ? (items.length || e.product ? "Your notes:" : "Your message:") : "",
    notes,
    "",
    "Please quote the reference if you call or write to us.",
    ...(contact.length ? ["", ...contact] : []),
    "",
    "--",
    "OPRL Biosciences",
  ].filter((l, i, a) => l !== "" || a[i - 1] !== "").join("\n");

  const cell = "padding:8px 10px;border-bottom:1px solid #e3e7ec;vertical-align:top";
  const itemRows = items
    .map(
      (it, i) => `<tr><td style="${cell};color:#6b7684">${i + 1}</td><td style="${cell}"><b>${escHtml(it.name)}</b>${it.sku ? `<br><span style="color:#6b7684;font-size:12px">Cat. no. ${escHtml(it.sku)}</span>` : ""}</td><td style="${cell};text-align:right;white-space:nowrap">${escHtml(it.quantity)}</td></tr>`
    )
    .join("");
  const productHtml = items.length
    ? `<table style="width:100%;border-collapse:collapse;margin:0 0 18px;font-size:14px"><tr><th style="${cell};text-align:left;color:#6b7684;font-weight:600">#</th><th style="${cell};text-align:left;color:#6b7684;font-weight:600">Product</th><th style="${cell};text-align:right;color:#6b7684;font-weight:600">Quantity</th></tr>${itemRows}</table>`
    : e.product
      ? `<p style="margin:0 0 18px">Product: <b>${productLink ? `<a href="${escHtml(productLink)}" style="color:#0c477a">${escHtml(e.product)}</a>` : escHtml(e.product)}</b></p>`
      : "";

  const html = `<!doctype html><html><body style="margin:0;padding:24px;background:#f4f6f8;font-family:Arial,Helvetica,sans-serif;color:#1d2733">
  <div style="max-width:600px;margin:0 auto;background:#fff;border-radius:10px;padding:24px">
    <p style="margin:0 0 14px">Dear ${escHtml(first)},</p>
    <p style="margin:0 0 18px;line-height:1.5">${escHtml(intro)}</p>
    ${code ? codeHtml(code) : ""}
    <div style="margin:0 0 18px;padding:14px 16px;border-radius:8px;background:#eef4fa">
      <div style="font-size:12px;color:#6b7684;text-transform:uppercase;letter-spacing:.06em">Your reference</div>
      <div style="font-size:20px;font-weight:700;color:#0c477a">${ref}</div>
      ${track ? `<a href="${escHtml(track)}" style="display:inline-block;margin-top:10px;padding:8px 14px;border-radius:6px;background:#0c477a;color:#fff;text-decoration:none;font-size:13px;font-weight:700">Check progress</a>` : ""}
    </div>
    ${productHtml}
    ${notes ? `<p style="margin:0 0 6px;font-weight:700">${items.length || e.product ? "Your notes" : "Your message"}</p><p style="margin:0 0 18px;white-space:pre-wrap;line-height:1.5">${escHtml(notes)}</p>` : ""}
    <p style="margin:0 0 18px;color:#6b7684;font-size:13px">Please quote the reference if you call or write to us.</p>
    <p style="margin:0;font-size:13px;color:#1d2733"><b>OPRL Biosciences</b>${contact.map(c => `<br>${escHtml(c)}`).join("")}</p>
  </div>
</body></html>`;
  return { subject, text, html };
}

/** Confirm a quote request or message to the visitor. Never throws. */
export async function sendEnquiryConfirmation(e: Enquiry, code?: string): Promise<boolean> {
  if (e.kind === "job" || !e.email) return false;
  try {
    const settings = await getSettings();
    const mail = confirmationEmail(e, { phone: settings.phone, email: settings.email }, code);
    return await sendMail({ to: e.email, ...mail, replyTo: answersTo(settings.email), kind: "enquiry_confirmation", enquiryId: e.id });
  } catch (error) {
    console.error(`[Mail] Confirmation for enquiry ${e.id} failed:`, (error as Error).message);
    return false;
  }
}
