import { useRef, useState } from "react";
import { ArrowRight, Search } from "lucide-react";
import { useLocation } from "wouter";
import { useTypedPlaceholder } from "@/lib/motion/useTypedPlaceholder";
import { homeCategoryNames } from "@/pages/Home/homeData";

const PLACEHOLDER = "Search products, categories or catalogue numbers";
// Real category names from the catalogue, typed one after another into the box.
const TYPED_TERMS = [...homeCategoryNames, "by catalogue number"];

export function SearchHero() {
  const [q, setQ] = useState(""),
    [, go] = useLocation();
  const inputRef = useRef<HTMLInputElement>(null);
  useTypedPlaceholder(inputRef, TYPED_TERMS, { fallback: PLACEHOLDER });
  return (
    <form
      className="hero-search"
      onSubmit={e => {
        e.preventDefault();
        go(`/products?q=${encodeURIComponent(q)}`);
      }}
    >
      <Search />
      <input
        ref={inputRef}
        value={q}
        onChange={e => setQ(e.target.value)}
        placeholder={PLACEHOLDER}
        aria-label={PLACEHOLDER}
      />
      <button className="button">
        Search catalogue <ArrowRight size={16} />
      </button>
    </form>
  );
}
