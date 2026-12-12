import { useMemo } from "react";
import { FeaturedSpotlight } from "@/components/FeaturedSpotlight";
import {
  brand,
  sku,
  price,
  productPath,
  photoOwner,
  topSpecs,
} from "@/lib/catalog";
import { homeFeaturedImages } from "@/pages/Home/homeData";

export function FeaturedGallery() {
  const items = useMemo(
    () =>
      homeFeaturedImages
        .map(name => ({ name, product: photoOwner(name) }))
        .filter(x => x.product)
        .map(({ name, product }) => {
          const p = product!;
          return {
            key: name,
            image: `/images/${name}.webp`,
            alt: p.name,
            href: productPath(p),
            category: p.category,
            brand: brand(p),
            sku: sku(p),
            title: p.name,
            price: price(p),
            quoteHref: `/contact?product=${encodeURIComponent(p.name)}#enquiry`,
            specs: topSpecs(p),
          };
        }),
    []
  );
  return <FeaturedSpotlight items={items} label="Featured products" />;
}
