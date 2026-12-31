import { createHmac, randomBytes, timingSafeEqual } from "node:crypto";
import { createLimiter } from "../auth/rateLimit";
import { linkKey } from "./status";

/**
 * Six-digit codes that prove an email address belongs to the visitor: after a
 * quote request, and on the "Track your request" page. Nothing is stored. The
 * browser holds a signed ticket, and the code is worked out from that ticket
 * with the server's key, so only the email and the server know it.
 */
const MINUTE = 60_000;
export const CODE_MINUTES = 10;
const LIFE = {
  /** A sent enquiry: also allows a new code or a corrected address. */
  enquiry: 60 * MINUTE,
  track: CODE_MINUTES * MINUTE,
  /** Shows all of the visitor's requests without a new code, for a day. */
  session: 24 * 60 * MINUTE,
};
export type TicketKind = keyof typeof LIFE;
export type Ticket = { kind: TicketKind; email: string; id?: number; nonce: string; at: number };

const mac = (text: string) => createHmac("sha256", linkKey()).update(text);

export const cleanEmail = (email: string) => email.trim().toLowerCase();

export function newTicket(kind: TicketKind, email: string, id?: number, now = Date.now()): string {
  const ticket: Ticket = { kind, email: cleanEmail(email), id, nonce: randomBytes(12).toString("base64url"), at: now };
  const body = Buffer.from(JSON.stringify(ticket)).toString("base64url");
  return `${body}.${mac(`ticket:${body}`).digest("base64url")}`;
}

/** The ticket's contents when it is ours, of this kind and not too old. */
export function readTicket(raw: string, kind: TicketKind, now = Date.now()): Ticket | null {
  const [body, sig, rest] = raw.split(".");
  if (!body || !sig || rest !== undefined) return null;
  const want = mac(`ticket:${body}`).digest();
  const got = Buffer.from(sig, "base64url");
  if (want.length !== got.length || !timingSafeEqual(want, got)) return null;
  try {
    const t = JSON.parse(Buffer.from(body, "base64url").toString()) as Ticket;
    return t.kind === kind && now - t.at < LIFE[kind] ? t : null;
  } catch {
    return null;
  }
}

/** The code to email for a ticket. */
export function codeFor(raw: string): string {
  const [body] = raw.split(".");
  return String(mac(`code:${body}`).digest().readUInt32BE(0) % 1_000_000).padStart(6, "0");
}

/** 5 wrong codes per ticket. */
const wrongCodes = createLimiter(5, 60 * MINUTE);
/** 5 codes to one address, and 20 from one connection, per hour. */
const codesByEmail = createLimiter(5, 60 * MINUTE);
const codesByIp = createLimiter(20, 60 * MINUTE);

/** Counts one code towards the limits; false when no more may be sent now. */
export function maySendCode(email: string, ip: string): boolean {
  const to = cleanEmail(email);
  if (codesByEmail.blockedFor(to) > 0 || codesByIp.blockedFor(ip) > 0) return false;
  codesByEmail.fail(to);
  codesByIp.fail(ip);
  return true;
}

export type CodeResult = { ok: true; ticket: Ticket } | { ok: false; reason: "wrong" | "expired" | "blocked" };

export function checkCode(raw: string, kind: "enquiry" | "track", code: string, now = Date.now()): CodeResult {
  const ticket = readTicket(raw, kind, now);
  if (!ticket || now - ticket.at >= CODE_MINUTES * MINUTE) return { ok: false, reason: "expired" };
  if (wrongCodes.blockedFor(ticket.nonce, now) > 0) return { ok: false, reason: "blocked" };
  const want = Buffer.from(codeFor(raw));
  const got = Buffer.from(code.replace(/\s/g, ""));
  if (want.length !== got.length || !timingSafeEqual(want, got)) {
    wrongCodes.fail(ticket.nonce, now);
    return { ok: false, reason: wrongCodes.blockedFor(ticket.nonce, now) > 0 ? "blocked" : "wrong" };
  }
  return { ok: true, ticket };
}
