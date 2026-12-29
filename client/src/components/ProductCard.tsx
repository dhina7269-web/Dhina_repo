import { ArrowRight, FlaskConical } from "lucide-react";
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
  const href = productPath(p);
  return (
    <article className="product-card">
      <Link href={href} className="product-visual" aria-label={`View ${p.name}`}>
        {cardImage(p) ? (
          <img loading="lazy" src={imgSrc(cardImage(p) || "")} alt="" />
        ) : (
          <div className="product-placeholder">
            <FlaskConical aria-hidden="true" />
            <span>Image available on request</span>
          </div>
        )}
        {p.availability === "out_of_stock" && <span className="product-stock">Out of stock</span>}
      </Link>
      <div className="product-copy pc2">
        <span className="pc3-cat">
          <i aria-hidden="true" />
          <span>{p.category}</span>
        </span>
        <Link href={href} className="product-name">
          {p.name}
        </Link>
        {(brand(p) || sku(p)) && (
          <div className="pc2-sub">
            {brand(p) && <span className="product-brand">{brand(p)}</span>}
            {sku(p) && <span className="pc2-sku">{sku(p)}</span>}
          </div>
        )}
        <div className="pc3-foot">
          <div className="pc2-price">{price(p)}</div>
          <Link
            className="button button-small pc2-quote"
            href={`/contact?product=${encodeURIComponent(p.name)}#enquiry`}
          >
            Get quote <ArrowRight size={14} aria-hidden="true" />
          </Link>
        </div>
      </div>
    </article>
  );
}
