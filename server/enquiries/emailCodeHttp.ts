import { Router, type Request, type Response } from "express";
import { z } from "zod";
import { clientIp } from "../auth/session";
import { getCustomerOptions } from "../content/store";
import { checkCode, codeFor, maySendCode, newTicket, readTicket } from "./emailCode";
import { TRACK_OFF } from "./http";
import { mailConfigured, sendCodeEmail, sendEnquiryAlert, sendEnquiryConfirmation } from "./notify";
import { publicStatus, statusToken } from "./status";
import { correctEmail, getEnquiry, markEmailVerified, requestIdsByEmail } from "./store";

const ticket = z.string().max(1500);
const email = z.string().trim().toLowerCase().max(320).email();
const code = z.string().max(20);

const REASON = {
  wrong: "That code is not right. Check the email and try again.",
  expired: "That code has expired. Ask for a new one.",
  blocked: "Too many wrong codes. Ask for a new one.",
};
const TOO_MANY = "Too many codes were asked for. Please try again in an hour.";
const say = (res: Response, status: number, message: string) => void res.status(status).json({ ok: false, message });

/** Runs a handler with a checked body; anything unexpected becomes a plain message. */
function route<T extends z.ZodType>(schema: T, run: (input: z.infer<T>, req: Request, res: Response) => Promise<void>) {
  return async (req: Request, res: Response) => {
    res.setHeader("Cache-Control", "no-store");
    const input = schema.safeParse(req.body);
    if (!input.success) return say(res, 400, "Please check what you entered and try again.");
    try {
      await run(input.data, req, res);
    } catch (error) {
      console.error("[Enquiries] Email code request failed:", (error as Error).message);
      if (!res.headersSent) say(res, 500, "Something went wrong on our side. Please try again.");
    }
  };
}

/** The requests sent with one address, newest first, as their owner may see them. */
async function requestsOf(address: string) {
  const ids = await requestIdsByEmail(address);
  const all = await Promise.all(ids.map(async id => ({ id, status: await publicStatus(id) })));
  return all.flatMap(({ id, status: s }) =>
    s ? [{ ...s, link: `/request/${statusToken(id)}` }] : []
  );
}

export const emailCodeRoutes = Router();

// After a quote request: the code from the confirmation email.
emailCodeRoutes.post(
  "/api/enquiry-email/check",
  route(z.object({ ticket, code }), async (input, _req, res) => {
    const r = checkCode(input.ticket, "enquiry", input.code);
    if (!r.ok) return say(res, 400, REASON[r.reason]);
    // No row: the address was corrected since, so this code is for the old one.
    if (!r.ticket.id || !(await markEmailVerified(r.ticket.email, r.ticket.id))) return say(res, 400, REASON.expired);
    // The address is theirs, so the tracking page needs no second code.
    res.json({ ok: true, session: newTicket("session", r.ticket.email) });
  })
);

/** A new code, to the same address or a corrected one. */
emailCodeRoutes.post(
  "/api/enquiry-email/resend",
  route(z.object({ ticket, email }), async (input, req, res) => {
    const t = readTicket(input.ticket, "enquiry");
    const e = t?.id ? await getEnquiry(t.id) : undefined;
    if (!t?.id || !e || e.emailVerified !== false || e.email?.trim().toLowerCase() !== t.email)
      return say(res, 400, "This request can no longer be changed here. Please call us with your reference.");
    if (!maySendCode(input.email, clientIp(req))) return say(res, 429, TOO_MANY);
    const fresh = newTicket("enquiry", input.email, t.id);
    if (input.email === t.email) {
      void sendCodeEmail(input.email, codeFor(fresh), t.id);
    } else {
      if (!(await correctEmail(t.id, t.email, input.email))) return say(res, 400, REASON.expired);
      const now = (await getEnquiry(t.id))!;
      void sendEnquiryConfirmation(now, codeFor(fresh));
      // The first alert to staff had the wrong address, also as its reply address.
      void sendEnquiryAlert(now, true);
    }
    res.json({ ok: true, ticket: fresh, email: input.email });
  })
);

// The "Track your request" page. Admin → Customer options can switch it off.
emailCodeRoutes.use("/api/track", (_req, res, next) => {
  getCustomerOptions().then(o => (o.trackPage ? next() : say(res, 403, TRACK_OFF)), next);
});
emailCodeRoutes.post(
  "/api/track/start",
  route(z.object({ email }), async (input, req, res) => {
    if (!mailConfigured()) return say(res, 503, "Codes cannot be emailed right now. Use your reference instead, or call us.");
    if (!maySendCode(input.email, clientIp(req))) return say(res, 429, TOO_MANY);
    const fresh = newTicket("track", input.email);
    // The answer is the same with and without requests, so it does not tell who our customers are.
    res.json({ ok: true, ticket: fresh });
    const known = await requestIdsByEmail(input.email, 1);
    if (known.length) await sendCodeEmail(input.email, codeFor(fresh));
  })
);

emailCodeRoutes.post(
  "/api/track/check",
  route(z.object({ ticket, code }), async (input, _req, res) => {
    const r = checkCode(input.ticket, "track", input.code);
    if (!r.ok) return say(res, 400, REASON[r.reason]);
    await markEmailVerified(r.ticket.email);
    res.json({ ok: true, session: newTicket("session", r.ticket.email), email: r.ticket.email, requests: await requestsOf(r.ticket.email) });
  })
);

/** The same list again, for a visitor who comes back to it within a day. */
emailCodeRoutes.post(
  "/api/track/list",
  route(z.object({ session: ticket }), async (input, _req, res) => {
    const t = readTicket(input.session, "session");
    if (!t) return say(res, 401, REASON.expired);
    res.json({ ok: true, email: t.email, requests: await requestsOf(t.email) });
  })
);
