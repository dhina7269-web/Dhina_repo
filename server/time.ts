/**
 * The business's own time zone, for "today", trends and date filters. The
 * server may run in UTC; Chennai's day starts 5½ hours earlier than UTC's.
 */
export const SITE_TZ = /^[A-Za-z_]+\/[A-Za-z_]+$/.test(process.env.SITE_TIMEZONE || "")
  ? process.env.SITE_TIMEZONE!
  : "Asia/Kolkata";

/** The date there, as 2026-12-31. */
export const siteDay = (d = new Date()) => new Intl.DateTimeFormat("en-CA", { timeZone: SITE_TZ }).format(d);
/** The hour there, 0 to 23. */
export const siteHour = (d = new Date()) => Number(new Intl.DateTimeFormat("en-GB", { timeZone: SITE_TZ, hour: "2-digit", hourCycle: "h23" }).format(d));
