import { useEffect } from "react";
import { useLocation } from "wouter";
import { cats } from "@/lib/catalog";
import { NotFound } from "@/pages/NotFound/NotFound";

export function LegacyRedirect() {
  const [path, setPath] = useLocation();
  useEffect(() => {
    const old = decodeURIComponent(
      window.location.pathname.split("/").pop() || ""
    );
    const base = old.replace(/\.html$/i, "");
    const aliases: Record<string, string> = {
      index: "/",
      "about-us": "/about",
      testimonial: "/reviews",
      "testimonial-all-40-reviews": "/reviews",
      jobs: "/careers",
      enquiry: "/contact",
      photos: "/photos",
      sitemap: "/site-map",
      "industrial-equipment": "/products",
      "biotech-kit": "/category/biotech-kit",
      "elisa-kit": "/category/elisa-kit",
      "pro-tech-ex-native-page-teaching-kit":
        "/category/pro-tech-ex-native-page-teaching-kit",
      "laboratory-reagents": "/category/laboratory-reagents",
      "dna-extraction-kit": "/category/dna-extraction-kit",
    };
    const category = cats.find(
      c =>
        c.slug === base ||
        c.items[0]?.categoryPage?.replace(/\.html$/i, "") === base
    );
    const target = aliases[base] || (category && `/category/${category.slug}`);
    if (target) {
      const hash = window.location.hash;
      setPath(target + hash);
    }
  }, [setPath]);
  return <NotFound />;
}
