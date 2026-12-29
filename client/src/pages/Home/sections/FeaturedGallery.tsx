import home from "virtual:home-catalogue";
import { useDevice } from "@/lib/homeContent";
import { FeaturedCarousel } from "@/pages/Home/sections/FeaturedCarousel";

export function FeaturedGallery() {
  const items = (useDevice() === "mobile" && home.featuredMobile) || home.featured;
  return items.length ? <FeaturedCarousel items={items} label="Featured products" /> : null;
}
