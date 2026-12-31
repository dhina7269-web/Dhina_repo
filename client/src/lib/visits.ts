/**
 * Tells our own server what is used on the website, for Admin → Analytics.
 * No cookies, nothing kept in the browser, and nothing sent for visitors who
 * ask not to be tracked. It never shows and never fails loudly.
 */
type Kind = "view" | "missing" | "search" | "quote" | "brochure" | "whatsapp" | "call" | "request";
type Extra = { path?: string; products?: string[]; term?: string; results?: number };

const nav = typeof navigator === "undefined" ? undefined : (navigator as Navigator & { globalPrivacyControl?: boolean });
const off = !nav || nav.webdriver || nav.globalPrivacyControl === true || nav.doNotTrack === "1";

/** Where this visit started; sent once, with the first message. */
let start: { from: string; campaign?: string } | null | undefined;
function firstOnly() {
  if (start === null) return {};
  let from: string | undefined;
  try {
    const host = document.referrer ? new URL(document.referrer).hostname : "";
    // From one of our own pages: a reload or a new tab, not a new visit.
    from = host && host === window.location.hostname ? undefined : host;
  } catch {
    from = "";
  }
  start = null;
  const campaign = new URLSearchParams(window.location.search).get("utm_source")?.slice(0, 200) || undefined;
  return from === undefined && !campaign ? {} : { from: from ?? "", campaign };
}

function send(type: Kind, extra: Extra = {}) {
  if (off) return;
  try {
    const body = JSON.stringify({
      type,
      path: window.location.pathname,
      ...extra,
      ...firstOnly(),
      zone: Intl.DateTimeFormat().resolvedOptions().timeZone,
    });
    // Also gets through while the page is being left.
    if (!nav!.sendBeacon?.("/api/visit", new Blob([body], { type: "application/json" })))
      void fetch("/api/visit", { method: "POST", headers: { "Content-Type": "application/json" }, body, keepalive: true }).catch(() => {});
  } catch {
    /* counting must never get in a visitor's way */
  }
}

/* A page counts once it has stayed for a moment: a redirect does not. */
let view: { path: string; timer: number } | null = null;
function sendView(type: Kind = "view") {
  if (!view) return;
  window.clearTimeout(view.timer);
  // The token of a private link stays in the browser.
  const path = view.path.replace(/^\/(request|quote)\/.*/, "/$1");
  view = null;
  send(type, { path });
}
export function visitPage(path: string) {
  sendSearch();
  if (view) window.clearTimeout(view.timer);
  view = { path, timer: window.setTimeout(() => sendView(), 500) };
}
/** The address leads nowhere. */
export function visitMissing() {
  if (view) sendView("missing");
  else send("missing");
}

/* A search counts when the visitor is done typing, not at every letter. */
let search: { term: string; results: number; timer: number } | null = null;
let counted = "";
function sendSearch() {
  if (!search) return;
  window.clearTimeout(search.timer);
  const { term, results } = search;
  search = null;
  if (term === counted) return;
  counted = term;
  send("search", { term, results });
}
export function visitSearch(raw: string, results: number) {
  const term = raw.trim().toLowerCase();
  if (off || term.length < 3) return;
  // Something else than what was being typed: the earlier one was a search of its own.
  if (search && !term.startsWith(search.term) && !search.term.startsWith(term)) sendSearch();
  // The box and the page below it may look at the same time.
  const most = search?.term === term ? Math.max(search.results, results) : results;
  if (search) window.clearTimeout(search.timer);
  search = { term, results: most, timer: window.setTimeout(sendSearch, 4000) };
}

export const visitQuote = (path: string) => send("quote", { path });
export const visitBrochure = () => send("brochure");
export const visitRequest = (products: (string | undefined)[]) => send("request", { products: products.filter((p): p is string => Boolean(p)) });

if (!off && typeof window !== "undefined") {
  const leaving = () => {
    sendView();
    sendSearch();
  };
  window.addEventListener("pagehide", leaving);
  document.addEventListener("visibilitychange", () => document.visibilityState === "hidden" && leaving());
  window.addEventListener(
    "click",
    e => {
      const href = (e.target as Element | null)?.closest?.("a[href]")?.getAttribute("href") ?? "";
      if (window.location.pathname.startsWith("/admin")) return;
      if (href.startsWith("tel:")) send("call");
      else if (/^https:\/\/(wa\.me|api\.whatsapp\.com)\//.test(href)) send("whatsapp");
    },
    true
  );
}
