import { useLocation } from "wouter";
import { BackToTop } from "@/components/layout/BackToTop";
import { Footer } from "@/components/layout/Footer";
import { Header } from "@/components/layout/Header";
import { useReveal, useHeaderTint } from "@/lib/modernUi";
import { useScrollMemory } from "@/lib/scrollMemory";

export function Shell({ children }: { children: React.ReactNode }) {
  const [location] = useLocation();
  const pageKey =
    location + (typeof window !== "undefined" ? window.location.search : "");
  useScrollMemory(pageKey);
  useReveal(pageKey);
  useHeaderTint(pageKey);
  return (
    <>
      <Header />
      {children}
      <Footer />
      <BackToTop />
    </>
  );
}
