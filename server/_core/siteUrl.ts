/**
 * The site's address for links in emails, without a slash at the end:
 * SITE_URL, or this computer's own address during `pnpm dev` so that every
 * link can be tried without setting anything. "" when SITE_URL is missing
 * anywhere else: the emails then go out without links.
 */
export function siteUrl(env: NodeJS.ProcessEnv = process.env): string {
  const site = (env.SITE_URL || "").trim().replace(/\/+$/, "");
  if (site || env.NODE_ENV !== "development") return site;
  return `http://localhost:${env.PORT || "3000"}`;
}
