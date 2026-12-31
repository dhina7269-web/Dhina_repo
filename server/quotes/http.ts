import { Router, type Request, type Response } from "express";
import { and, eq, gt, isNull, or, sql } from "drizzle-orm";
import { z } from "zod";
import { quotes } from "../../drizzle/schema";
import { requireDb } from "../db";
import { sendStatusEmail } from "../enquiries/statusMail";
import { siteUrl } from "../_core/siteUrl";
import { createLimiter } from "../auth/rateLimit";
import { clientIp } from "../auth/session";
import { logActivity } from "../activity/store";
import { alertRecipient, getSettings } from "../content/store";
import { sendMail } from "../enquiries/notify";
import { tokenId } from "../enquiries/status";
import { getEnquiry, updateEnquiry } from "../enquiries/store";
import { formatInr, quoteNumber, quoteTotals, type PublicQuote } from "@shared/quote";
import { getQuoteDetails } from "./details";
import { replaced } from "./followUp";
import { createOrder, orderOfQuotes } from "../orders/store";
import { balanceOf } from "@shared/order";

/**
 * A quotation's own page, /quote/<id>-<signature>, linked in the quote email:
 * the customer reads it there and can accept it. Only sent quotes have one.
 */
export const quoteRoutes = Router();

/** 60 views and 10 acceptances per IP per 10 minutes. */
const viewLimit = createLimiter(60, 10 * 60_000);
const acceptLimit = createLimiter(10, 10 * 60_000);

async function publicQuote(id: number): Promise<PublicQuote | null> {
  const db = await requireDb();
  const [row] = await db.select({ quote: quotes, replaced }).from(quotes).where(eq(quotes.id, id));
  if (!row || row.quote.status === "draft") return null;
  const q = row.quote;
  const [settings, details, order] = await Promise.all([getSettings(), getQuoteDetails(), q.status === "accepted" ? orderOfQuotes([q.id]) : null]);
  const gstPct = Number(q.gstPct);
  const totals = quoteTotals(q.items, gstPct);
  return {
    number: quoteNumber(q.id, q.createdAt),
    date: (q.sentAt ?? q.createdAt).toISOString(),
    validUntil: q.validUntil?.toISOString() ?? null,
    customerName: q.customerName,
    customerCompany: q.customerCompany ?? "",
    customerGstin: q.customerGstin ?? "",
    items: q.items.map(({ name, qty, unit, unitPrice, discountPct, hsn }) => ({ name, qty, unit, unitPrice, discountPct, hsn })),
    gstPct,
    totals,
    notes: q.notes ?? "",
    company: { phone: settings.phone, email: settings.email, address: settings.address ?? [], details: { ...details, terms: "" } },
    state:
      q.status === "accepted" ? "accepted" : q.status === "lost" ? "closed" : row.replaced ? "replaced" : q.validUntil && q.validUntil < new Date() ? "expired" : "open",
    acceptedAt: q.acceptedAt?.toISOString() ?? null,
    order: order && { ...order.order, paid: order.paid, balance: order.order.status === "cancelled" ? 0 : balanceOf(totals.total, order.paid) },
  };
}

const privately = (res: Response) => {
  res.setHeader("Cache-Control", "no-store");
  res.setHeader("X-Robots-Tag", "noindex");
};

quoteRoutes.get("/api/quote/:token", async (req: Request, res: Response) => {
  privately(res);
  const ip = clientIp(req);
  if (viewLimit.blockedFor(ip) > 0) {
    res.status(429).json({ ok: false });
    return;
  }
  viewLimit.fail(ip);
  try {
    const id = tokenId(String(req.params.token), "quote");
    const quote = id ? await publicQuote(id) : null;
    if (quote) res.json({ ok: true, quote });
    else res.status(404).json({ ok: false });
  } catch (error) {
    console.error("[Quotes] Could not load a quote page:", (error as Error).message);
    res.status(500).json({ ok: false });
  }
});

const acceptance = z.object({
  name: z.string().trim().min(1).max(160),
  po: z.string().trim().max(80).default(""),
  note: z.string().trim().max(1000).default(""),
  address: z.string().trim().max(1000).default(""),
});

