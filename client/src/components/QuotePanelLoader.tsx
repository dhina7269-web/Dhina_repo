import { useEffect, useRef, useState, type ComponentType } from "react";
import { isRequestQuoteLink, quoteLinkProduct } from "@/lib/quoteLinks";
import { rememberPhoto } from "@/lib/motion/quoteFly";
import { OPEN_QUOTE_EVENT, openQuotePanel, useQuoteList } from "@/lib/quoteList";
import "./QuotePanel.css";

/**
 * The quote panel knows every product, so it is loaded only when first needed:
 * on a "Get quote" or "Request quote" click, or when this visitor already has a quote list (its
 * button is then on every page). The click that started it is then repeated,
 * and the panel handles it, and all later ones, itself.
 */
export function QuotePanelLoader() {
  const [Panel, setPanel] = useState<ComponentType | null>(null);
  const list = useQuoteList();
  const repeat = useRef<(() => void) | null>(null);
  const loading = useRef(false);

  const load = useRef((failed?: () => void) => {
    if (loading.current) return;
    loading.current = true;
    import("./QuotePanel").then(
      m => setPanel(() => m.QuotePanel),
      () => {
        loading.current = false;
        repeat.current = null;
        failed?.();
      }
    );
  });

  useEffect(() => {
    if (list.length > 0) load.current();
  }, [list.length]);

  useEffect(() => {
    if (Panel) {
      // The panel is listening by now (a child's effects run first).
      repeat.current?.();
      repeat.current = null;
      return;
    }
    const onClick = (e: MouseEvent) => {
      if (e.defaultPrevented || e.button !== 0 || e.metaKey || e.ctrlKey || e.shiftKey || e.altKey) return;
      const a = (e.target as Element | null)?.closest?.("a[href]");
      if (!(a instanceof HTMLAnchorElement) || a.target === "_blank") return;
      if (!quoteLinkProduct(a) && !isRequestQuoteLink(a)) return;
      e.preventDefault();
      rememberPhoto(a);
      // A copy of the link: the page may have moved on while the panel loaded.
      repeat.current = () => {
        const link = document.createElement("a");
        link.href = a.href;
        link.hidden = true;
        document.body.append(link);
        link.click();
        link.remove();
      };
      load.current(() => window.location.assign(a.href));
    };
    const onOpen = () => {
      repeat.current = openQuotePanel;
      load.current();
    };
    window.addEventListener("click", onClick, true);
    window.addEventListener(OPEN_QUOTE_EVENT, onOpen);
    return () => {
      window.removeEventListener("click", onClick, true);
      window.removeEventListener(OPEN_QUOTE_EVENT, onOpen);
    };
  }, [Panel]);

  return Panel ? <Panel /> : null;
}
