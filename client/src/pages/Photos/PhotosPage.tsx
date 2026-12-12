import { Link } from "wouter";
import { PageIntro } from "@/components/PageIntro";
import photoData from "@/data/photos.json";
import { products, imgSrc, productPath } from "@/lib/catalog";
import { meta } from "@/lib/meta";
import "./PhotosPage.css";

export function PhotosPage() {
  meta("Photos", "Product photo gallery from Oprl Biosciences.");
  return (
    <main>
      <PageIntro
        fx="lights"
        eyebrow="PHOTOS"
        title="Photos"
        body=""
        banner={{ file: "/images/photos-hero.webp" }}
      />
      <section className="wrap photo-gallery">
        {(photoData as [number, string, string][]).map(
          ([index, img, priceText], i) => {
            const p = products[index];
            if (!p) return null;
            return (
              <article className="photo-card" key={i}>
                <Link href={productPath(p)} className="photo-card-image">
                  <img
                    src={imgSrc(img)}
                    alt={p.name}
                    loading={i < 8 ? "eager" : "lazy"}
                  />
                </Link>
                <div className="photo-card-copy">
                  <Link href={productPath(p)} className="photo-card-name">
                    {p.name}
                  </Link>
                  {priceText && (
                    <span className="photo-card-price">{priceText}</span>
                  )}
                  <Link
                    className="button"
                    href={`/contact?product=${encodeURIComponent(p.name)}#enquiry`}
                  >
                    Get Best Quote
                  </Link>
                </div>
              </article>
            );
          }
        )}
      </section>
    </main>
  );
}
