import { Router, type Request, type Response } from "express";
import { z } from "zod";
import { createLimiter } from "../auth/rateLimit";
import { clientIp, readToken } from "../auth/session";
import { cleanPath, cleanTerm, deviceOf, isBot, placeOf, sourceOf, visitorKey } from "./classify";
import { insertEvents, type NewEvent } from "./store";

/** An office shares one address, so this is generous; it only stops floods. */
const limit = createLimiter(600, 10 * 60_000);

const input = z.object({
  type: z.enum(["view", "missing", "search", "quote", "brochure", "whatsapp", "call", "request"]),
  path: z.string().max(2000),
  /** The products of a sent request. */
  products: z.array(z.string().max(500)).max(25).optional(),
  term: z.string().max(300).optional(),
  results: z.number().int().min(0).max(100_000).optional(),
  /** Only with the first page of a visit: the site that linked here, "" for none. */
  from: z.string().max(300).optional(),
  campaign: z.string().max(200).optional(),
  zone: z.string().max(80).optional(),
});
export type Beacon = z.infer<typeof input>;

/** The rows for one message from a page; none when it should not be counted. */
export function eventsFrom(b: Beacon, agent: string, visitor: string): NewEvent[] {
  const path = cleanPath(b.path);
  if (!path || isBot(agent)) return [];
  const base: NewEvent = {
    type: b.type,
    visitor,
    path,
    device: deviceOf(agent),
    place: b.zone ? placeOf(b.zone) : null,
    source: b.from === undefined ? null : sourceOf(b.from, b.campaign),
  };
  if (b.type === "search") {
    const term = cleanTerm(b.term ?? "");
    return term ? [{ ...base, term, results: b.results ?? 0 }] : [];
  }
  if (b.type === "request") {
    const products = [...new Set((b.products ?? []).map(cleanPath).filter((p): p is string => Boolean(p?.startsWith("/products/"))))];
    return products.length ? products.map(p => ({ ...base, path: p })) : [base];
  }
  return [base];
}

export const visitRoutes = Router();

/** Sent by the website's pages. The answer is always empty: a visitor never notices whether it worked. */
visitRoutes.post("/api/visit", (req: Request, res: Response) => {
  res.status(204).end();
  const site = req.headers["sec-fetch-site"];
  if (site && site !== "same-origin") return;
  // Our own staff, signed in to the admin panel in this browser, are not visitors.
  if (readToken(req)) return;
  const ip = clientIp(req);
  if (limit.blockedFor(ip) > 0) return;
  limit.fail(ip);
  const parsed = input.safeParse(req.body);
  if (!parsed.success) return;
  const agent = (req.headers["user-agent"] || "").slice(0, 400);
  const rows = eventsFrom(parsed.data, agent, visitorKey(ip, agent));
  if (rows.length) insertEvents(rows).catch(e => console.error("[Visits] Not saved:", (e as Error).message));
});
