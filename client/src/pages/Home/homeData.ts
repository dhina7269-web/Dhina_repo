import { type HomeImageSlot } from "@/components/ImagePlaceholderSlot";
import homeFeaturedData from "@/data/home-featured.json";
import homeImagesData from "@/data/home-images.json";

export const homeFeaturedImages = homeFeaturedData as string[];
export const homeImageSlots = homeImagesData as Record<
  "whyOprlShowcase" | "welcomeFacilityMain" | "welcomeQualityLab",
  HomeImageSlot
>;
// Home mosaic photo per category. Each file is a photo of a product inside that category (checked against products.json).
export const categoryPhoto: Record<string, string> = {
  "Elisa Kit":
    "7352e97d_human-carbonic-anhydrase-ix-enzyme-linked-immunosorbent-assay-kit-1000x1000.jpg",
  "DNA Extraction Kit":
    "086d324f_pro-techex-dna-silver-staining-teaching-kit-1000x1000.jpg",
  "Horizontal Gel Electrophoresis Equipment":
    "72878cb4_maxi-horizontal-gel-electrophoresis-with-water-circulation-unit-standard-model-1000x1000.jpeg",
  "Vertical Gel Electrophoresis Equipment":
    "cb8461cc_midi-dual-vertical-gel-electrophoresis-unit-sds-page-apparatus-1000x1000.jpeg",
  "UV Transilluminator":
    "18dfd560_uv-transilluminator-blb-research-1000x1000.jpg",
  "Blotting Apparatus":
    "8263a149_midi-dual-wet-blot-apparatus-rapid-model-1000x1000.jpg",
  "GEL DOC System": "a8f672e9_gel-imaging-system-500x500.jpg",
  "Electrophoresis Power Supply":
    "89d3ed12_electrophoresis-programmable-power-supply-300v-400ma-1000x1000.jpg",
};
export const homeCategoryNames = Object.keys(categoryPhoto);
