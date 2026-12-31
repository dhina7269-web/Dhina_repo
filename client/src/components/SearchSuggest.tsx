import { useEffect, useId, useLayoutEffect, useMemo, useRef, useState, type KeyboardEvent, type RefObject } from "react";
import { createPortal } from "react-dom";
import { ArrowRight, FlaskConical } from "lucide-react";
import { Link, useLocation } from "wouter";
import { searchProducts, searchWords } from "@/lib/productSearch";
import { visitSearch } from "@/lib/visits";
import "./SearchSuggest.css";

type Catalogue = typeof import("@/lib/catalog");

const SHOWN = 6;
/** Less room than this under the box, and more above it: open upwards. */
const MIN_ROOM = 230;

// Over 1 MB, so it is fetched when a visitor first goes into a search box.
let catalogue: Catalogue | null = null;
const loadCatalogue = () => import("@/lib/catalog").then(c => (catalogue = c));

/**
 * Product suggestions under a search box: photo, name, catalogue number and
 * price while typing. Spread `inputProps` on the input and render `panel`
 * anywhere. Arrow keys choose, Enter opens, Escape closes; Enter with nothing
 * chosen sends the form as before. If the products cannot be loaded nothing
 * shows and the search still works.
 */
export function useSearchSuggest(
  inputRef: RefObject<HTMLInputElement | null>,
  value: string,
  /** What "See all" does; by default it opens the Products page. */
  onSeeAll?: () => void
) {
  const [, go] = useLocation();
  const [open, setOpen] = useState(false);
  const [active, setActive] = useState(-1);
  const [data, setData] = useState<Catalogue | null>(catalogue);
  const id = useId();
  const box = useRef<HTMLDivElement>(null);

  const term = value.trim();
  const ready = searchWords(term).join("").length >= 2;
  const found = useMemo(
    () => (data && open && ready ? searchProducts(data.products, term) : []),
    [data, open, ready, term]
  );
  const rows = found.slice(0, SHOWN);
  const show = open && ready && !!data;
  const last = rows.length; // the "See all" row

  useEffect(() => setActive(-1), [term]);
  useEffect(() => {
    if (show) visitSearch(term, found.length);
  }, [show, term, found.length]);

  // The box sits at the end of <body>: the hero cuts off what sticks out of it.
  useLayoutEffect(() => {
    if (!show) return;
    let frame = 0;
    const place = () => {
      frame = 0;
      const input = inputRef.current;
      const el = box.current;
      if (!input || !el) return;
      const r = (input.closest("form") ?? input).getBoundingClientRect();
      const height = window.visualViewport?.height ?? window.innerHeight;
      const below = height - r.bottom - 20;
      const up = below < MIN_ROOM && r.top - 20 > below;
      const width = Math.min(Math.max(r.width, 300), window.innerWidth - 24);
      el.style.width = `${width}px`;
      el.style.left = `${Math.min(Math.max(12, r.left), window.innerWidth - width - 12)}px`;
      el.style.top = up ? "auto" : `${r.bottom + 8}px`;
      el.style.bottom = up ? `${window.innerHeight - r.top + 8}px` : "auto";
      el.style.maxHeight = `${Math.max(150, Math.min(470, up ? r.top - 20 : below))}px`;
      el.style.visibility = r.bottom < 0 || r.top > height ? "hidden" : "visible";
    };
    const schedule = () => {
      if (!frame) frame = requestAnimationFrame(place);
    };
    place();
    window.addEventListener("scroll", schedule, { passive: true, capture: true });
    window.addEventListener("resize", schedule);
    window.visualViewport?.addEventListener("resize", schedule);
    return () => {
      cancelAnimationFrame(frame);
      window.removeEventListener("scroll", schedule, true);
      window.removeEventListener("resize", schedule);
      window.visualViewport?.removeEventListener("resize", schedule);
    };
  }, [show, inputRef]);

  useEffect(() => {
    if (active >= 0) document.getElementById(`${id}-${active}`)?.scrollIntoView({ block: "nearest" });
  }, [active, id]);

  const close = () => {
    setOpen(false);
    setActive(-1);
  };
  const seeAll = () => {
    close();
    if (onSeeAll) onSeeAll();
    else go(`/products?q=${encodeURIComponent(term)}`);
  };

  const inputProps = {
    role: "combobox" as const,
    autoComplete: "off",
    "aria-autocomplete": "list" as const,
    "aria-expanded": show && rows.length > 0,
    "aria-controls": show ? id : undefined,
    "aria-activedescendant": show && active >= 0 ? `${id}-${active}` : undefined,
    onFocus: () => {
      setOpen(true);
      if (!data) loadCatalogue().then(setData, () => {});
    },
    // Typing after Escape opens it again.
    onInput: () => setOpen(true),
    onBlur: close,
    onKeyDown: (e: KeyboardEvent<HTMLInputElement>) => {
      if (e.nativeEvent.isComposing) return;
      if (e.key === "Enter" && active < 0) return close();
      if (!show) return;
      if (e.key === "Escape") {
        // Only this list closes, not the phone search bar around it.
        e.preventDefault();
        e.nativeEvent.stopImmediatePropagation();
        close();
      } else if (rows.length && (e.key === "ArrowDown" || e.key === "ArrowUp")) {
        e.preventDefault();
        const step = e.key === "ArrowDown" ? 1 : -1;
        setActive(a => (a < 0 && step < 0 ? last : a + step > last ? -1 : a + step));
      } else if (e.key === "Enter") {
        e.preventDefault();
        if (active === last || !data) return seeAll();
        const to = data.productPath(rows[active]);
        close();
        go(to);
      }
    },
  };

  const panel =
    show && data
      ? createPortal(
          // Pressing in the list must not take the cursor out of the search box.
          <div className="ss-panel" ref={box} data-lenis-prevent onMouseDown={e => e.preventDefault()}>
            {rows.length ? (
              <>
                <div role="listbox" id={id} aria-label="Matching products" className="ss-list">
                  {rows.map((p, i) => {
                    const photo = data.cardImage(p);
                    return (
                      <Link
                        key={p.id}
                        id={`${id}-${i}`}
                        role="option"
                        aria-selected={active === i}
                        tabIndex={-1}
                        className={active === i ? "ss-row is-active" : "ss-row"}
                        href={data.productPath(p)}
                        onClick={close}
                      >
                        <span className="ss-photo">
                          {photo ? <img src={data.imgSrc(photo)} alt="" /> : <FlaskConical size={20} aria-hidden="true" />}
                        </span>
                        <span className="ss-copy">
                          <b>{p.name}</b>
                          <small>{[data.sku(p), p.category].filter(Boolean).join(" · ")}</small>
                        </span>
                        <span className="ss-price">{data.price(p).replace("Approx. ", "")}</span>
                      </Link>
                    );
                  })}
                  <button
                    type="button"
                    id={`${id}-${last}`}
                    role="option"
                    aria-selected={active === last}
                    tabIndex={-1}
                    className={active === last ? "ss-all is-active" : "ss-all"}
                    onClick={seeAll}
                  >
                    {found.length === 1 ? "See it in the catalogue" : `See all ${found.length} products`}
                    <ArrowRight size={15} aria-hidden="true" />
                  </button>
                </div>
              </>
            ) : (
              <p className="ss-none" role="status">
                No product matches “{term}”. Try a shorter word or a catalogue number.
              </p>
            )}
          </div>,
          document.body
        )
      : null;

  return { inputProps, panel };
}
