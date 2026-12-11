import nodemailer, { type Transporter } from "nodemailer";
import type { Enquiry } from "../../drizzle/schema";
import { filePath } from "./files";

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

const KIND_LABEL: Record<Enquiry["kind"], string> = { quote: "Quote request", contact: "Contact message", job: "Job application" };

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

/** Send the alert. Never throws: a mail problem must not lose the enquiry. */
export async function sendEnquiryAlert(e: Enquiry): Promise<void> {
  const t = getTransporter();
  const to = process.env.ALERT_TO;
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
  } catch (error) {
    console.error(`[Mail] Alert for enquiry ${e.id} failed:`, (error as Error).message);
  }
}