/** A separate POST, never the link itself: mail scanners open every link they see. */
quoteRoutes.post("/api/quote/:token/accept", async (req: Request, res: Response) => {
  privately(res);
  const ip = clientIp(req);
  if (acceptLimit.blockedFor(ip) > 0) {
    res.status(429).json({ ok: false, message: "Too many tries. Please wait a few minutes or call us." });
    return;
  }
  acceptLimit.fail(ip);
  const id = tokenId(String(req.params.token), "quote");
  const input = acceptance.safeParse(req.body);
  if (!id) {
    res.status(404).json({ ok: false, message: "We could not find this quotation." });
    return;
  }
  if (!input.success) {
    res.status(400).json({ ok: false, message: "Please enter your name." });
    return;
  }
  try {
    const db = await requireDb();
    const { name, po, note, address } = input.data;
    // All conditions in the update itself, so a second click or a staff change in between cannot slip through.
    const q = await db.transaction(async tx => {
      const [row] = await tx
        .update(quotes)
        .set({ status: "accepted", acceptedAt: new Date(), acceptedBy: name, acceptedPo: po || null, acceptedNote: note || null })
        .where(and(eq(quotes.id, id), eq(quotes.status, "sent"), or(isNull(quotes.validUntil), gt(quotes.validUntil, new Date())), sql`not ${replaced}`))
        .returning();
      if (row) await createOrder(tx, row, { address });
      return row;
    });
    if (!q) {
      // Already accepted, expired or replaced meanwhile: the page shows which.
      res.status(409).json({ ok: false, message: "This quotation can no longer be accepted here.", quote: await publicQuote(id) });
      return;
    }
    res.json({ ok: true, quote: await publicQuote(id) });
    void afterAccept(q, address);
  } catch (error) {
    console.error("[Quotes] Could not accept a quote:", (error as Error).message);
    if (!res.headersSent) res.status(500).json({ ok: false, message: "Your answer could not be saved. Please try again or call us." });
  }
});

/** Settle the enquiry, record it and tell the team. Never throws: the acceptance is already saved. */
async function afterAccept(q: typeof quotes.$inferSelect, address: string) {
  try {
    const number = quoteNumber(q.id, q.createdAt);
    // User 0: done by the customer, not by a login.
    await logActivity({
      action: "status_changed",
      entityType: "quote",
      entityId: q.id,
      userId: 0,
      changes: { status: { from: "sent", to: "accepted" }, acceptedOnlineBy: q.acceptedBy },
    });
    if (q.enquiryId) {
      const e = await getEnquiry(q.enquiryId);
      if (e && e.status !== "closed" && e.status !== "spam") await updateEnquiry(e.id, { status: "closed" }, 0);
      // "Order confirmed", unless that email is switched off in Customer options.
      await sendStatusEmail(q.enquiryId);
    }
    const to = await alertRecipient();
    if (!to) return;
    const site = siteUrl();
    await sendMail({
      to,
      subject: `Quotation ${number} accepted by ${q.customerName}`.replace(/[\r\n]+/g, " ").slice(0, 200),
      text: [
        `${q.acceptedBy} accepted quotation ${number} online.`,
        "",
        `Customer: ${[q.customerName, q.customerCompany].filter(Boolean).join(", ")}`,
        `Total:    ${formatInr(quoteTotals(q.items, Number(q.gstPct)).total)}`,
        `Phone:    ${q.customerPhone || "-"}`,
        `Email:    ${q.customerEmail || "-"}`,
        ...(q.acceptedPo ? [`PO no.:   ${q.acceptedPo}`] : []),
        ...(address ? ["", "Deliver to:", address] : []),
        ...(q.acceptedNote ? ["", "Note:", q.acceptedNote] : []),
        ...(site ? ["", `Open in the admin panel: ${site}/admin/quotes/${q.id}`] : []),
      ].join("\n"),
      replyTo: q.customerEmail || undefined,
      kind: "quote_accepted",
      enquiryId: q.enquiryId ?? undefined,
    });
  } catch (error) {
    console.error(`[Quotes] After accepting quote ${q.id}:`, (error as Error).message);
  }
}
