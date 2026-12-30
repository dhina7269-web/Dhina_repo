import { useState } from "react";
import {
  ArrowRight,
  ArrowUpRight,
  ChevronDown,
  ChevronRight,
  FlaskConical,
} from "lucide-react";
import { Link, Redirect, useSearch } from "wouter";
import { trpc } from "@/lib/trpc";
import type { Product } from "@/lib/catalog";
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
  legacyProductTarget,
} from "@/lib/catalog";
import { meta } from "@/lib/meta";
import { phoneHref, siteSettings } from "@/lib/settings";
import { NotFound } from "@/pages/NotFound/NotFound";
import { ZoomPhoto } from "./ZoomPhoto";
import "./ProductDetail.css";

/** Badge text for the availability set in the admin panel. */
const AVAILABILITY: Record<string, string> = {
  in_stock: "In stock",
  out_of_stock: "Out of stock",
  made_to_order: "Made to order",
  discontinued: "Discontinued",
};

/** ?preview=<id> renders the unpublished database version (staff only). */
export function ProductDetail({ slug: routeSlug }: { slug: string }) {
  const [active, setActive] = useState(0);
  const search = useSearch();
  const previewId = Math.floor(Number(new URLSearchParams(search).get("preview"))) || 0;
  const draft = trpc.products.get.useQuery({ id: previewId }, { enabled: previewId > 0, retry: false });

  let product = bySlug.get(routeSlug);
  let previewing = false;
  if (previewId) {
    if (draft.isLoading) {
      return (
        <main className="wrap">
          <p className="adm-muted">Loading preview…</p>
        </main>
      );
    }
    const d = draft.data;
    if (!d) {
      return (
        <main className="wrap">
          <p className="adm-error">Preview unavailable — sign in to the admin panel in this browser first.</p>
        </main>
      );
    }
    product = {
      id: d.id,
      slug: d.slug,
      name: d.name,
      category: d.category.name,
      categoryPage: "",
      categoryDescription: "",
      url: d.url ?? "",
      price: d.price ?? "",
      unit: d.unit ?? "",
      specs: d.specs ?? [],
      description: d.description ?? [],
      extraTables: d.extraTables ?? [],
      additional: d.additional ?? [],
      images: d.images ?? [],
      youtube: d.youtube ?? [],
      brochure: d.brochure ?? "",
      mainImage: d.mainImage ?? "",
      seoTitle: d.seoTitle ?? undefined,
      seoDescription: d.seoDescription ?? undefined,
      availability: d.availability ?? undefined,
    } satisfies Product;
    previewing = true;
  }
  if (!product) {
    const target = legacyProductTarget(routeSlug);
    return target ? <Redirect to={target} /> : <NotFound />;
  }
  const seoTitle = product.seoTitle?.trim();
  meta(
    seoTitle || product.name,
    product.seoDescription?.trim() ||
      `${product.name} from Oprl Biosciences. View available specifications and request a quotation.`,
    Boolean(seoTitle)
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
    <main className="has-detail">
      {previewing && (
        <div className="preview-banner" role="status">
          Preview — this is the unpublished version from the admin panel. It is not what visitors see yet.{" "}
          <Link href={`/admin/products/${product.id}`}>Back to editing</Link>
        </div>
      )}
      <div className="wrap breadcrumbs">
        <Link href="/">Home</Link>
        <ChevronRight size={14} />
        <Link href={catPath(product.category)}>{product.category}</Link>
        <ChevronRight size={14} />
        <span>{product.name}</span>
      </div>
      <section className="wrap detail-layout">
        <div className="detail-gallery">
          {images.length ? (
            <ZoomPhoto
              src={imgSrc(images[Math.min(active, images.length - 1)])}
              alt={product.name}
            />
          ) : (
            <div className="detail-main-image">
              <div className="product-placeholder">
                <FlaskConical />
                <span>Image available on request</span>
              </div>
            </div>
          )}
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
          {product.availability && AVAILABILITY[product.availability] && (
            <div className={`detail-availability is-${product.availability}`}>
              {AVAILABILITY[product.availability]}
            </div>
          )}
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
            {siteSettings.phone && (
              <a className="button button-outline" href={phoneHref}>
                Call {siteSettings.phone}
              </a>
            )}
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
          {siteSettings.phone && (
            <p className="small">
              Questions? Call <a href={phoneHref}>{siteSettings.phone}</a>
            </p>
          )}
        </aside>
      </section>
    </main>
  );
}
