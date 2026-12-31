import { and, eq } from "drizzle-orm";
import { emailLog, type Enquiry } from "../../drizzle/schema";
import { requireDb } from "../db";
import { getCustomerOptions, getSettings } from "../content/store";
import { enquiryRef, STATUS_STEPS, type StatusStep } from "@shared/enquiry";
import { greetingName } from "@shared/quote";
import { escHtml, mailConfigured, sendMail } from "./notify";
import { publicStatus, statusUrl } from "./status";
import { getEnquiry } from "./store";
import { answersTo } from "../inbox/config";

/**
 * The email a customer gets when their request moves on. The wording is
 * short: products and progress are on the page behind the link.
 */
const WORDS: Partial<Record<StatusStep, { subject: string; text: string }>> = {
  "In progress": {
    subject: "is in progress",
    text: "Our team is now working on your request. We may call or email you about the details.",
  },
  "Quotation sent": {
    subject: "– quotation sent",
    text: "Your quotation has been sent to you. If you have not received it, please reply to this email or call us.",
  },
  "Order confirmed": {
    subject: "– order confirmed",
    text: "Thank you for your order. It is confirmed, and our team will be in touch about delivery.",
  },
  Closed: {
    subject: "is closed",
    text: "This request is now closed. If you still need help, please reply to this email or call us.",
  },
  Cancelled: {
    subject: "is cancelled",
    text: "You cancelled this request, and we have stopped working on it. If this was a mistake or you change your mind, please reply to this email or call us.",
  },
};

/** True when a customer should hear about a move from one step to another: forwards only. */
export function worthMailing(before: StatusStep, after: StatusStep): boolean {
  if (before === after || !WORDS[after]) return false;
  const ended = (s: StatusStep) => s === "Closed" || s === "Cancelled";
  if (ended(before) || ended(after)) return true;
  return STATUS_STEPS.indexOf(after) > STATUS_STEPS.indexOf(before);
}

export function statusEmail(e: Pick<Enquiry, "id" | "name" | "createdAt">, step: StatusStep, company: { phone: string; email: string }) {
  const words = WORDS[step];
  if (!words) return null;
  const ref = enquiryRef(e.id, e.createdAt);
  const first = greetingName(e.name.replace(/\s+/g, " ").trim().slice(0, 80)) || "there";
  const track = statusUrl(e.id);
  const contact = [company.phone && `Phone: ${company.phone}`, company.email && `Email: ${company.email}`].filter(Boolean);
  const text = [
    `Dear ${first},`,
    "",
    words.text,
    "",
    `Your reference: ${ref}`,
    `Status: ${step}`,
    ...(track ? [`Check its progress: ${track}`] : []),
    ...(contact.length ? ["", ...contact] : []),
    "",
    "--",
    "OPRL Biosciences",
  ].join("\n");
  const html = `<!doctype html><html><body style="margin:0;padding:24px;background:#f4f6f8;font-family:Arial,Helvetica,sans-serif;color:#1d2733">
  <div style="max-width:600px;margin:0 auto;background:#fff;border-radius:10px;padding:24px">
    <p style="margin:0 0 14px">Dear ${escHtml(first)},</p>
    <p style="margin:0 0 18px;line-height:1.5">${escHtml(words.text)}</p>
    <div style="margin:0 0 18px;padding:14px 16px;border-radius:8px;background:#eef4fa">
      <div style="font-size:13px;color:#6b7684">Your request ${ref}</div>
      <div style="font-size:20px;font-weight:700;color:#0c477a">${step}</div>
      ${track ? `<a href="${escHtml(track)}" style="display:inline-block;margin-top:10px;padding:8px 14px;border-radius:6px;background:#0c477a;color:#fff;text-decoration:none;font-size:13px;font-weight:700">Check progress</a>` : ""}
    </div>
    <p style="margin:0;font-size:13px;color:#1d2733"><b>OPRL Biosciences</b>${contact.map(c => `<br>${escHtml(String(c))}`).join("")}</p>
  </div>
</body></html>`;
  return { subject: `Your request ${ref} ${words.subject}`, text, html };
}

/** The step the customer sees now; null for job applications and imported leads. */
export async function currentStep(id: number): Promise<StatusStep | null> {
  return (await publicStatus(id).catch(() => null))?.step ?? null;
}

/** Email the customer the step their request is at now, once per step. Never throws. */
export async function sendStatusEmail(id: number): Promise<void> {
  try {
    const e = await getEnquiry(id);
    const step = await currentStep(id);
    if (!e?.email || !step || e.status === "spam" || !mailConfigured()) return;
    const { statusMails } = await getCustomerOptions();
    if (!statusMails.some(s => s === step)) return;
    const settings = await getSettings();
    const mail = statusEmail(e, step, { phone: settings.phone, email: settings.email });
    if (!mail) return;
    const db = await requireDb();
    const [told] = await db
      .select({ id: emailLog.id })
      .from(emailLog)
      .where(and(eq(emailLog.enquiryId, id), eq(emailLog.kind, "enquiry_status"), eq(emailLog.subject, mail.subject), eq(emailLog.ok, true)))
      .limit(1);
    if (told) return;
    await sendMail({ to: e.email, ...mail, replyTo: answersTo(settings.email), kind: "enquiry_status", enquiryId: id });
  } catch (error) {
    console.error(`[Mail] Status email for enquiry ${id} failed:`, (error as Error).message);
  }
}

/** Call after a status change with the steps from before it. One mail at a time. Never throws. */
export async function mailStatusChanges(before: Map<number, StatusStep | null>): Promise<void> {
  for (const [id, was] of before) {
    const now = await currentStep(id);
    if (was && now && worthMailing(was, now)) await sendStatusEmail(id);
  }
}
