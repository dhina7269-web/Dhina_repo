/**
 * The public address of the site, used for canonical links, og:url, the
 * sitemap and robots.txt. Set it once with SITE_URL in .env.
 *
 * Kept in step with the same rule in scripts/prerender.mjs (a plain .mjs file
 * that cannot import this one).
 */
export const FALLBACK_SITE_ORIGIN = "https://www.orangeindia.co.in";

/** SITE_URL without a trailing slash; a missing or local address falls back. */
export function siteOriginFrom(raw: string | undefined): string {
  const value = (raw ?? "").trim().replace(/\/+$/, "");
  if (/^https?:\/\/[^/]+$/i.test(value) && !/\/\/(localhost|127\.0\.0\.1|\[::1\])(:|$)/i.test(value)) return value;
  return FALLBACK_SITE_ORIGIN;
}
