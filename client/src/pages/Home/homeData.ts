import { type HomeImageSlot } from "@/components/ImagePlaceholderSlot";
import homeFeaturedData from "@/data/home-featured.json";
import homeImagesData from "@/data/home-images.json";

export const homeFeaturedImages = homeFeaturedData as string[];
export const homeImageSlots = homeImagesData as Record<
  "whyOprlShowcase" | "welcomeFacilityMain" | "welcomeQualityLab",
  HomeImageSlot
>;
