import { createHash, createHmac, timingSafeEqual } from "node:crypto";
import { desc, eq } from "drizzle-orm";
import { quotes, type Enquiry } from "../../drizzle/schema";
import { requireDb } from "../db";
import { siteUrl } from "../_core/siteUrl";
import { getEnquiry } from "./store";
import { enquiryRef, itemsSummary, quoteItems, type QuoteItem, type StatusStep } from "@shared/enquiry";
import { quoteNumber } from "@shared/quote";

/**
 * Private status links for visitors: /request/<id>-<signature>. The
 * signature is an HMAC of the enquiry id, so references cannot be guessed
 * from one another. Key: LINK_SECRET, or (when unset) a key derived from
 * DATABASE_URL, which is secret on every install. Changing either key
 * retires old links.
 */
function key(): Buffer {
  const secret = process.env.LINK_SECRET || `oprl-links:${process.env.DATABASE_URL || ""}`;
  return createHash("sha256").update(secret).digest();
}

/** What a link opens. Part of the signature, so one kind of link never opens the other. */
type Purpose = "enquiry-status" | "quote";
const sign = (purpose: Purpose, id: number) => createHmac("sha256", key()).update(`${purpose}:${id}`).digest("base64url").slice(0, 22);

export const signedToken = (purpose: Purpose, id: number) => `${id}-${sign(purpose, id)}`;
export const statusToken = (id: number) => signedToken("enquiry-status", id);

/** The id from a valid token, or null. */
export function tokenId(token: string, purpose: Purpose = "enquiry-status"): number | null {
  const m = /^([1-9][0-9]{0,9})-([A-Za-z0-9_-]{22})$/.exec(token);
  if (!m) return null;
  const id = Number(m[1]);
  const want = Buffer.from(sign(purpose, id));
  const got = Buffer.from(m[2]);
  return want.length === got.length && timingSafeEqual(want, got) ? id : null;
}

/** Absolute links for emails, or "" when the site has no address (see siteUrl). */
const siteLink = (path: string) => {
  const site = siteUrl();
  return site ? `${site}${path}` : "";
};
export const statusUrl = (id: number) => siteLink(`/request/${statusToken(id)}`);
export const quoteUrl = (id: number) => siteLink(`/quote/${signedToken("quote", id)}`);

export type PublicStatus = {
  reference: string;
  kind: "quote" | "contact";
  firstName: string;
  received: string;
  subject: string;
  items: QuoteItem[];
  step: StatusStep;
  quote: { number: string; sentAt: string } | null;
};

/** Where an enquiry stands, from its status and any quotes made from it. */
export function stepFor(status: Enquiry["status"], quoteStates: { status: string }[]): StatusStep {
  if (quoteStates.some(q => q.status === "accepted")) return "Order confirmed";
  if (quoteStates.some(q => q.status === "sent" || q.status === "lost")) return "Quotation sent";
  if (status === "closed") return "Closed";
  if (status === "contacted" || quoteStates.length > 0) return "In progress";
  return "Received"; // new, and spam (never told to the sender)
}

/** What the visitor may see about their own request: no prices, notes or staff details. */
export async function publicStatus(id: number): Promise<PublicStatus | null> {
  const e = await getEnquiry(id);
  if (!e || e.source !== "website" || e.kind === "job") return null;
  const db = await requireDb();
  const qs = await db
    .select({ id: quotes.id, status: quotes.status, sentAt: quotes.sentAt, createdAt: quotes.createdAt })
    .from(quotes)
    .where(eq(quotes.enquiryId, id))
    .orderBy(desc(quotes.createdAt));
  const sent = qs.find(q => q.sentAt && q.status !== "draft");
  const items = quoteItems(e.message);
  return {
    reference: enquiryRef(e.id, e.createdAt),
    kind: e.kind,
    firstName: e.name.trim().split(/\s+/)[0] || "",
    received: e.createdAt.toISOString(),
    subject: itemsSummary(items, e.product),
    items,
    step: stepFor(e.status, qs),
    quote: sent ? { number: quoteNumber(sent.id, sent.createdAt), sentAt: sent.sentAt!.toISOString() } : null,
  };
}
