// Scroll handling for client-side navigation.
// - A new page (link click, search, redirect) always opens at the top.
// - Browser Back/Forward returns to the scroll position the page had when you left it.
// Positions are saved at the moment of leaving (click or popstate), before the next page
// renders, so a shorter next page cannot clamp and overwrite the saved value.
import { useLayoutEffect } from "react";
import { releasedAbove } from "./motion/pinRelease";

const STORE_KEY = "oprl-scroll-positions";
const positions: Record<string, number> = (() => {
  try { return JSON.parse(sessionStorage.getItem(STORE_KEY) || "{}"); } catch { return {}; }
})();

let renderedKey = typeof window === "undefined" ? "" : currentKey();
let popPending = false;

export function currentKey() {
  return `${window.location.pathname}${window.location.search}`;
}

function persist() {
  try { sessionStorage.setItem(STORE_KEY, JSON.stringify(positions)); } catch { /* storage unavailable */ }
}

function saveRendered() {
  if (renderedKey) { positions[renderedKey] = window.scrollY + releasedAbove(window.scrollY); persist(); }
}

if (typeof window !== "undefined") {
  if ("scrollRestoration" in window.history) window.history.scrollRestoration = "manual";
  // Registered at module load, so it runs before the router reacts to the same event.
  window.addEventListener("popstate", () => { saveRendered(); popPending = true; });
  // Any click or form submit may navigate; record where the current page is first.
  document.addEventListener("click", saveRendered, true);
  document.addEventListener("submit", saveRendered, true);
  window.addEventListener("pagehide", saveRendered);
}

/** True while rendering a page reached with the browser Back/Forward buttons. */
export function isHistoryNavigation() {
  return popPending;
}

/** Remember a list page's filters/page so Back returns to the same results. */
export type ListState = { query: string; cat: string; br: string; sort: string; page: number; price?: { min: number | null; max: number | null } };
const LIST_KEY = "oprl-list-state";
export function savedListState(): ListState | null {
  if (!popPending) return null;
  try { return JSON.parse(sessionStorage.getItem(LIST_KEY) || "{}")[currentKey()] ?? null; } catch { return null; }
}
export function saveListState(state: ListState) {
  try {
    const all = JSON.parse(sessionStorage.getItem(LIST_KEY) || "{}");
    all[currentKey()] = state;
    sessionStorage.setItem(LIST_KEY, JSON.stringify(all));
  } catch { /* storage unavailable */ }
}

/** Mount once inside the router; pass the router location (path + search). */
export function useScrollMemory(location: string) {
  useLayoutEffect(() => {
    const key = currentKey();
    const fromHistory = popPending;
    popPending = false;
    renderedKey = key;
    const hash = window.location.hash.slice(1);
    const target = hash ? document.getElementById(decodeURIComponent(hash)) : null;
    if (target) { target.scrollIntoView(); return; }
    const y = fromHistory ? positions[key] ?? 0 : 0;
    window.scrollTo(0, y);
    // Lazy images can change the page height just after render; re-apply once.
    // Only if the user is still on this page (rAF can be delayed in background tabs).
    if (fromHistory && y > 0) requestAnimationFrame(() => { if (renderedKey === key) window.scrollTo(0, y); });
  }, [location]);
}
