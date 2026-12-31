import { and, eq, isNull, ne } from "drizzle-orm";
import { enquiries, quotes, type Enquiry } from "../../drizzle/schema";
import { requireDb } from "../db";
import { siteUrl } from "../_core/siteUrl";
import { logActivity } from "../activity/store";
import { alertRecipient, getCustomerOptions } from "../content/store";
import { enquiryRef } from "@shared/enquiry";
import { quoteNumber } from "@shared/quote";
import { sendMail } from "./notify";
import { sendStatusEmail } from "./statusMail";
import { publicStatus } from "./status";
import { getEnquiry } from "./store";

type Db = Pick<Awaited<ReturnType<typeof requireDb>>, "transaction">;
class Accepted extends Error {}

/**
 * Call a request off, and the quotes that were waiting for an answer with it.
 * Returns those quotes, or null when it cannot be cancelled any more. The
 * quotes go first: an acceptance at the same moment waits for that row, so
 * either the order or the cancellation counts, never both.
 */
export async function cancelInDb(db: Db, id: number, reason: string) {
  try {
    return await db.transaction(async tx => {
      const dropped = await tx
        .update(quotes)
        .set({ status: "lost" })
        .where(and(eq(quotes.enquiryId, id), eq(quotes.status, "sent")))
        .returning({ id: quotes.id, createdAt: quotes.createdAt });
      const [won] = await tx.select({ id: quotes.id }).from(quotes).where(and(eq(quotes.enquiryId, id), eq(quotes.status, "accepted"))).limit(1);
      if (won) throw new Accepted();
      const [row] = await tx
        .update(enquiries)
        .set({
          // Also out of Spam: a real customer marked so by mistake must not go unnoticed. Unread again for the same reason.
          status: "closed",
          cancelledAt: new Date(),
          cancelReason: reason,
          seenAt: null,
        })
        .where(and(eq(enquiries.id, id), eq(enquiries.kind, "quote"), eq(enquiries.source, "website"), ne(enquiries.status, "closed"), isNull(enquiries.cancelledAt)))
        .returning({ id: enquiries.id });
      if (!row) throw new Accepted();
      return dropped;
    });
  } catch (error) {
    if (error instanceof Accepted) return null;
    throw error;
  }
}

/** The customer cancels their request. False when it is too late or switched off. */
export async function cancelRequest(id: number, reason: string): Promise<boolean> {
  const before = await getEnquiry(id);
  if (!before || !(await getCustomerOptions()).cancel || !(await publicStatus(id))?.canCancel) return false;
  const dropped = await cancelInDb(await requireDb(), id, reason);
  if (!dropped) return false;
  void afterCancel(before, reason, dropped);
  return true;
}

export function cancelAlert(e: Pick<Enquiry, "id" | "name" | "phone" | "email" | "product" | "createdAt">, reason: string, quoteNumbers: string[]) {
  const ref = enquiryRef(e.id, e.createdAt);
  const site = siteUrl();
  return {
    subject: `Request ${ref} cancelled by ${e.name}`.replace(/[\r\n]+/g, " ").slice(0, 200),
    text: [
      `${e.name} cancelled request ${ref} on the website.`,
      "",
      `Reason:   ${reason}`,
      `Product:  ${e.product || "-"}`,
      `Phone:    ${e.phone || "-"}`,
      `Email:    ${e.email || "-"}`,
      ...(quoteNumbers.length ? ["", `Marked as Lost: ${quoteNumbers.join(", ")}`] : []),
      ...(site ? ["", `Open in the admin panel: ${site}/admin/enquiries/${e.id}`] : []),
    ].join("\n"),
  };
}

/** Record it and tell both sides. Never throws: the cancellation is already saved. */
async function afterCancel(e: Enquiry, reason: string, dropped: { id: number; createdAt: Date }[]) {
  try {
    // User 0: done by the customer, not by a login.
    await logActivity({ action: "status_changed", entityType: "enquiry", entityId: e.id, userId: 0, changes: { from: e.status, to: "closed", cancelledByCustomer: reason } });
    for (const q of dropped)
      await logActivity({ action: "status_changed", entityType: "quote", entityId: q.id, userId: 0, changes: { status: { from: "sent", to: "lost" }, cancelledByCustomer: reason } });
    await sendStatusEmail(e.id);
    const to = await alertRecipient();
    if (!to) return;
    await sendMail({ to, ...cancelAlert(e, reason, dropped.map(q => quoteNumber(q.id, q.createdAt))), replyTo: e.email || undefined, kind: "enquiry_cancelled", enquiryId: e.id });
  } catch (error) {
    console.error(`[Enquiries] After cancelling request ${e.id}:`, (error as Error).message);
  }
}
