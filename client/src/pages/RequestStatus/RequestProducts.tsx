import { useEffect, useState } from "react";
import { FlaskConical } from "lucide-react";
import { Link } from "wouter";
import type { QuoteItem } from "@shared/enquiry";

type Catalogue = typeof import("@/lib/catalog");

/** The catalogue product of a requested item. Some names exist twice, so the
 * catalogue number decides between them. */
function find(c: Catalogue, item: QuoteItem) {
  const same = c.products.filter(p => p.name.trim().toLowerCase() === item.name.trim().toLowerCase());
  return same.find(p => c.sku(p) === item.sku) ?? same[0];
}

/**
 * The requested products with their photos. The list is shown at once; photos
 * and links follow when the catalogue (over 1 MB) has loaded.
 */
export function RequestProducts({ items }: { items: QuoteItem[] }) {
  const [catalogue, setCatalogue] = useState<Catalogue | null>(null);
  useEffect(() => {
    let live = true;
    import("@/lib/catalog").then(c => live && setCatalogue(c), () => {});
    return () => {
      live = false;
    };
  }, []);

  return (
    <ul className="rs-items">
      {items.map((it, i) => {
        const product = catalogue && find(catalogue, it);
        const photo = catalogue && product && catalogue.cardImage(product);
        return (
          <li key={`${it.name}-${i}`}>
            <span className="rs-photo">
              {photo ? (
                <img src={catalogue.imgSrc(photo)} alt="" loading="lazy" />
              ) : (
                <FlaskConical size={20} aria-hidden="true" />
              )}
            </span>
            <span className="rs-item-copy">
              {product ? (
                <Link href={catalogue.productPath(product)}>{it.name}</Link>
              ) : (
                <b>{it.name}</b>
              )}
              {it.sku && <small>Cat. no. {it.sku}</small>}
            </span>
            {it.quantity && (
              <span className="rs-qty">
                <small>Qty</small> {it.quantity}
              </span>
            )}
          </li>
        );
      })}
    </ul>
  );
}
