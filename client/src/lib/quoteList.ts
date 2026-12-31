import { useSyncExternalStore } from "react";
import { visitQuote } from "./visits";

/**
 * The visitor's quote list: products they want prices for, kept on this
 * device (localStorage) while they browse, and sent together from the
 * quote panel. Shared by the panel and the header's count.
 */
export type ListItem = { name: string; quantity: string; sku?: string; path?: string };

const KEY = "oprl-quote-list";
export const MAX_ITEMS = 25;
const listeners = new Set<() => void>();
let cache: ListItem[] | null = null;

function read(): ListItem[] {
  if (cache) return cache;
  try {
    const raw = JSON.parse(localStorage.getItem(KEY) || "[]");
    cache = Array.isArray(raw)
      ? raw
          .filter(i => i && typeof i.name === "string" && i.name.trim())
          .map(i => ({
            name: String(i.name).slice(0, 300),
            quantity: typeof i.quantity === "string" ? i.quantity.slice(0, 60) : "",
            sku: typeof i.sku === "string" ? i.sku.slice(0, 120) : undefined,
            path: typeof i.path === "string" ? i.path.slice(0, 300) : undefined,
          }))
          .slice(0, MAX_ITEMS)
      : [];
  } catch {
    cache = [];
  }
  return cache;
}

function write(next: ListItem[]) {
  cache = next;
  try {
    localStorage.setItem(KEY, JSON.stringify(next));
  } catch {
    /* private browsing: the list lasts for this page only */
  }
  listeners.forEach(l => l());
}

const subscribe = (l: () => void) => {
  listeners.add(l);
  const onStorage = (e: StorageEvent) => {
    if (e.key === KEY) {
      cache = null;
      l();
    }
  };
  window.addEventListener("storage", onStorage);
  return () => {
    listeners.delete(l);
    window.removeEventListener("storage", onStorage);
  };
};

const EMPTY: ListItem[] = [];
export const useQuoteList = () =>
  useSyncExternalStore(subscribe, read, () => EMPTY);

export const quoteList = {
  get: read,
  /** Adds the product unless it is already listed; false when the list is full. */
  add(item: Omit<ListItem, "quantity">): boolean {
    const list = read();
    if (list.some(i => i.name === item.name)) return true;
    if (list.length >= MAX_ITEMS) return false;
    write([...list, { ...item, quantity: "" }]);
    if (item.path) visitQuote(item.path);
    return true;
  },
  setQuantity(name: string, quantity: string) {
    write(read().map(i => (i.name === name ? { ...i, quantity: quantity.slice(0, 60) } : i)));
  },
  remove(name: string) {
    write(read().filter(i => i.name !== name));
  },
  clear() {
    write([]);
  },
};

/** Ask the quote panel to open (used by the header and the phone button). */
export const OPEN_QUOTE_EVENT = "oprl:open-quote";
export const openQuotePanel = () => window.dispatchEvent(new Event(OPEN_QUOTE_EVENT));
