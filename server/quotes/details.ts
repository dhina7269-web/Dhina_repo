import { eq } from "drizzle-orm";
import { siteSettings } from "../../drizzle/schema";
import { requireDb } from "../db";
import { diffFields, logActivity } from "../activity/store";
import { EMPTY_QUOTE_DETAILS, type QuoteDetails } from "@shared/quote";

/**
 * Kept apart from getSettings() on purpose: those settings are written into
 * the public website files, and a bank account must not be.
 */
export async function getQuoteDetails(): Promise<QuoteDetails> {
  const db = await requireDb();
  const [row] = await db.select({ details: siteSettings.quoteDetails }).from(siteSettings).where(eq(siteSettings.id, 1));
  return { ...EMPTY_QUOTE_DETAILS, ...row?.details };
}

export async function saveQuoteDetails(details: QuoteDetails, userId: number): Promise<QuoteDetails> {
  const before = await getQuoteDetails();
  const db = await requireDb();
  await db
    .insert(siteSettings)
    .values({ id: 1, quoteDetails: details })
    .onConflictDoUpdate({ target: siteSettings.id, set: { quoteDetails: details, updatedAt: new Date() } });
  // Which details changed, without copying the account number into the log.
  const fields = Object.keys(diffFields(before, details, Object.keys(EMPTY_QUOTE_DETAILS) as (keyof QuoteDetails)[]));
  await logActivity({ action: "updated", entityType: "content", entityId: 0, userId, changes: { content: "quote details", fields: fields.join(", ") } });
  return details;
}
