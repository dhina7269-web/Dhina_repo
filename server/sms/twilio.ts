import { randomInt } from "node:crypto";

/**
 * Text messages through Twilio. Configure in .env:
 *   TWILIO_ACCOUNT_SID   (starts AC…)
 *   TWILIO_API_KEY_SID + TWILIO_API_KEY_SECRET (preferred), or TWILIO_AUTH_TOKEN
 *   TWILIO_CALLER_NUMBER (the Twilio number texts come from, e.g. +14155550100)
 * With TWILIO_ACCOUNT_SID unset no text is sent. TWILIO_ACCOUNT_SID=log prints
 * each text to the server log instead (for testing without sending).
 */

export function smsLogMode(env = process.env): boolean {
  return env.TWILIO_ACCOUNT_SID === "log";
}

/** Twilio is set up enough to send texts (or log them). */
export function smsConfigured(env = process.env): boolean {
  if (smsLogMode(env)) return true;
  const hasAuth = Boolean((env.TWILIO_API_KEY_SID && env.TWILIO_API_KEY_SECRET) || env.TWILIO_AUTH_TOKEN);
  return Boolean(env.TWILIO_ACCOUNT_SID && env.TWILIO_CALLER_NUMBER && hasAuth);
}

/**
 * A mobile number in international form (+919876543210), or null. A bare
 * 10-digit number starting 6-9 is taken as Indian; anything else needs the
 * country code.
 */
export function normalisePhone(raw: string): string | null {
  const trimmed = raw.trim();
  const digits = trimmed.replace(/[\s().-]/g, "");
  if (/^[6-9]\d{9}$/.test(digits)) return `+91${digits}`;
  if (/^0[6-9]\d{9}$/.test(digits)) return `+91${digits.slice(1)}`;
  const intl = digits.startsWith("00") ? `+${digits.slice(2)}` : digits;
  return /^\+[1-9]\d{7,14}$/.test(intl) ? intl : null;
}

/** The sending number in +country form; a missing "+" is added. */
export function callerNumber(env = process.env): string {
  const raw = (env.TWILIO_CALLER_NUMBER ?? "").replace(/[\s().-]/g, "");
  return /^\d{8,15}$/.test(raw) ? `+${raw}` : raw;
}

/** "•••• 3210" — enough for the person to recognise their own number. */
export function maskPhone(phone: string): string {
  return `•••• ${phone.slice(-4)}`;
}

/** A random 6-digit code. */
export function newSmsCode(): string {
  return String(randomInt(0, 1_000_000)).padStart(6, "0");
}

/** Comma-separated numbers from ALERT_SMS_TO that pass normalisePhone. */
export function alertSmsNumbers(env = process.env): string[] {
  return (env.ALERT_SMS_TO ?? "")
    .split(",")
    .map(n => normalisePhone(n))
    .filter((n): n is string => Boolean(n));
}

export type SmsResult = { ok: true; sid: string } | { ok: false; error: string };

/** Send one text. Never throws: callers decide what a failure means. */
export async function sendSms(to: string, body: string, env = process.env): Promise<SmsResult> {
  if (smsLogMode(env)) {
    console.log(`[SMS] (log mode) to ${to}: ${body}`);
    return { ok: true, sid: "log" };
  }
  if (!smsConfigured(env)) return { ok: false, error: "Text messages are not set up (TWILIO_* in .env)." };
  const account = env.TWILIO_ACCOUNT_SID!;
  const user = env.TWILIO_API_KEY_SID && env.TWILIO_API_KEY_SECRET ? env.TWILIO_API_KEY_SID : account;
  const pass = env.TWILIO_API_KEY_SID && env.TWILIO_API_KEY_SECRET ? env.TWILIO_API_KEY_SECRET : env.TWILIO_AUTH_TOKEN!;
  try {
    const res = await fetch(`https://api.twilio.com/2010-04-01/Accounts/${encodeURIComponent(account)}/Messages.json`, {
      method: "POST",
      headers: {
        Authorization: `Basic ${Buffer.from(`${user}:${pass}`).toString("base64")}`,
        "Content-Type": "application/x-www-form-urlencoded",
      },
      body: new URLSearchParams({ To: to, From: callerNumber(env), Body: body }),
      signal: AbortSignal.timeout(15_000),
    });
    const data = (await res.json().catch(() => ({}))) as { sid?: string; message?: string; code?: number };
    if (!res.ok || !data.sid) {
      const error = `Twilio ${res.status}${data.code ? ` (${data.code})` : ""}: ${data.message ?? "unknown error"}`;
      console.error(`[SMS] Text to ${maskPhone(to)} failed:`, error);
      return { ok: false, error };
    }
    return { ok: true, sid: data.sid };
  } catch (err) {
    const error = (err as Error).message;
    console.error(`[SMS] Text to ${maskPhone(to)} failed:`, error);
    return { ok: false, error };
  }
}
