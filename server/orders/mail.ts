import { getSettings } from "../content/store";
import { escHtml, sendMail } from "../enquiries/notify";
import { quoteUrl } from "../enquiries/status";
import { answersTo } from "../inbox/config";
import { greetingName, type QuoteLine } from "@shared/quote";
import { ORDER_LABEL, type OrderStatus, type PublicOrder } from "@shared/order";

const WORDS: Record<OrderStatus, { subject: string; text: string }> = {
  confirmed: { subject: "is confirmed", text: "Thank you for your order. It is confirmed, and we are getting it ready." },
  packed: { subject: "is packed", text: "Your order is packed and will be sent soon." },
  dispatched: { subject: "is on its way", text: "Your order has been sent to you." },
  delivered: { subject: "is delivered", text: "Your order has been delivered. If anything is missing or damaged, please reply to this email or call us." },
  cancelled: { subject: "is cancelled", text: "Your order has been cancelled. If you have questions, please reply to this email or call us." },
};

/** A date without a time, as 5 Jan 2027. */
export const fmtDay = (day: string) => new Date(`${day}T00:00:00Z`).toLocaleDateString("en-IN", { timeZone: "UTC", day: "numeric", month: "short", year: "numeric" });

export function orderEmail(o: PublicOrder, customer: { name: string; items: QuoteLine[] }, company: { phone: string; email: string }, link: string) {
  const words = WORDS[o.status];
  const first = greetingName(customer.name.replace(/\s+/g, " ").trim().slice(0, 80)) || "Sir/Madam";
  const ended = o.status === "delivered" || o.status === "cancelled";
  const facts = (
    [
      ["Expected delivery", !ended && o.expectedOn ? fmtDay(o.expectedOn) : ""],
      ["Courier", o.status === "dispatched" ? o.courier : ""],
      ["Tracking number", o.status === "dispatched" ? o.trackingNo : ""],
    ] as const
  ).filter(([, v]) => v);
  const track = o.status === "dispatched" ? o.trackingUrl : "";
  const items = customer.items.map(l => `${l.name}: ${l.qty} ${l.unit}`.trim());
  const contact = [company.phone && `Phone: ${company.phone}`, company.email && `Email: ${company.email}`].filter(Boolean);
  const text = [
    `Dear ${first},`, "", words.text, "",
    `Order: ${o.number}`, `Status: ${ORDER_LABEL[o.status]}`,
    ...facts.map(([k, v]) => `${k}: ${v}`),
    ...(track ? [`Track the parcel: ${track}`] : []),
    "", ...items.map(i => `- ${i}`),
    ...(link ? ["", `See your order: ${link}`] : []),
    ...(contact.length ? ["", ...contact] : []),
    "", "--", "OPRL Biosciences",
  ].join("\n");
  const button = (href: string, label: string, main: boolean) =>
    `<a href="${escHtml(href)}" style="display:inline-block;margin:12px 8px 0 0;padding:8px 14px;border-radius:6px;border:1px solid #0c477a;background:${main ? "#0c477a" : "#fff"};color:${main ? "#fff" : "#0c477a"};text-decoration:none;font-size:13px;font-weight:700">${label}</a>`;
  const html = `<!doctype html><html><body style="margin:0;padding:24px;background:#f4f6f8;font-family:Arial,Helvetica,sans-serif;color:#1d2733">
  <div style="max-width:600px;margin:0 auto;background:#fff;border-radius:10px;padding:24px">
    <p style="margin:0 0 14px">Dear ${escHtml(first)},</p>
    <p style="margin:0 0 18px;line-height:1.5">${escHtml(words.text)}</p>
    <div style="margin:0 0 18px;padding:14px 16px;border-radius:8px;background:#eef4fa">
      <div style="font-size:13px;color:#6b7684">Your order ${o.number}</div>
      <div style="font-size:20px;font-weight:700;color:#0c477a">${ORDER_LABEL[o.status]}</div>
      ${facts.map(([k, v]) => `<div style="margin-top:6px;font-size:14px">${k}: <b>${escHtml(v)}</b></div>`).join("")}
      ${track ? button(track, "Track the parcel", true) : ""}${link ? button(link, "See your order", !track) : ""}
    </div>
    <ul style="margin:0 0 18px;padding-left:20px;font-size:14px;line-height:1.6">${items.map(i => `<li>${escHtml(i)}</li>`).join("")}</ul>
    <p style="margin:0;font-size:13px;color:#1d2733"><b>OPRL Biosciences</b>${contact.map(c => `<br>${escHtml(String(c))}`).join("")}</p>
  </div>
</body></html>`;
  return { subject: `Your order ${o.number} ${words.subject}`, text, html };
}

/** Tell the customer where the order is now. False when it could not be sent. */
export async function sendOrderEmail(
  o: PublicOrder,
  q: { id: number; enquiryId: number | null; customerName: string; customerEmail: string | null; items: QuoteLine[] },
  userId: number
): Promise<boolean> {
  if (!q.customerEmail) return false;
  const s = await getSettings();
  const mail = orderEmail(o, { name: q.customerName, items: q.items }, { phone: s.phone, email: s.email }, quoteUrl(q.id));
  return sendMail({ to: q.customerEmail, ...mail, replyTo: answersTo(s.email), kind: "order_update", enquiryId: q.enquiryId ?? undefined, userId, keepBody: true });
}
