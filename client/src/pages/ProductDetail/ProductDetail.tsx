import { useState } from "react";
import {
  ArrowRight,
  ArrowUpRight,
  ChevronDown,
  ChevronRight,
  FlaskConical,
} from "lucide-react";
import { Link } from "wouter";
import {
  cardImage,
  products,
  imgSrc,
  brand,
  sku,
  price,
  bySlug,
  catPath,
  productPath,
} from "@/lib/catalog";
import { meta } from "@/lib/meta";
import { NotFound } from "@/pages/NotFound/NotFound";
import "./ProductDetail.css";

export function ProductDetail({ slug: routeSlug }: { slug: string }) {
  const product = bySlug.get(routeSlug),
    [active, setActive] = useState(0);
  if (!product) return <NotFound />;
  meta(
    product.name,
    `${product.name} from Oprl Biosciences. View available specifications and request a quotation.`
  );
  const baseImages = product.images?.length ? product.images : [];
  const firstImage = cardImage(product);
  const images =
    firstImage && baseImages.includes(firstImage)
      ? [firstImage, ...baseImages.filter(im => im !== firstImage)]
      : baseImages;
  const fields = product.specs || [];
  const extras = product.extraTables || [];
  return (
    <main>
      <div className="wrap breadcrumbs">
        <Link href="/">Home</Link>
        <ChevronRight size={14} />
        <Link href={catPath(product.category)}>{product.category}</Link>
        <ChevronRight size={14} />
        <span>{product.name}</span>
      </div>
      <section className="wrap detail-layout">
        <div className="detail-gallery">
          <div className="detail-main-image">
            {images.length ? (
              <img
                src={imgSrc(images[Math.min(active, images.length - 1)])}
                alt={product.name}
              />
            ) : (
              <div className="product-placeholder">
                <FlaskConical />
                <span>Image available on request</span>
              </div>
            )}
          </div>
          {images.length > 1 && (
            <div className="thumb-row">
              {images.map((im, i) => (
                <button
                  className={active === i ? "thumb active" : "thumb"}
                  key={im}
                  onClick={() => setActive(i)}
                >
                  <img
                    src={imgSrc(im)}
                    alt={`${product.name} image ${i + 1}`}
                  />
                </button>
              ))}
            </div>
          )}
        </div>
        <div className="detail-info">
          <div className="eyebrow">
            <span />
            {product.category}
          </div>
          <h1>{product.name}</h1>
          {(brand(product) || sku(product)) && (
            <div className="detail-brand">
              {brand(product)}
              {brand(product) && sku(product) && (
                <>
                  {" "}
                  <span>·</span>{" "}
                </>
              )}
              {sku(product)}
            </div>
          )}
          <div className="detail-price">{price(product)}</div>
          <p>
            Product information is provided from the supplied catalogue. Contact
            us for a quotation and availability.
          </p>
          <div className="detail-actions">
            <Link
              className="button"
              href={`/contact?product=${encodeURIComponent(product.name)}#enquiry`}
            >
              Get best quote <ArrowRight size={16} />
            </Link>
            <a className="button button-outline" href="tel:+918047643705">
              Call 08047643705
            </a>
          </div>
          {product.brochure && (
            <a
              className="text-link brochure"
              href={product.brochure}
              target="_blank"
              rel="noreferrer"
            >
              View brochure <ArrowUpRight size={15} />
            </a>
          )}
          {(product.description?.length > 0 ||
            product.additional?.length > 0) && (
            <div className="detail-accordions">
              {product.description?.length > 0 && (
                <details className="detail-acc" open>
                  <summary>
                    About this product
                    <ChevronDown size={18} />
                  </summary>
                  <div className="detail-acc-body">
                    {product.description.map((p, i) => (
                      <p key={i}>{p}</p>
                    ))}
                  </div>
                </details>
              )}
              {product.additional?.length > 0 && (
                <details className="detail-acc">
                  <summary>
                    Additional information
                    <ChevronDown size={18} />
                  </summary>
                  <div className="detail-acc-body">
                    {product.additional.map((x, i) => (
                      <p key={i}>{x}</p>
                    ))}
                  </div>
                </details>
              )}
            </div>
          )}
        </div>
      </section>
      <section className="wrap detail-content">
        <div className="detail-main">
          <div className="eyebrow">
            <span />
            PRODUCT INFORMATION
          </div>
          <h2>Specifications</h2>
          {fields.length ? (
            <table className="spec-table">
              <tbody>
                {fields.map(([k, v], i) => (
                  <tr key={`${k}-${i}`}>
                    <th scope="row">{k}</th>
                    <td>{v}</td>
                  </tr>
                ))}
              </tbody>
            </table>
          ) : null}
          {extras.map((table, ti) => (
            <div className="table-block" key={ti}>
              {table[0] && <h3>{table[0].join(" · ")}</h3>}
              <table className="spec-table">
                <tbody>
                  {table.slice(1).map((row, ri) => (
                    <tr key={ri}>
                      <th scope="row">{row[0]}</th>
                      <td>{row.slice(1).join(" · ")}</td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
          ))}
          {product.youtube?.length > 0 && (
            <div className="video-block">
              <h2>Product video</h2>
              {product.youtube.map(id => (
                <a
                  className="text-link"
                  key={id}
                  href={`https://www.youtube.com/watch?v=${id}`}
                  target="_blank"
                  rel="noreferrer"
                >
                  Watch product video <ArrowUpRight size={15} />
                </a>
              ))}
            </div>
          )}
        </div>
        <aside className="related">
          <div className="eyebrow">
            <span />
            YOU MAY ALSO NEED
          </div>
          <h3>Related products</h3>
          {products
            .filter(p => p.category === product.category && p.id !== product.id)
            .slice(0, 4)
            .map(p => (
              <Link className="related-link" key={p.id} href={productPath(p)}>
                {p.name}
                <ArrowUpRight size={14} />
              </Link>
            ))}
          <p className="small">
            Questions? Call <a href="tel:+918047643705">08047643705</a>
          </p>
        </aside>
      </section>
    </main>
  );
}
