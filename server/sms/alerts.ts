import type { Enquiry } from "../../drizzle/schema";
import { KIND_LABEL } from "../enquiries/notify";
import { alertSmsNumbers, sendSms, smsConfigured } from "./twilio";

const clip = (s: string, n: number) => (s.length > n ? `${s.slice(0, n - 1)}…` : s);

/** A short text: who, about what, their phone and the admin link. */
export function enquirySmsText(e: Enquiry, env = process.env): string {
  const site = (env.SITE_URL || "").replace(/\/$/, "");
  const about = e.kind === "quote" ? e.product : e.kind === "job" ? e.position : null;
  const parts = [
    `New ${KIND_LABEL[e.kind].toLowerCase()}: ${clip(e.name.replace(/\s+/g, " ").trim(), 40)}`,
    about ? clip(about.replace(/\s+/g, " ").trim(), 50) : null,
    e.phone ? `Ph ${e.phone}` : null,
    site ? `${site}/admin/enquiries/${e.id}` : null,
  ];
  return parts.filter(Boolean).join(" · ");
}

/**
 * Text each number in ALERT_SMS_TO about a new enquiry. Never throws: a
 * texting problem must not lose the enquiry, which is already saved.
 */
export async function sendEnquirySmsAlert(e: Enquiry): Promise<void> {
  const to = alertSmsNumbers();
  if (!to.length || !smsConfigured()) return;
  const body = enquirySmsText(e);
  await Promise.all(to.map(n => sendSms(n, body)));
}
