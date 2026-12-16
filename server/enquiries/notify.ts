import nodemailer, { type Transporter } from "nodemailer";
import { emailLog, type Enquiry } from "../../drizzle/schema";
import { requireDb } from "../db";
import { filePath } from "./files";
import { alertRecipient } from "../content/store";

/**
 * Email alerts for new enquiries. Configure in .env:
 *   SMTP_HOST, SMTP_PORT (465 or 587), SMTP_USER, SMTP_PASS,
 *   ALERT_TO (comma-separated), ALERT_FROM (defaults to SMTP_USER),
 *   SITE_URL (for the link to the admin panel).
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
  const about = e.kind === "quote" ? e.product : e.kind === "job" ? e.position : null;
  return oneLine(`New ${KIND_LABEL[e.kind].toLowerCase()}: ${e.name}${about ? ` – ${about}` : ""}`, 160);
}

export function alertText(e: Enquiry): string {
  const site = (process.env.SITE_URL || "").replace(/\/$/, "");
  const lines = [
    `${KIND_LABEL[e.kind]} from the website`,
    "",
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
    });
  } catch (err) {
    console.error("[Mail] Could not record send:", (err as Error).message);
  }
}

export function mailConfigured(): boolean {
  return Boolean(process.env.SMTP_HOST);
}

export type MailKind = "enquiry_alert" | "password_reset" | "enquiry_reply" | "quote" | "followup_digest" | "followup_digest_test";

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
    });
    if (process.env.SMTP_HOST === "log") console.log("[Mail] (log mode)", JSON.stringify(JSON.parse(info.message as string), null, 1));
    await recordEmail({ kind, to: opts.to, subject: opts.subject, ok: true, enquiryId: opts.enquiryId, userId: opts.userId, body: opts.keepBody ? opts.text : undefined });
    return true;
  } catch (error) {
    const message = (error as Error).message;
    console.error("[Mail] Send failed:", message);
    await recordEmail({ kind, to: opts.to, subject: opts.subject, ok: false, error: message, enquiryId: opts.enquiryId, userId: opts.userId, body: opts.keepBody ? opts.text : undefined });
    return false;
  }
}

/** Send the alert. Never throws: a mail problem must not lose the enquiry. */
export async function sendEnquiryAlert(e: Enquiry): Promise<void> {
  const t = getTransporter();
  const to = await alertRecipient();
  if (!t || !to) return;
  try {
    const attachment = e.fileKey && filePath(e.fileKey);
    const info = await t.sendMail({
      from: process.env.ALERT_FROM || process.env.SMTP_USER,
      to,
      // Replies go straight to the visitor.
      replyTo: e.email ? { name: oneLine(e.name, 100), address: e.email } : undefined,
      subject: alertSubject(e),
      text: alertText(e),
      attachments: attachment ? [{ filename: e.fileName || "cv", path: attachment }] : undefined,
    });
    if (process.env.SMTP_HOST === "log") console.log("[Mail] (log mode)", JSON.stringify(JSON.parse(info.message as string), null, 1));
    await recordEmail({ kind: "enquiry_alert", to, subject: alertSubject(e), ok: true, enquiryId: e.id });
  } catch (error) {
    const message = (error as Error).message;
    console.error(`[Mail] Alert for enquiry ${e.id} failed:`, message);
    await recordEmail({ kind: "enquiry_alert", to, subject: alertSubject(e), ok: false, error: message, enquiryId: e.id });
  }
}
