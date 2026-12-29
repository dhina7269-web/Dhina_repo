import { useMemo, useSyncExternalStore } from "react";
import data from "@/data/home-content.json";
import { HOME_FIELDS, homeText, sectionOrder, SPACE_SIZES, type Device, type Hideable, type HomeContent, type Spaced } from "@shared/homeContent";

export const homeContent = data as HomeContent;

const PHONE_WIDTH = "(max-width: 640px)";

/** Mobile version: narrow windows, and phones also when turned sideways, so turning one never swaps the page. */
function readDevice(): Device {
  if (typeof window === "undefined" || !window.matchMedia) return "desktop";
  const phone = window.matchMedia("(pointer: coarse)").matches && Math.min(window.screen.width, window.screen.height) <= 640;
  return phone || window.matchMedia(PHONE_WIDTH).matches ? "mobile" : "desktop";
}
const watchDevice = (changed: () => void) => {
  const mq = window.matchMedia(PHONE_WIDTH);
  mq.addEventListener("change", changed);
  return () => mq.removeEventListener("change", changed);
};
export const useDevice = () => useSyncExternalStore(watchDevice, readDevice);

/** Where each part keeps its space above and below. */
const SPACE_AT: Record<Spaced, string> = {
  categories: ".home-categories-section",
  range: ".bs-stage",
  steps: ".steps-section",
  featured: ".featured-open",
  videos: ".watch-band",
  cta: ".cta-content",
};

/** The home page as set for this kind of screen in Admin → Site content → Home page. */
export function useHome() {
  const device = useDevice();
  return useMemo(() => {
    const { texts, layout } = homeContent[device] ?? {};
    const ht = (key: string) => homeText(texts, key);
    return {
      device,
      ht,
      /** Still the original value? Original pictures come with extra sizes for phones and large screens. */
      isOriginal: (key: string) => ht(key) === HOME_FIELDS.get(key)?.value,
      order: sectionOrder(layout),
      shows: (id: Hideable) => !layout?.hidden?.includes(id),
      /** CSS for the chosen spaces; :not(#_) outranks the sections' own rules. */
      spaceCss: Object.entries(layout?.space ?? {})
        .map(([id, { top, bottom }]) => {
          // The last banner is a card: its space is around it, not inside.
          const box = id === "cta" ? "margin" : "padding";
          const px = (side: string, size?: keyof typeof SPACE_SIZES) => (size ? `${box}-${side}:${SPACE_SIZES[size][device]}px!important;` : "");
          return `html body main ${SPACE_AT[id as Spaced]}:not(#_):not(#_){${px("top", top)}${px("bottom", bottom)}}`;
        })
        .join("\n"),
    };
  }, [device]);
}
export type Home = ReturnType<typeof useHome>;
