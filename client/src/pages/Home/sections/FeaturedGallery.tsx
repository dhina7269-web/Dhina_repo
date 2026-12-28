import home from "virtual:home-catalogue";
import { FeaturedCarousel } from "@/pages/Home/sections/FeaturedCarousel";

export function FeaturedGallery() {
  return <FeaturedCarousel items={home.featured} label="Featured products" />;
}
