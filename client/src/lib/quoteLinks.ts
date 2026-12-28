/** The product named by a "Get quote" link, or null for any other link. */
export function quoteLinkProduct(a: HTMLAnchorElement): string | null {
  const url = new URL(a.href, window.location.href);
  if (url.origin !== window.location.origin || url.pathname !== "/contact")
    return null;
  return url.searchParams.get("product")?.trim() || null;
}

/** True for the header's general "Request quote" link. */
export const isRequestQuoteLink = (a: HTMLAnchorElement) => {
  const url = new URL(a.href, window.location.href);
  return (
    url.origin === window.location.origin &&
    url.pathname === "/contact" &&
    !url.search &&
    url.hash === "#enquiry"
  );
};
