import { useMemo } from "react";
import { ArrowRight } from "lucide-react";
import { Link } from "wouter";
import { ProductCard } from "@/components/ProductCard";
import { catPath, products, type Product } from "@/lib/catalog";
import { relatedProducts } from "@/lib/relatedProducts";
import "./RelatedProducts.css";

/** Photo cards of similar products; on a phone they are swiped sideways. */
export function RelatedProducts({ product }: { product: Product }) {
  const list = useMemo(() => relatedProducts(products, product), [product]);
  const inCategory = products.filter(p => p.category === product.category).length;
  if (!list.length) return null;
  return (
    <section className="wrap related-products" aria-labelledby="related-title">
      <div className="related-head">
        <div>
          <div className="eyebrow">
            <span />
            YOU MAY ALSO NEED
          </div>
          <h2 id="related-title">Related products</h2>
        </div>
        {inCategory > 1 && (
          <Link className="text-link" href={catPath(product.category)}>
            See all {inCategory} in {product.category} <ArrowRight size={15} aria-hidden="true" />
          </Link>
        )}
      </div>
      {/* Drawn anew for each product, so the row starts at its first card. */}
      <div className="product-grid related-grid" key={product.id}>
        {list.map(p => (
          <ProductCard key={p.id} p={p} />
        ))}
      </div>
    </section>
  );
}
