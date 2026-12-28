import { useLocation } from "wouter";
import { BackToTop } from "@/components/layout/BackToTop";
import { Footer } from "@/components/layout/Footer";
import { Header } from "@/components/layout/Header";
import { Announcement } from "@/components/layout/Announcement";
import { QuotePanelLoader } from "@/components/QuotePanelLoader";
import { useHeaderTint } from "@/lib/modernUi";
import { useCursorGlow } from "@/lib/motion/useCursorGlow";
import { useImageFade } from "@/lib/motion/useImageFade";
import { useFallbackPageTransition } from "@/lib/motion/usePageTransition";
import { useReveal } from "@/lib/motion/useReveal";
import { useScrollMemory } from "@/lib/scrollMemory";

export function Shell({ children }: { children: React.ReactNode }) {
  const [location] = useLocation();
  const pageKey =
    location + (typeof window !== "undefined" ? window.location.search : "");
  useScrollMemory(pageKey);
  useFallbackPageTransition();
  useReveal(pageKey);
  useImageFade(pageKey);
  useCursorGlow(pageKey);
  useHeaderTint(pageKey);
  return (
    <>
      <Announcement />
      <Header />
      {children}
      <Footer />
      <BackToTop />
      <QuotePanelLoader />
    </>
  );
}
