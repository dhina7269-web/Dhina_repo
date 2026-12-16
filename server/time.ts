/**
 * The business's own time zone, for "today", trends and date filters. The
 * server may run in UTC; Chennai's day starts 5½ hours earlier than UTC's.
 */
export const SITE_TZ = /^[A-Za-z_]+\/[A-Za-z_]+$/.test(process.env.SITE_TIMEZONE || "")
  ? process.env.SITE_TIMEZONE!
  : "Asia/Kolkata";
