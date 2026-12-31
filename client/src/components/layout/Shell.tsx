import { useEffect } from "react";
import { useLocation } from "wouter";
import { BackToTop } from "@/components/layout/BackToTop";
import { Footer } from "@/components/layout/Footer";
import { Header } from "@/components/layout/Header";
import { Announcement } from "@/components/layout/Announcement";
import { QuotePanelLoader } from "@/components/QuotePanelLoader";
import { useCursorGlow } from "@/lib/motion/useCursorGlow";
import { useSiteCursor } from "@/lib/motion/useSiteCursor";
import { useHeaderTone } from "@/lib/motion/useHeaderTone";
import { useImageFade } from "@/lib/motion/useImageFade";
import { useFallbackPageTransition } from "@/lib/motion/usePageTransition";
import { useReveal } from "@/lib/motion/useReveal";
import { PageMarks } from "@/lib/pageMarks";
import { visitPage } from "@/lib/visits";
import { useScrollMemory } from "@/lib/scrollMemory";

export function Shell({ children }: { children: React.ReactNode }) {
  const [location] = useLocation();
  const pageKey =
    location + (typeof window !== "undefined" ? window.location.search : "");
  useEffect(() => visitPage(location), [location]);
  useScrollMemory(pageKey);
  useFallbackPageTransition();
  useReveal(pageKey);
  useImageFade(pageKey);
  useCursorGlow(pageKey);
  useSiteCursor();
  useHeaderTone(pageKey);
  return (
    <>
      <PageMarks pageKey={pageKey} />
      <Announcement />
      <Header />
      {children}
      <Footer />
      <BackToTop />
      <QuotePanelLoader />
    </>
  );
}
