import { useEffect, useImperativeHandle, useRef, useState, type Ref } from "react";
import { ChevronDown, FlaskConical, Plus, X } from "lucide-react";
import { MAX_ITEMS, quoteList, useQuoteList } from "@/lib/quoteList";
import "./ProductPicker.css";

type Catalogue = typeof import("@/lib/catalog");

export type ProductPickerHandle = {
  /** Adds a product that is chosen but not added yet; returns its name, or "". */
  addChosen: () => string;
};

/**
 * Category and product dropdowns for the enquiry form, with the chosen
 * products listed below (photo, catalogue number, price and quantity). The
 * list is the site's quote list, so "Get quote" products are on it too.
 */
export function ProductPicker({ ref }: { ref?: Ref<ProductPickerHandle> }) {
  const list = useQuoteList();
  const box = useRef<HTMLDivElement>(null);
  // Over 1 MB, so it is fetched only on this page and after it has opened.
  const [catalogue, setCatalogue] = useState<Catalogue | null>(null);
  const [failed, setFailed] = useState(false);
  const [category, setCategory] = useState("");
  const [pick, setPick] = useState("");
  const [focusName, setFocusName] = useState("");

  useEffect(() => {
    let gone = false;
    // A product named in the link (/contact?product=…) starts on the list.
    const linked = new URLSearchParams(window.location.search).get("product")?.trim();
    import("@/lib/catalog").then(
      c => {
        if (gone) return;
        setCatalogue(c);
        if (linked) addByName(c, linked);
      },
      () => {
        if (gone) return;
        setFailed(true);
        if (linked) quoteList.add({ name: linked.slice(0, 300) });
      }
    );
    return () => {
      gone = true;
    };
  }, []);

  // After adding a product, the next thing to fill in is its quantity.
  useEffect(() => {
    if (!focusName) return;
    box.current
      ?.querySelector<HTMLInputElement>(`input[data-qty="${CSS.escape(focusName)}"]`)
      ?.focus();
    setFocusName("");
  }, [focusName]);

  const find = (name: string) => catalogue?.products.find(p => p.name.trim() === name);
  const listed = new Set(list.map(i => i.name));
  const choices = catalogue?.cats.find(c => c.slug === category)?.items ?? [];
  const full = list.length >= MAX_ITEMS;

  function addChosen() {
    if (!pick || !catalogue || full) return "";
    addByName(catalogue, pick);
    setFocusName(pick);
    setPick("");
    return pick;
  }
  useImperativeHandle(ref, () => ({ addChosen }));

  return (
    <div className="pp" ref={box}>
      {!failed && !full && (
        <div className="pp-choose">
          <label className="pp-select">
            <span className="field-label">Product category</span>
            <select
              value={category}
              disabled={!catalogue}
              onChange={e => {
                setCategory(e.target.value);
                setPick("");
              }}
            >
              <option value="">{catalogue ? "Choose a category" : "Loading categories…"}</option>
              {catalogue?.cats.map(c => (
                <option key={c.slug} value={c.slug}>
                  {c.name} ({c.items.length})
                </option>
              ))}
            </select>
            <ChevronDown size={18} aria-hidden="true" />
          </label>
          <label className="pp-select">
            <span className="field-label">Product</span>
            <select value={pick} disabled={!category} onChange={e => setPick(e.target.value)}>
              <option value="">{category ? "Choose a product" : "Choose a category first"}</option>
              {choices.map(p => {
                const name = p.name.trim();
                const code = catalogue?.sku(p);
                return (
                  <option key={p.id} value={name} disabled={listed.has(name)}>
                    {code ? `${name} (${code})` : name}
                  </option>
                );
              })}
            </select>
            <ChevronDown size={18} aria-hidden="true" />
          </label>
          <button type="button" className="pp-add" disabled={!pick} onClick={addChosen}>
            <Plus size={17} aria-hidden="true" /> Add product
          </button>
        </div>
      )}
      {full && (
        <p className="pp-full">
          You have listed {MAX_ITEMS} products, the most one enquiry can hold.
        </p>
      )}

      {list.length > 0 && (
        <ul className="pp-list" aria-label="Products in this enquiry">
          {list.map(item => {
            const p = find(item.name);
            const photo = p && catalogue?.cardImage(p);
            const code = item.sku || (p && catalogue?.sku(p));
            return (
              <li key={item.name}>
                <span className="pp-photo">
                  {photo ? (
                    <img src={catalogue?.imgSrc(photo)} alt="" />
                  ) : (
                    <FlaskConical size={22} aria-hidden="true" />
                  )}
                </span>
                <div className="pp-copy">
                  <b>{item.name}</b>
                  {p?.category && <span>{p.category}</span>}
                  {code && <span>Catalogue no. {code}</span>}
                  {p && <span className="pp-price">{catalogue?.price(p)}</span>}
                </div>
                <input
                  data-qty={item.name}
                  value={item.quantity}
                  onChange={e => quoteList.setQuantity(item.name, e.target.value)}
                  required
                  maxLength={60}
                  placeholder="Quantity"
                  aria-label={`Quantity of ${item.name}`}
                />
                <button
                  type="button"
                  className="pp-remove"
                  aria-label={`Remove ${item.name}`}
                  onClick={() => quoteList.remove(item.name)}
                >
                  <X size={18} aria-hidden="true" />
                </button>
              </li>
            );
          })}
        </ul>
      )}
    </div>
  );
}

function addByName({ products, sku, productPath }: Catalogue, name: string) {
  const p = products.find(x => x.name.trim() === name);
  quoteList.add({
    name: name.slice(0, 300),
    sku: (p && sku(p)) || undefined,
    path: p && productPath(p),
  });
}
