/**
 * Loads the pages that need the full product list (cataloguePages.ts). It is
 * fetched before such a page is shown, never while it is on screen: the page
 * effects in Shell set themselves up once, when a page appears.
 */
type Pages = typeof import("./cataloguePages");

const WITHOUT = /^\/(?:$|(?:about|reviews|careers|contact|track|privacy-policy|terms|404)\/?$|(?:request|admin)(?:\/|$))/;

let pages: Pages | null = null;
let loading: Promise<Pages> | null = null;
let failure: unknown = null;

/** True when `pathname` cannot be shown until the product list has loaded. */
export const mustLoadFor = (pathname: string) => !pages && !WITHOUT.test(pathname);

/** The loaded pages; null while loading. Throws if loading failed, for the error page. */
export const cataloguePages = () => {
  if (!pages && failure) throw failure;
  return pages;
};

export function loadCatalogue(): Promise<Pages> {
  loading ??= import("./cataloguePages").then(
    m => (pages = m),
    err => {
      loading = null; // allow another try
      failure = err;
      throw err;
    }
  );
  return loading;
}

// Start as soon as a finger or the mouse is on a link that will need it.
if (typeof window !== "undefined") {
  const warm = (e: Event) => {
    const a = (e.target as Element | null)?.closest?.("a[href]");
    if (!(a instanceof HTMLAnchorElement)) return;
    const url = new URL(a.href, window.location.href);
    if (url.origin === window.location.origin && mustLoadFor(url.pathname)) loadCatalogue().catch(() => {});
  };
  for (const type of ["pointerover", "pointerdown", "focusin"])
    document.addEventListener(type, warm, { passive: true, capture: true });
}
