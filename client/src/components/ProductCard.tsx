import { FlaskConical } from "lucide-react";
import { Link } from "wouter";
import "./ProductCard.css";
import {
  type Product,
  cardImage,
  imgSrc,
  brand,
  sku,
  price,
  productPath,
} from "@/lib/catalog";

export function ProductCard({ p }: { p: Product }) {
  return (
    <article className="product-card">
      <Link href={productPath(p)} className="product-visual">
        {cardImage(p) ? (
          <img loading="lazy" src={imgSrc(cardImage(p) || "")} alt={p.name} />
        ) : (
          <div className="product-placeholder">
            <FlaskConical />
            <span>Image available on request</span>
          </div>
        )}
        <span className="tag">{p.category}</span>
      </Link>
      <div className="product-copy pc2">
        <Link href={productPath(p)} className="product-name">
          {p.name}
        </Link>
        {(brand(p) || sku(p)) && (
          <div className="pc2-sub">
            {brand(p) && <span className="product-brand">{brand(p)}</span>}
            {sku(p) && <span className="pc2-sku">{sku(p)}</span>}
          </div>
        )}
        <div className="pc2-price">{price(p)}</div>
        <div className="pc2-actions">
          <Link
            className="button button-small pc2-quote"
            href={`/contact?product=${encodeURIComponent(p.name)}#enquiry`}
          >
            Get best quote
          </Link>
          <Link
            className="button button-small button-outline pc2-view"
            href={productPath(p)}
          >
            View product
          </Link>
        </div>
      </div>
    </article>
  );
}
