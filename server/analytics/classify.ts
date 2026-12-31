import { createHmac } from "node:crypto";
import { linkKey } from "../enquiries/status";
import { SITE_TZ } from "../time";

/** What a visit is turned into before it is stored: no address, no names, no private links. */

/** Search engines, link previews, monitors and scripts: they are not visitors. */
const BOT = /bot\b|bot[\/;]|crawl|spider|slurp|preview|facebookexternalhit|whatsapp\/|headless|lighthouse|pagespeed|monitor|uptime|curl\/|wget|python|axios|node-fetch|go-http|java\/|postman|scrap/i;
export const isBot = (agent: string) => !agent || BOT.test(agent);

export type Device = "phone" | "tablet" | "computer";
export function deviceOf(agent: string): Device {
  if (/ipad|tablet|kindle|silk|android(?!.*mobile)/i.test(agent)) return "tablet";
  return /mobi|iphone|ipod|android/i.test(agent) ? "phone" : "computer";
}

const SOURCES: [RegExp, string][] = [
  [/(^|\.)google\.|googlequicksearchbox/, "Google"],
  [/(^|\.)bing\.com$/, "Bing"],
  [/(^|\.)duckduckgo\.com$/, "DuckDuckGo"],
  [/(^|\.)yahoo\./, "Yahoo"],
  [/(^|\.)(facebook\.com|fb\.com|fb\.me)$|facebook\.katana/, "Facebook"],
  [/(^|\.)instagram\.com$/, "Instagram"],
  [/(^|\.)(linkedin\.com|lnkd\.in)$/, "LinkedIn"],
  [/(^|\.)(youtube\.com|youtu\.be)$/, "YouTube"],
  [/(^|\.)(twitter\.com|x\.com|t\.co)$/, "X (Twitter)"],
  [/(^|\.)(whatsapp\.com|wa\.me)$/, "WhatsApp"],
  [/(^|\.)indiamart\.com$/, "IndiaMART"],
  [/(^|\.)(chatgpt\.com|openai\.com|perplexity\.ai|claude\.ai|gemini\.google\.com|copilot\.microsoft\.com)$/, "AI assistant"],
];

/** Where a visit came from. `campaign` is the utm_source of a tagged link, which wins over the referring site. */
export function sourceOf(referrerHost: string, campaign = ""): string {
  const tag = campaign.trim().toLowerCase().replace(/[^a-z0-9 ._-]/g, "").slice(0, 40);
  if (tag) return `Campaign: ${tag}`;
  const host = referrerHost.trim().toLowerCase().replace(/^www\./, "");
  if (!host) return "Direct";
  if (/(^|\.)mail\.|^outlook\.|^com\.google\.android\.gm$/.test(host)) return "Email";
  // Gemini is on google.com, so the assistants are looked at first.
  const known = [SOURCES[SOURCES.length - 1], ...SOURCES].find(([re]) => re.test(host));
  return known ? known[1] : host.replace(/[^a-z0-9.-]/g, "").slice(0, 60) || "Direct";
}

/** The country or city the browser's clock is set to. Roughly where the visitor is; no address lookup. */
export function placeOf(timeZone: string): string | null {
  if (/^Asia\/(Kolkata|Calcutta)$/.test(timeZone)) return "India";
  const m = /^[A-Za-z]+\/(?:[A-Za-z_]+\/)?([A-Za-z_-]{2,40})$/.exec(timeZone);
  return m && !timeZone.startsWith("Etc/") ? m[1].replace(/_/g, " ") : null;
}

/** The page only: no query, and never the token of a private link. */
export function cleanPath(raw: string): string | null {
  const path = raw.split(/[?#]/)[0].replace(/[\u0000-\u001f]/g, "").replace(/(.)\/+$/, "$1").slice(0, 300);
  if (!path.startsWith("/") || /^\/(admin|api)(\/|$)/i.test(path)) return null;
  return path.replace(/^\/(request|quote)\/.*$/i, (_, p: string) => `/${p.toLowerCase()}`);
}

/** A search as it is counted; null when it is too short or could be someone's email or phone number. */
export function cleanTerm(raw: string): string | null {
  const term = raw.replace(/[\u0000-\u001f]/g, " ").replace(/\s+/g, " ").trim().toLowerCase().slice(0, 100);
  if (term.length < 2 || term.includes("@") || /\d{8}/.test(term.replace(/[\s()+-]/g, ""))) return null;
  return term;
}

export const siteDay = (now = new Date()) => new Intl.DateTimeFormat("en-CA", { timeZone: SITE_TZ, dateStyle: "short" }).format(now);

/**
 * Tells one visitor from another within a day, without a cookie. The address
 * goes into a keyed hash that changes every day, and is not kept: the same
 * person tomorrow is somebody new.
 */
export const visitorKey = (ip: string, agent: string, now = new Date()) =>
  createHmac("sha256", linkKey()).update(`visitor:${siteDay(now)}:${ip}:${agent}`).digest("base64url").slice(0, 22);
